// Run after npm run build. A separate Next process keeps the fixture out of the app.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const key = "offline-test-key";
if (process.argv[2] === "--fixture") {
  const request = global.fetch;
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://api.groq.com/")) return request(url, options);
    const body = JSON.parse(options.body);
    if (body.model.endsWith("120b")) return Response.json({}, { status: 429 });
    const prompt = body.messages[1].content;
    const content = body.response_format ? JSON.stringify({
      task: "Plan a community garden.",
      approach: "Ask three gardeners to compare garden layouts.",
      output: "Give garden areas in square metres and flag estimates.",
    }) : prompt;
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  };
  const { default: next } = await import("next");
  const app = next({ dev: false });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  server.listen(0, "127.0.0.1", () => process.send(server.address().port));
} else {
  const child = fork(import.meta.filename, ["--fixture"], {
    env: { ...process.env, NODE_ENV: "production", GROQ_MODEL: "", GROQ_API_KEY: key },
  });
  try {
    const [port] = await once(child, "message", { signal: AbortSignal.timeout(15000) });
    const url = "http://127.0.0.1:" + port + "/api/play";
    const base = { action: "compare", ids: ["swarm", "precise"], taskId: "plan-a-login-flow-audit", fixed: false };
    async function post(body, status, headers = {}) {
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
      const text = await res.text();
      assert(!text.includes(key));
      assert.equal(res.status, status);
      if (status === 429) assert(Number(res.headers.get("retry-after")) > 0);
      return text && JSON.parse(text);
    }
    assert.equal((await fetch(url)).status, 405);
    for (const body of ["", "{", " ".repeat(5000), {}, { ...base, prompt: "raw" },
      { ...base, ids: ["precise", "swarm"] }, { ...base, taskId: "unknown" }]) await post(body, 400);
    await post(base, 403, { "sec-fetch-site": "cross-site" });
    const draft = await post({ ...base, action: "generate" }, 200);
    await post({ ...base, ticket: "x" + draft.ticket }, 400);
    const query = { ...base, ticket: draft.ticket };
    const pair = await post(query, 200);
    assert.equal(pair.before, draft.task);
    assert.equal(pair.after, "Goal\n" + draft.task + "\n\nInstructions\n" + draft.steps.join(" "));
    assert.equal(pair.cached, false);
    assert(pair.model.endsWith("20b"));
    const tasks = JSON.parse(readFileSync(new URL("../data/tasks.json", import.meta.url)));
    for (const task of tasks.slice(0, 10)) await post({ ...base, taskId: task.id }, 200);
    await post({ ...base, taskId: tasks[10].id }, 429);
    assert((await post(query, 200)).cached);
    console.log("Passed input, ticket, fallback, prompt, rate limit and free cache checks.");
  } finally {
    child.kill();
  }
}
