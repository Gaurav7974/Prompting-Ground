import { createHmac, timingSafeEqual } from "node:crypto";
import { today } from "@/lib/edition";
import { discover, lookup } from "@/lib/catalog";
import { isIP } from "node:net";
import { structuredText, taskText, wordPrompt } from "@/lib/compose";
import { Busy, InvalidDraft, Limited, coach, compare, generateTask, freshTask, meaningFor, withModel } from "@/lib/groq";
import { anchorById, pools, tasks } from "@/lib/words";

type Draft = { task: string; steps: string[]; ids: string[] };

function sign(payload: string) {
  return createHmac("sha256", process.env.GROQ_API_KEY!).update("deal-v1:" + payload).digest();
}

function verify(ticket: string): Draft {
  const [payload, mac, extra] = ticket.split(".");
  const signature = Buffer.from(mac, "base64url");
  if (extra !== undefined || signature.length !== 32 || !timingSafeEqual(signature, sign(payload))) throw new Error();
  return JSON.parse(Buffer.from(payload, "base64url").toString());
}

async function parse(req: Request) {
  const mediaType = req.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new Error();
  const reader = req.body?.getReader();
  if (!reader) throw new Error();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4096) {
      void reader.cancel().catch(() => {});
      throw new Error();
    }
    chunks.push(value);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (body.action === "discover" && Object.keys(body).length === 1) return { kind: "discover" as const, action: "discover" };
  if (body.action === "daily" && Object.keys(body).length === 1) return { kind: "daily" as const, action: "daily" };
  if (body.action === "meaning") {
    const anchor = lookup(body.id);
    if (!anchor || Object.keys(body).length !== 2) throw new Error();
    return { kind: "meaning" as const, action: "meaning", anchor };
  }
  if (body.action === "improve") {
    if (Object.keys(body).length !== 2 || typeof body.prompt !== "string" ||
      !body.prompt.trim() || body.prompt.length > 600 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(body.prompt)) throw new Error();
    return { kind: "coach" as const, action: "improve", input: { draft: body.prompt.trim() } };
  }
  if (body.action === "example" || body.action === "explain") {
    const anchor = lookup(body.id);
    const term = typeof body.id === "string" && /^daily:[a-z][a-z -]{1,47}$/i.test(body.id) ? body.id.slice(6) : undefined;
    const example = body.action === "example";
    if ((!anchor && !term) || Object.keys(body).length !== (example ? 3 : 2) ||
      (example && !["coding", "business", "writing", "everyday"].includes(body.topic))) throw new Error();
    return { kind: "coach" as const, action: example ? "example" : "explain",
      input: { word: anchor?.word ?? term, instruction: anchor?.clause, topic: body.topic } };
  }
  if (body.action === "task" || body.action === "word") {
    if (!tasks.some(t => t.id === body.taskId)) throw new Error();
    const topic = taskText(body.taskId);
    if (body.action === "task") {
      if (Object.keys(body).length !== 2) throw new Error();
      return { kind: "task" as const, action: "task", topic };
    }
    const anchor = lookup(body.id);
    if (!anchor || Object.keys(body).some(k => !["action", "id", "taskId", "ticket"].includes(k))) throw new Error();
    const task = body.ticket === undefined ? topic : verify(body.ticket).task;
    return { kind: "word" as const, action: "word", task, prompt: wordPrompt(task, anchor.word) };
  }
  if (Object.keys(body).some(k => !["action", "ids", "taskId", "ticket", "fixed", "keep"].includes(k))) throw new Error();
  const { action, ids, taskId, ticket, fixed, keep } = body;
  if (action !== "generate" && action !== "compare") throw new Error();
  if (!tasks.some(t => t.id === taskId) || !Array.isArray(ids) || ids.length !== 2) throw new Error();
  const rules = ids.map((id, i) => {
    const anchor = anchorById.get(id);
    if (!anchor || !pools[i].includes(anchor.role) || anchor.conflicts.includes(ids[1 - i])) throw new Error();
    return anchor.clause;
  });
  if (typeof fixed !== "boolean" || (keep !== undefined && (!fixed || (keep !== 0 && keep !== 1)))) throw new Error();
  const prior = ticket === undefined ? undefined : verify(ticket);
  const task = prior?.task ?? taskText(taskId);
  const steps = rules.map((rule, i) => prior?.ids[i] === ids[i] ? prior!.steps[i] : rule);
  return { kind: "deal" as const, action, task, ids, steps, rules, fixed, keep };
}

type Bucket = { credits: number; last: number };
const total: Bucket = { credits: 24, last: Date.now() };
const clients = new Map<string, Bucket>();

function reserve(ip: string, cost: number) {
  const now = Date.now();
  const available = Math.min(24, total.credits + (now - total.last) / 2500);
  if (available < cost) return false;
  if (ip) {
    const client = clients.get(ip);
    const credits = client ? Math.min(12, client.credits + (now - client.last) / 5000) : 12;
    if (credits < cost) return false;
    clients.delete(ip);
    clients.set(ip, { credits: credits - cost, last: now });
    if (clients.size > 512) clients.delete(clients.keys().next().value!);
  }
  total.credits = available - cost;
  total.last = now;
  return true;
}

function busy(seconds = 10) {
  return Response.json({ error: "busy" }, { status: 429, headers: { "Retry-After": String(seconds) } });
}

export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  if (!process.env.GROQ_API_KEY) return Response.json({ error: "offline" }, { status: 503 });
  const input = await parse(req).catch(() => null);
  if (!input) return Response.json({ error: "invalid" }, { status: 400 });
  const { action } = input;
  // Only trust a single IP set by a reverse proxy that overwrites X-Real-IP.
  const trusted = process.env.TRUST_PROXY_IP === "1";
  const ip = trusted ? req.headers.get("x-real-ip") ?? "" : "";
  if (trusted && !isIP(ip)) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const charge = (cost: number) => reserve(ip, cost);
  const started = Date.now();
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, req.signal, AbortSignal.timeout(12000)]);
  try {
    if (input.kind === "discover") return Response.json({ words: await discover(charge) });
    if (input.kind === "meaning") return Response.json(await meaningFor(input.anchor, charge));
    if (input.kind === "word") {
      return Response.json(await withModel(model => compare(model, input.task, input.prompt, signal, charge)));
    }
    if (input.kind === "task") {
      const task = await withModel(model => {
        if (!charge(1)) throw new Limited();
        return freshTask(model, input.topic, signal);
      });
      const payload = Buffer.from(JSON.stringify({ task, ids: [], steps: [] })).toString("base64url");
      return Response.json({ task, ticket: payload + "." + sign(payload).toString("base64url") });
    }
    if (input.kind === "daily") return Response.json(await today(charge));
    if (input.kind === "coach") {
      const requestNote = () => withModel(model => {
        if (!charge(1)) throw new Limited();
        return coach(model, input.action, input.input, signal, charge);
      });
      const result = await requestNote().catch(error => {
        if (!(error instanceof InvalidDraft)) throw error;
        return requestNote();
      });
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }
    const { task, ids, steps, rules, fixed, keep } = input;
    if (action === "compare") {
      return Response.json(await withModel(model => compare(model, task, structuredText(task, steps), signal, charge)));
    }
    const generate = () => withModel(model => {
      if (!charge(1)) throw new Limited();
      return generateTask(model, task, fixed ? task : undefined, rules, signal, keep);
    });
    const draft = await generate().catch(error => {
      if (!(error instanceof InvalidDraft)) throw error;
      return generate();
    });
    if (keep !== undefined) draft.steps[keep] = steps[keep];
    const payload = Buffer.from(JSON.stringify({ ...draft, ids })).toString("base64url");
    return Response.json({ ...draft, ids, ticket: payload + "." + sign(payload).toString("base64url") });
  } catch (error) {
    if (process.env.PROMPT_DEBUG === "1") {
      const reason = req.signal.aborted ? "cancelled"
        : signal.aborted ? "timeout"
        : error instanceof Limited ? "local-limit"
        : error instanceof Busy ? "provider-limit"
        : error instanceof InvalidDraft ? "invalid-draft"
        : "upstream";
      console.warn("play failed", { action, reason, elapsedMs: Date.now() - started });
    }
    if (error instanceof Busy) return busy(error.seconds);
    if (error instanceof InvalidDraft) return Response.json({ error: "draft" }, { status: 422 });
    return Response.json({ error: "unavailable" }, { status: 502 });
  } finally {
    controller.abort();
  }
}
