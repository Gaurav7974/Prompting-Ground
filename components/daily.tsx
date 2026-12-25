import { useEffect, useState } from "react";
import { guides, validEdition, type Edition } from "@/lib/daily";
import { anchors } from "@/lib/words";
import { failure, play } from "./play";
import { Explain, useCoach } from "./coach";
import { Copy } from "./panel";

const archive = "prompting-ground:daily-words:v1";
const latest = "prompting-ground:editions:v1";

function read(key: string): Edition[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(items) ? items.filter(validEdition).slice(0, 365) : [];
  } catch { return []; }
}

function store(key: string, items: Edition[]) {
  try { localStorage.setItem(key, JSON.stringify(items)); } catch {}
}

const dateKey = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

export function useEditions() {
  const [saved, setSaved] = useState<Edition[]>([]);
  const [recent, setRecent] = useState<Edition[]>([]);
  const [date, setDate] = useState("");
  useEffect(() => {
    function sync() {
      setSaved(read(archive));
      setRecent(read(latest));
      setDate(dateKey());
    }
    sync();
    const timer = setInterval(() => setDate(dateKey()), 60000);
    window.addEventListener("storage", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function save(item: Edition) {
    const entries = [item, ...read(archive).filter(e => e.word !== item.word)].slice(0, 365);
    store(archive, entries);
    setSaved(entries);
  }

  function remember(item: Edition) {
    const entries = [item, ...read(latest).filter(e => e.date !== item.date)].slice(0, 2);
    store(latest, entries);
    setRecent(entries);
  }
  return { date, saved, save, remember, entry: recent.find(e => e.date === date), yesterday: recent.find(e => e.date === dateKey(-1)) };
}

export function Saved({ entries }: { entries: Edition[] }) {
  if (!entries.length) return null;
  return (
    <details className="extra">
      <summary>Saved daily words · {entries.length}</summary>
      {entries.map(entry => <details key={entry.word} className="stored">
        <summary>{entry.word}</summary>
        <p>{entry.meaning} {entry.when}</p>
        <p>{entry.prompt}</p>
        <Copy label="copy prompt" context={entry.word} text={entry.prompt} />
        <a href={guides[entry.source]} target="_blank" rel="noreferrer">{entry.source} ↗</a>
      </details>)}
    </details>
  );
}

export function Daily({ live, editions }: { live: boolean; editions: ReturnType<typeof useEditions> }) {
  const { date, entry, saved, save, remember } = editions;
  const [attempt, retry] = useState({ date: "", id: 0 });
  const [error, setError] = useState("");
  const enabled = live || attempt.date === date;

  useEffect(() => {
    if (!date || entry || !enabled) return;
    const controller = new AbortController();
    setError("");
    async function load() {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(21000)]);
      const item = await play({ action: "daily" }, signal);
      if (!validEdition(item) || item.date !== date) throw new Error();
      if (!controller.signal.aborted) remember(item);
    }
    load().catch(error => {
      if (!controller.signal.aborted) setError(failure(error));
    });
    return () => controller.abort();
  }, [date, !!entry, enabled, attempt]);

  return (
    <section className="chapter daily" id="today" tabIndex={-1} aria-labelledby="daily-title">
      <header><h2 id="daily-title"><span className="folio" aria-hidden="true">01</span>Word of the day</h2><a href="#guess">guess ↓</a></header>
      {entry ? <Article key={date} entry={entry} saved={saved.some(e => e.word === entry.word)} save={() => save(entry)} /> :
        !date || (enabled && !error) ? <div className="daily-load" role="status">reading the guides…</div> :
        <LocalWord date={date} error={enabled ? error : ""} retry={() => retry(n => ({ date, id: n.id + 1 }))} />}
    </section>
  );
}

function LocalWord({ date, error, retry }: { date: string; error: string; retry: () => void }) {
  const word = anchors[Math.floor(Date.parse(date) / 86400000) % anchors.length];
  return (
    <div className="spread">
      <div>
        <small>from the collection</small>
        <h3>{word.word}</h3>
        <p>{word.meaning}</p>
      </div>
      <div>
        <small>try saying</small>
        <p>{word.clause}</p>
        <div className="daily-tools">
          <Copy label="copy instruction" context={word.word} text={word.clause} />
          <button onClick={retry}>{error ? "retry live word" : "get live word"}</button>
        </div>
        <div role="status">{error}</div>
      </div>
    </div>
  );
}

function isCodeLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return /^(?:(?:export|async|default)\s+)*(?:def|import|from|function|const|let|var|class|type|interface|return|throw|try|catch|public|private|fn|pub|SELECT|CREATE|INSERT|UPDATE|DELETE)\b/.test(trimmed)
    || /^(?:\/\*\*|\*\/|\*(?:\s|$)|\/\/)/.test(trimmed)
    || /=>|[{};]$/.test(trimmed)
    || /^ {2,}\S/.test(line);
}

function splitReply(reply: string): { kind: "prose" | "code"; text: string }[] {
  const lines = reply.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().split("\n");
  const blocks: { kind: "prose" | "code"; lines: string[] }[] = [];
  let inBlockComment = false;
  for (const line of lines) {
    const trimmed = line.trim();
    const startsComment = trimmed.startsWith("/**") || trimmed.startsWith("/*");
    const endsComment = trimmed.includes("*/");
    const code = inBlockComment || startsComment || isCodeLine(line);
    if (startsComment && !endsComment) inBlockComment = true;
    else if (endsComment) inBlockComment = false;
    if (!trimmed) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.lines[prev.lines.length - 1] !== "") prev.lines.push("");
      continue;
    }
    const kind: "prose" | "code" = code ? "code" : "prose";
    const last = blocks[blocks.length - 1];
    if (last && last.kind === kind) last.lines.push(line);
    else blocks.push({ kind, lines: [line] });
  }
  return blocks
    .map(block => ({ kind: block.kind, text: block.lines.join("\n").trim() }))
    .filter(block => block.text);
}

function Reply({ text }: { text: string }) {
  const blocks = splitReply(text);
  if (!blocks.some(block => block.kind === "code")) {
    return <p className="reply-prose">{blocks.map(block => block.text).join("\n\n")}</p>;
  }
  return (
    <div className="reply-mixed">
      {blocks.map((block, i) => block.kind === "code"
        ? <pre key={i} className="code-block"><code>{block.text}</code></pre>
        : <p key={i} className="reply-prose">{block.text}</p>)}
    </div>
  );
}

function Article({ entry, saved, save }: { entry: Edition; saved: boolean; save: () => void }) {
  const [topic, setTopic] = useState("");
  const { result, ask, status, reset } = useCoach();
  const reply = result?.detail ?? entry.reply;
  const date = new Date(entry.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="spread">
      <div>
        <small>{date.toLowerCase()} · AI sample · <a href={guides[entry.source]} target="_blank" rel="noreferrer">{entry.source} guide ↗</a></small>
        <h3>{entry.word}</h3>
        <p>{entry.meaning}</p>
        <small>when to use it</small><p>{entry.when}</p>
        <div className="daily-tools">
          <button disabled={saved} onClick={save}>{saved ? "✓ in lexicon" : "+ save to lexicon"}</button>
          <Explain id={"daily:" + entry.word} />
        </div>
      </div>
      <div>
        <div aria-live="polite"><div key={result ? topic : "original"} className="sample">
          <small>try saying</small><p>{result?.text ?? entry.prompt}</p>
          <small>{result ? topic + " · AI reply" : "sample reply"}</small>
          <Reply text={reply} />
        </div></div>
        <Copy label="copy prompt" context={entry.word} text={result?.text ?? entry.prompt} />
        <div className="topics" role="group" aria-label="example topic">
          <small>Try another example · AI</small>
          {["coding", "business", "writing", "everyday"].map(name => (
            <button key={name} aria-pressed={topic === name && !!result}
              onClick={() => { setTopic(name); ask({ action: "example", id: "daily:" + entry.word, topic: name }); }}>{name}</button>
          ))}
          {(status || result) && <button onClick={reset}>original</button>}
        </div>
        <div role="status">{status}</div>
      </div>
    </div>
  );
}
