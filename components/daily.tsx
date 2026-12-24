import { useEffect, useState } from "react";
import { guides, validEdition, type Edition } from "@/lib/daily";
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
      const request = () => fetch("/api/play", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "daily" }),
        signal,
      });
      let response = await request();
      if (response.status === 502 && !signal.aborted) response = await request();
      if (response.status === 503 && !controller.signal.aborted) {
        setError("Daily words need a Groq key. The guessing game works offline.");
        return;
      }
      if (!response.ok) throw new Error();
      const item = await response.json();
      if (!validEdition(item) || item.date !== date) throw new Error();
      if (!controller.signal.aborted) remember(item);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError("Today’s word is unavailable. The guessing game works offline.");
    });
    return () => controller.abort();
  }, [date, !!entry, enabled, attempt]);

  return (
    <section className="chapter daily" id="today" tabIndex={-1} aria-labelledby="daily-title">
      <header><h2 id="daily-title"><span className="folio" aria-hidden="true">01</span>Word of the day</h2><a href="#guess">guess ↓</a></header>
      {entry ? <Article key={date} entry={entry} saved={saved.some(e => e.word === entry.word)} save={() => save(entry)} /> :
        <div className="daily-load" role="status">
          {enabled && !error ? "reading the guides…" : <>{error} <button onClick={() => retry(n => ({ date, id: n.id + 1 }))}>{error ? "try again" : "get today’s word · AI"}</button></>}
        </div>}
    </section>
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
          <p className={/^(def |import |function |const |class | {2,}\S)|[{}]$/m.test(reply) ? "code-reply" : undefined}>{reply}</p>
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
