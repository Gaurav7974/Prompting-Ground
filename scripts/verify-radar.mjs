// Run after npm run build. Anonymous slot values must not multiply model calls.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";

if (process.argv[2] === "--fixture") {
  let calls = 0;
  const request = global.fetch;
  global.fetch = async (url, options) => {
    if (String(url).startsWith("http://127.0.0.1")) return request(url, options);
    if (String(url).startsWith("https://api.groq.com/")) {
      calls++;
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: '{"signals":[]}' } }] });
    }
    return new Response("## Heading\n" + "Some prompting guidance text for testing. ".repeat(12));
  };
  const { default: next } = await import("next");
  const app = next({ dev: false });
  await app.prepare();
  const handle = app.getRequestHandler();
  const server = createServer((req, res) => req.url === "/calls" ? res.end(String(calls)) : handle(req, res));
  server.listen(0, "127.0.0.1", () => process.send(server.address().port));
} else {
  async function runCase(radarAi) {
    const child = fork(import.meta.filename, ["--fixture"], {
      env: { ...process.env, NODE_ENV: "production", GROQ_MODEL: "", GROQ_API_KEY: "offline-test-key", RADAR_AI: radarAi },
    });
    try {
      const [port] = await once(child, "message", { signal: AbortSignal.timeout(15000) });
      const url = "http://127.0.0.1:" + port;
      let sample;
      for (let slot = 0; slot < 40; slot++) {
        sample = JSON.parse(await (await fetch(url + "/api/radar?refresh=1&slot=" + slot)).text());
      }
      const calls = Number(await (await fetch(url + "/calls")).text());
      return { calls, sample };
    } finally {
      child.kill();
    }
  }
  const off = await runCase("");
  assert.equal(off.calls, 0, "model calls without RADAR_AI=1: " + off.calls);
  assert.equal(off.sample.live, false, "expected headlines-only snapshot without RADAR_AI=1");
  const on = await runCase("1");
  assert(on.calls > 0 && on.calls <= 8, "model calls with RADAR_AI=1: " + on.calls);
  console.log("Passed radar RADAR_AI gate and call cap checks.");
}
