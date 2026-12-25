import { useEffect, useMemo, useRef, useState } from "react";
import { aliasesByAnchor, type Catalog } from "@/lib/words";
import { key, merge, parse, read, record, recordRecalled, save, type Book } from "@/lib/lexicon";
import type { Spin } from "@/lib/types";
import { Clash } from "./clash";
import { Explain } from "./coach";
import { Saved } from "./daily";
import type { Edition } from "@/lib/daily";
import { Icon } from "./icon";
import { Copy, GuideNote } from "./panel";
import glossary from "@/data/glossary.json";

export function useLexicon(deal: Spin, complete: boolean, catalog: Catalog) {
  const [book, setBook] = useState<Book>(() => new Map());
  const memory = useRef(book);
  // History and undo retain the original deals. Let evicted deals be collected.
  const stamped = useRef(new WeakSet<Spin>());
  const [stamp, setStamp] = useState({ id: "", fresh: [] as string[] });

  useEffect(() => {
    try {
      localStorage.removeItem("prompting-ground:learner:v1");
    } catch {}
    memory.current = read();
    setBook(memory.current);
    function sync(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== key && event.key !== null)) return;
      if (event.newValue === null) {
        memory.current = read();
        stamped.current = new WeakSet();
        setStamp({ id: "", fresh: [] });
      } else {
        // A newer write or clear may already have overtaken this event.
        try {
          if (localStorage.getItem(key) !== event.newValue) return;
        } catch { return; }
        memory.current = save(merge(memory.current, parse(event.newValue)));
      }
      setBook(memory.current);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (!complete || stamped.current.has(deal)) return;
    stamped.current.add(deal);
    const next = record(memory.current, deal, Date.now());
    memory.current = next.book;
    setBook(next.book);
    setStamp({ id: deal.id, fresh: next.fresh });
  }, [complete, deal]);

  function recall(id: string) {
    memory.current = recordRecalled(memory.current, id, Date.now());
    setBook(memory.current);
  }

  const visible = useMemo(() => new Map([...book].filter(([id]) => catalog.byId.has(id))), [book, catalog]);
  return { book: visible, fresh: stamp.fresh, isNew: stamp.id === deal.id, recall };
}

export function Lexicon({ catalog, book, task, recall, deal, saved }: { catalog: Catalog; deal: Spin; saved: Edition[]; book: Book; task: string; recall?: (id: string) => void }) {
  const anchors = catalog.words;
  const groups = [["all", anchors], ...catalog.groups] as const;
  const [showClash, setShowClash] = useState(false);
  const [hiddenId, setHiddenId] = useState("");
  const [role, setRole] = useState("all");
  const [order, setOrder] = useState("recent");
  const [query, setQuery] = useState("");
  const [selected, select] = useState("");
  function setSelected(id: string) {
    setHiddenId("");
    select(id);
  }
  const search = query.trim().toLowerCase();
  const words = useMemo(() => {
    return anchors.filter(a => book.has(a.id) && (role === "all" || a.role === role) &&
      (!search || [a.word, ...aliasesByAnchor.get(a.id) ?? []].some(name => name.toLowerCase().includes(search))))
      .sort((a, b) => {
        const left = book.get(a.id)!;
        const right = book.get(b.id)!;
        if (order === "recent") return right.last - left.last;
        if (order === "frequent") return right.n - left.n;
        return a.word.localeCompare(b.word);
      });
  }, [anchors, book, order, role, search]);
  const index = Math.max(0, words.findIndex(a => a.id === selected));
  const word = words[index];
  const hidden = word && hiddenId === word.id;
  const move = word && book.get(word.id);
  const start = Math.floor(index / 8) * 8;
  const visible = words.slice(start, start + 8);

  return (
    <section className="chapter lexicon" id="lexicon" tabIndex={-1} aria-labelledby="lexicon-title">
      <header>
        <h2 id="lexicon-title"><span className="folio" aria-hidden="true">04</span>Lexicon</h2>
        <p>{book.size} of {anchors.length} words collected{saved.length > 0 && ` · ${saved.length} daily saved`}</p>
        <a href="#reels">back to spin ↑</a>
      </header>
      <Saved entries={saved} />
      <div className="roles" role="group" aria-label="filter collected words">
        {groups.map(([name, entries]) => {
          const count = entries.filter(a => book.has(a.id)).length;
          return (
            <button key={name} aria-pressed={role === name} onClick={() => {
              setRole(name);
              setSelected("");
            }}>
              {name}<small>{count}/{entries.length}</small>
              <span aria-hidden="true"><i style={{ width: (count / entries.length * 100) + "%" }} /></span>
            </button>
          );
        })}
      </div>
      <div className="word-search">
        <input type="search" aria-label="search collected words and aliases" placeholder="search words and aliases" value={query} onChange={event => {
          setQuery(event.target.value);
          setSelected("");
        }} />
        {query && <button onClick={() => { setQuery(""); setSelected(""); }}>clear</button>}
        <small role="status">{words.length} {words.length === 1 ? "word" : "words"}</small>
      </div>
      {move ? (
        <div className="collection">
          <div>
            <div className="browse">
              <select aria-label="sort words" value={order} onChange={event => {
                setOrder(event.target.value);
                setSelected("");
              }}>
                <option value="recent">recently seen</option>
                <option value="frequent">most seen</option>
                <option value="alphabetical">a to z</option>
              </select>
              {words.length > 1 && <button onClick={() => {
                const step = 1 + Math.floor(Math.random() * (words.length - 1));
                setSelected(words[(index + step) % words.length].id);
              }}><Icon name="dice" />surprise me</button>}
            </div>
            <div className="word-list" role="group" aria-label="collected words">
              {visible.map(item => (
                <button key={item.id} aria-pressed={item.id === word.id} onClick={() => setSelected(item.id)}>
                  {hidden && item.id === word.id ? "covered word" : item.word}<small>×{book.get(item.id)!.n}</small>
                </button>
              ))}
            </div>
            {words.length > 8 && <div className="browse">
              <button disabled={!start} onClick={() => setSelected(words[start - 8].id)}>← previous</button>
              <small>{start + 1}–{start + visible.length} of {words.length}</small>
              <button disabled={start + 8 >= words.length} onClick={() => setSelected(words[start + 8].id)}>next →</button>
            </div>}
          </div>
          <div className="entry">
            <div aria-live="polite">
              <small>{word.role}{word.track === "coding" && " · coding"} · seen {move.n} {move.n === 1 ? "time" : "times"}{move.applied > 0 && ` · applied ${move.applied}×`}</small>
              {hidden ? <>
                <p>What word fits this meaning?</p>
                <p>{word.meaning}</p><Explain key={word.id} id={word.id} />
              </> : <>
                <h3>{word.word}</h3>
                <p>{word.meaning}</p>
              </>}
              {!hidden && (word.guide ? <GuideNote guide={word.guide} /> :
                move.seen.length > 0 && <small>seen as {move.seen.join(" · ")}</small>)}
              {recall && <p className="recall"><button onClick={() => { select(word.id); setQuery(""); setHiddenId(hidden ? "" : word.id); }}>{hidden ? "show the word" : "cover it and name it"}</button>
                {hidden && <button onClick={() => { select(word.id); recall(word.id); setHiddenId(""); }}>I knew it</button>}</p>}
            </div>
            <div className="in-use">
              <small>with your current task</small>
              <p>{hidden ? task : <>{task} <em>{word.clause}</em></>}</p>
              {!hidden && <>
                <Copy label="copy prompt" context={word.word} text={task + " " + word.clause} />
                <Copy label="copy clause" context={word.word} text={word.clause} />
              </>}
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-book">
          <p>{search ? "No matches in this group." : book.size ? "No words in this group yet." : "Your first words appear when a prompt finishes unfolding."}</p>
          {book.size > 0 && <button onClick={() => { setRole("all"); setQuery(""); setSelected(""); }}>all words</button>}
          <a href="#reels">back to spin ↑</a>
        </div>
      )}
      <details className="extra" onToggle={event => { if (event.currentTarget.open) setShowClash(true); }}>
        <summary>Clash · compare two words</summary>
        {showClash && <Clash catalog={catalog} deal={deal} />}
      </details>
      <details className="extra glossary-terms">
        <summary>Glossary</summary>
        <dl>
          {glossary.map(entry => (
            <div key={entry.term}>
              <dt>{entry.term}<small> · {entry.kind}</small></dt>
              <dd>{entry.text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
