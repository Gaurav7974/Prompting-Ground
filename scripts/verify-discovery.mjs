import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

if (process.argv[2] === "--fixture") {
  const request = global.fetch;
  let calls = 0;
  global.fetch = async (url, options) => {
    if (String(url).startsWith("https://developers.openai.com/") || String(url).startsWith("https://platform.claude.com/")) {
      assert.equal(options.redirect, "error");
      return new Response("## Response formats\n" + "Use headings or prose for a compact, concise answer. ".repeat(10));
    }
    if (!String(url).startsWith("https://api.groq.com/")) return request(url, options);
    const body = JSON.parse(options.body);
    let content = body.messages[1].content;
    if (body.response_format?.json_schema.name === "spinner_words") {
      calls++;
      const entry = {
        word: "headings", role: "shape", complexity: "simple",
        meaning: "Titles mark the parts of an answer.", clause: "Give each section a heading.",
        why: "Readers can find a section quickly.", when: "Use it for a long report.",
        example: "Explain the seasons using headings.",
      };
      const words = process.argv[3] === "later"
        ? [entry, { ...entry, word: "prose", example: "Use prose to explain rain.", clause: "<script>bad</script>." },
            { ...entry, word: "compact", example: "Give a compact explanation." }]
        : [{ ...entry, word: "concise", example: "Give a concise answer." },
            { ...entry, word: "heading", example: "Use a heading for the answer." }, entry];
      if (process.argv[3] === "growth") words[0] = { ...entry, word: "prose", example: "Use prose to explain rain." };
      content = JSON.stringify({ words });
    }
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  };
  const { default: next } = await import("next");
  const app = next({ dev: false });
  await app.prepare();
  const handle = app.getRequestHandler();
  const server = createServer((req, res) => req.url === "/calls" ? res.end(String(calls)) : handle(req, res));
  server.listen(0, "127.0.0.1", () => process.send(server.address().port));
} else {
  const dir = mkdtempSync(join(tmpdir(), "prompting-words-"));
  for (const stage of ["first", "restart", "later", "growth", "offline"]) {
    if (stage === "later" || stage === "growth") {
      const db = new DatabaseSync(join(dir, "words.sqlite"));
      db.exec("UPDATE refresh SET checked = ''");
      db.close();
    }
    const child = fork(import.meta.filename, ["--fixture", stage], {
      env: { ...process.env, NODE_ENV: "production", PROMPTING_DATA_DIR: dir, TRUST_PROXY_IP: "",
        GROQ_API_KEY: stage === "offline" ? "" : "fixture-key" },
    });
    try {
      const [port] = await once(child, "message", { signal: AbortSignal.timeout(15000) });
      const url = "http://127.0.0.1:" + port;
      async function post(body, status = 200) {
        const res = await fetch(url + "/api/play", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        });
        assert.equal(res.status, status);
        return res.json();
      }
      const query = { action: "discover" };
      if (stage === "offline") {
        await post(query, 503);
        const html = await (await fetch(url)).text();
        assert(html.includes("guide:headings") && html.includes("Titles mark the parts of an answer."));
        assert(html.includes("guide:prose"));
        continue;
      }
      await post({ ...query, source: "untrusted" }, 400);
      const results = await Promise.all(Array.from({ length: 5 }, () => post(query)));
      if (stage === "growth") {
        for (const result of results) assert.deepEqual(result.words.map(a => a.id), ["guide:prose", "guide:headings"]);
        continue;
      }
      const entry = results[0].words[0];
      for (const result of results) assert.deepEqual(result.words, [entry]);
      assert.equal(entry.id, "guide:headings");
      assert.equal(entry.guide.section, "Response formats");
      assert.equal(entry.guide.example, "Explain the seasons using headings.");
      assert.equal(await (await fetch(url + "/calls")).text(), { first: "1", restart: "0", later: "2" }[stage]);
      const spin = { action: "word", taskId: "plan-a-login-flow-audit", id: entry.id };
      await post({ ...spin, id: "guide:unknown" }, 400);
      await post({ ...spin, word: "custom" }, 400);
      const pair = await post(spin);
      assert.equal(pair.after, pair.before + " headings.");
    } finally {
      child.kill();
      await once(child, "exit");
    }
  }
  console.log("Passed guide discovery, concurrency, source, duplicate, storage, restart, offline and comparison checks.");
}
