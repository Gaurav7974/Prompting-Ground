"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { validGuideWord } from "@/lib/guide-word";
import { play } from "./play";
import { useSection } from "./use-section";
import { createSound, soundKey } from "@/lib/sound";
import { useGroq, useAnswers } from "@/components/use-groq";
import { Icon } from "@/components/icon";
import { Recipes } from "@/components/recipes";
import { Daily, useEditions } from "@/components/daily";
import { Meaning } from "@/components/reveal";
import { Reel } from "@/components/reel";
import { Panel, Copy, WordNote } from "@/components/panel";
import { Lexicon, useLexicon } from "@/components/lexicon";
import { GuessWord } from "@/components/guess-word";
import { Radar } from "@/components/radar";
import { opening, catalogWith, tasks, anchorInTrack, inTrack } from "@/lib/words";
import { taskText, wordPrompt } from "@/lib/compose";
import type { Anchor, Spin, Track } from "@/lib/types";

function pick<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function newWheel(anchor: Anchor, anchors: Anchor[]) {
  const others = anchors.filter(a => a !== anchor);
  const words = Array.from({ length: 4 }, () => others.splice(Math.floor(Math.random() * others.length), 1)[0].word);
  words.splice(2, 0, anchor.word);
  return words;
}

const first: Spin = {
  id: "opening", taskId: opening.taskId, task: taskText(opening.taskId),
  reels: [{ surface: "dialogue", anchorId: "dialogue" }],
  wheel: ["concise", "narrative", "dialogue", "checklist", "ranked"],
};

export function Playground({ initialWords, checked }: { initialWords: Anchor[]; checked: string }) {
  useSection();
  const editions = useEditions();
  const [current, setCurrent] = useState(first);
  const [motion, setMotion] = useState<string[] | "reading">();
  const strip = Array.isArray(motion) ? motion : undefined;
  const [panel, setPanel] = useState<"word" | "history" | null>(null);
  const [undo, setUndo] = useState<Spin>();
  const [history, setHistory] = useState<Spin[]>([]);
  const [sound] = useState(createSound);
  const [enabled, setEnabled] = useState(false);
  const [more, setMore] = useState(false);
  const disclosure = useRef<HTMLButtonElement>(null);
  const reduced = useRef(false);
  const groq = useGroq();
  const [live, setLive] = useState(true);
  const [track, setTrack] = useState<Track>("all");
  const [trackSwap, setTrackSwap] = useState({ n: 0, dir: 1 });
  const tracksRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ x: 0, w: 0, ready: false });
  useLayoutEffect(() => {
    const group = tracksRef.current;
    if (!group) return;
    function measure() {
      const active = group!.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
      if (!active) return;
      setIndicator(prev => ({ x: active.offsetLeft, w: active.offsetWidth, ready: prev.ready || active.offsetWidth > 0 }));
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(group);
    return () => ro.disconnect();
  }, [track]);
  const [discovered, setDiscovered] = useState(initialWords);
  const refreshed = useRef(checked);
  const catalog = useMemo(() => catalogWith(discovered), [discovered]);
  const { words: anchors, byId: anchorById, groups: byRole } = catalog;
  const trackAnchors = useMemo(() => anchors.filter(a => anchorInTrack(a, track)), [anchors, track]);
  const trackTasks = useMemo(() => tasks.filter(t => inTrack(t, track)), [track]);
  const date = editions.date;
  useEffect(() => {
    if (!date || !live || refreshed.current === date) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(21000)]);
    play({ action: "discover" }, signal).then(({ words }) => {
      if (!controller.signal.aborted && Array.isArray(words)) {
        refreshed.current = date;
        setDiscovered(old => {
          const known = new Set(old.map(a => a.id));
          const fresh: Anchor[] = [];
          for (const item of words) {
            if (!item || known.has(item.id) || !validGuideWord(item)) continue;
            known.add(item.id);
            fresh.push(item);
          }
          return fresh.length ? [...fresh, ...old] : old;
        });
      }
    }).catch(() => {}); // Keep the persisted catalog when the guides are offline.
    return () => controller.abort();
  }, [date, live]);
  const [open, setOpen] = useState(false);
  const spinning = !!strip || groq.preparing;
  const { book, fresh, isNew, recall } = useLexicon(current, !spinning, catalog);
  const anchor = anchorById.get(current.reels[0].anchorId)!;
  const meaning = anchor.meaning;
  const prompt = wordPrompt(current.task, anchor.word);
  const { pair, error, retry } = useAnswers(current, open && live && !spinning);
  const answers = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) answers.current?.scrollIntoView({ block: "nearest", behavior: reduced.current ? "instant" : "smooth" });
  }, [open]);

  const land = useCallback(() => setMotion("reading"), []);

  useEffect(() => {
    if (motion !== "reading") return;
    const timer = setTimeout(() => setMotion(undefined), 1400);
    return () => clearTimeout(timer);
  }, [motion]);

  useEffect(() => {
    try {
      setEnabled(localStorage.getItem(soundKey) === "on");
    } catch {}
    return sound.close;
  }, [sound]);

  function toggleSound() {
    if (enabled) sound.stop();
    else sound.prepare();
    setEnabled(!enabled);
    try {
      localStorage.setItem(soundKey, enabled ? "off" : "on");
    } catch {}
  }

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = media.matches;
    function update() {
      reduced.current = media.matches;
      if (media.matches || document.hidden) {
        sound.stop();
        setMotion(undefined);
      }
    }
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [sound]);

  function spin(replacement?: Anchor, nextTrack = track) {
    if (spinning) return;
    groq.cancel();
    const pool = nextTrack === track ? trackAnchors : anchors.filter(a => anchorInTrack(a, nextTrack));
    const usable = pool.length ? pool : anchors;
    const unseen = discovered.filter(a => a !== anchor && !book.has(a.id) && anchorInTrack(a, nextTrack));
    const feature = unseen.length && (current === first || Math.random() < 0.25);
    const candidates = feature ? unseen.slice(0, 3) : usable.filter(a => a !== anchor);
    const target = replacement ?? pick(candidates.length ? candidates : usable);
    const wheel = newWheel(target, usable.length >= 5 ? usable : anchors);
    setPanel(null);
    setUndo(replacement ? current : undefined);
    setCurrent({ ...current, id: Math.random().toString(36), wheel,
      reels: [{ surface: target.word, anchorId: target.id }] });
    if (!reduced.current && !document.hidden && !replacement) {
      const between = newWheel(pick(usable.length >= 5 ? usable : anchors), usable.length >= 5 ? usable : anchors);
      setMotion([...current.wheel, ...between, ...wheel]);
      if (enabled) sound.start();
    } else setMotion(undefined);
  }

  function changeTrack(nextTrack: Track) {
    if (spinning || nextTrack === track) return;
    const order: Track[] = ["all", "everyday", "coding"];
    const dir = order.indexOf(nextTrack) > order.indexOf(track) ? 1 : -1;
    setTrack(nextTrack);
    groq.cancel();
    const pool = anchors.filter(a => anchorInTrack(a, nextTrack));
    const tPool = tasks.filter(t => inTrack(t, nextTrack));
    const needAnchor = nextTrack === "coding" ? anchor.track !== "coding" : !anchorInTrack(anchor, nextTrack);
    const currentTask = tasks.find(t => t.id === current.taskId);
    const needTask = currentTask ? !inTrack(currentTask, nextTrack) : false;
    if (!needAnchor && !needTask) return;
    const nextAnchor = needAnchor
      ? pick(nextTrack === "coding" ? pool.filter(a => a.track === "coding") : pool)
      : anchor;
    const targetAnchor = nextAnchor ?? anchor;
    const nextTaskId = needTask && tPool.length ? pick(tPool).id : current.taskId;
    const wheel = newWheel(targetAnchor, pool.length >= 5 ? pool : anchors);
    setPanel(null);
    setUndo(undefined);
    setMotion(undefined);
    setTrackSwap(old => ({ n: old.n + 1, dir }));
    setCurrent({
      id: Math.random().toString(36),
      taskId: nextTaskId,
      task: needTask ? taskText(nextTaskId) : current.task,
      ticket: needTask ? undefined : current.ticket,
      wheel,
      reels: [{ surface: targetAnchor.word, anchorId: targetAnchor.id }],
    });
  }

  async function newTask() {
    if (spinning) return;
    const tPool = trackTasks.length > 1 ? trackTasks : tasks;
    const taskId = pick(tPool.filter(t => t.id !== current.taskId && taskText(t.id) !== current.task)).id;
    const local = { ...current, id: Math.random().toString(36), taskId, task: taskText(taskId), ticket: undefined };
    setUndo(undefined);
    groq.cancel();
    const next = live ? await groq.prepare(local) : local;
    if (next) setCurrent(next.task === current.task ? local : next);
  }

  function restore(item: Spin) {
    setPanel(null);
    sound.stop();
    groq.cancel();
    setMotion(undefined);
    setCurrent(item);
    setUndo(undefined);
  }

  useEffect(() => {
    if (spinning) return;
    setHistory(old => old.includes(current) ? old :
      [current, ...old.filter(item => wordPrompt(item.task, item.reels[0].surface) !== prompt)].slice(0, 12));
  }, [current, prompt, spinning]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== " ") return;
      if (document.getElementById("reels")!.getBoundingClientRect().bottom < window.innerHeight / 2) return;
      if (event.defaultPrevented || more || event.repeat || event.isComposing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || panel || spinning) return;
      if ((event.target as HTMLElement)?.closest?.("button,a,input,select,textarea,summary,[contenteditable],.chapter")) return;
      event.preventDefault();
      spin();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  useEffect(() => {
    if (!more || panel) return;
    function outside(event: Event) {
      if (!(event.target as Element)?.closest?.(".tools, dialog")) setMore(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMore(false);
      disclosure.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [more, panel]);

  const closePanel = useCallback(() => setPanel(null), []);

  return (
    <main onKeyDown={event => {
      if (event.repeat && event.key === "Enter" && event.target instanceof HTMLButtonElement) event.preventDefault();
    }}>
      <div className="page" id="reels" tabIndex={-1}>
        <header className="top">
          <h1 className="wordmark" aria-label="Prompting Ground">
            <span>Prompting</span> <em>Ground</em><i className="wordmark-mark" aria-hidden="true">.</i>
          </h1>
          <button className="recent" aria-label="History" aria-haspopup="dialog" onClick={() => setPanel("history")}>
            <Icon name="history" /><span>History</span>
          </button>
          <a id="collection-link" href="#lexicon" aria-label={"Lexicon " + book.size}>
            <Icon name="book" /><span key={fresh.join()} className={fresh.length ? "stamp" : ""}>Lexicon <b>{book.size}</b></span>
          </a>
          <div className="tools">
            <button ref={disclosure} className="more" aria-expanded={more} aria-controls="secondary"
              onClick={() => setMore(!more)} aria-label="more" title="settings and links"><Icon name="settings" /></button>
            <div id="secondary" className="secondary" data-open={more}>
              <button className="sound" aria-label="sound" aria-pressed={enabled} onClick={toggleSound}>
                <Icon name={enabled ? "audio" : "muted"} />Sound {enabled ? "on" : "off"}
              </button>
              <button className="live-toggle" title="use AI for examples and answers" disabled={spinning} aria-pressed={live} onClick={() => { setLive(!live); setOpen(false); }}>
                live {live ? "on" : "off"}
              </button>
              <a href="#today" onClick={() => setMore(false)}>Word of the day ↓</a>
              <a href="#guess" onClick={() => setMore(false)}>Guess the word ↓</a>
              <a href="#recipes" onClick={() => setMore(false)}>Recipes ↓</a>
              <a href="#radar" onClick={() => setMore(false)}>Live radar ↓</a>
            </div>
          </div>
          <span className="sr-only" aria-live="polite" aria-atomic="true">lexicon {book.size} of {anchors.length}</span>
        </header>
        <section className="stage" tabIndex={0} aria-label="prompt">
          <div className="workbench">
            <div className="brief">
              <h2 className="question">What changes<br />with <em>one word?</em></h2>
              <div className="controls">
                <button className="primary" onClick={() => spin()} disabled={spinning}>
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M15 8a6 6 0 1 0 -1 5M15 2v6H9" />
                  </svg>Spin word
                </button>
                <button disabled={spinning && !open} aria-controls="answers" aria-expanded={open}
                  onClick={() => { setLive(true); setOpen(!open); }}>
                  {open ? "Hide comparison" : live ? "See the difference" : "Enable AI"}
                  <span aria-hidden="true">{open ? "↑" : "↓"}</span>
                </button>
              </div>
              <div className="tracks" ref={tracksRef} role="group" aria-label="focus track">
                {(["all", "everyday", "coding"] as const).map(item => (
                  <button key={item} type="button" disabled={spinning} aria-pressed={track === item} onClick={() => changeTrack(item)}>
                    {item === "all" ? "All" : item === "everyday" ? "Everyday" : "Coding"}
                  </button>
                ))}
                <span className="track-indicator" data-ready={indicator.ready} aria-hidden="true"
                  style={{ transform: `translateX(${indicator.x}px) scaleX(${indicator.w})` }} />
              </div>
            </div>
            <div className="selection">
              <button className="word" data-landed={motion === "reading"} aria-haspopup="dialog" title="Explore or replace this word" disabled={spinning}
                onClick={event => { event.currentTarget.focus(); setPanel("word"); }}>
                <span className="sr-only">{strip ? "Spinning" : anchor.word}</span>
                <span key={trackSwap.n} className={trackSwap.n > 0 ? "track-reel-swap" : undefined}
                  style={{ "--swap-dir": trackSwap.dir } as CSSProperties}>
                  <Reel words={strip ?? current.wheel} moving={!!strip} land={land} sync={sound.sync} />
                </span>
              </button>
              <div key={"def-" + trackSwap.n} className={trackSwap.n > 0 ? "track-def-swap" : undefined}>
                <Meaning word={anchor.word} text={meaning} visible={!motion}>
                  {undo && <button disabled={spinning} onClick={() => restore(undo)}>Undo swap</button>}
                </Meaning>
              </div>
            </div>
          </div>
          <div id="answers" ref={answers} hidden={!open} aria-live="polite">
            {open && (
              <div className="answer-prompt">
                <p>{current.task} {!strip && <em>{anchor.word}.</em>}</p>
                <button disabled={spinning} onClick={newTask}><Icon name="shuffle" />New example</button>
                <Copy label="copy prompt" disabled={spinning} text={prompt} />
                <div className="spin-status">
                  <small role="status">{groq.preparing ? "Writing a new example…" : groq.message}</small>
                  {groq.preparing && <button onClick={groq.useLocal}>use local now</button>}
                </div>
              </div>
            )}
            {open && (spinning || !pair && !error ? <small>{spinning ? "Waiting for the prompt…" : "Writing both answers…"}</small>
              : error ? <div className="answer-fallback">
                <p role="status">{error} <button onClick={retry}>Retry</button></p>
                <small>Try the full instruction in your chat</small>
                <p>{current.task} {anchor.clause}</p>
                <Copy label="copy full instruction" context={anchor.word} text={current.task + " " + anchor.clause} />
              </div>
              : pair && <>
                <div className="answer-grid">
                  <article><h3>Original prompt</h3><p>{pair.before}</p></article>
                  <article><h3>With <em>{anchor.word}</em></h3><p>{pair.after}</p></article>
                </div>
                <small>{pair.before === pair.after ? "Same answer this time." : "One reply each, so some differences may be chance."}</small>
              </>)}
          </div>
        </section>
      </div>
      <Daily live={live} editions={editions} />
      <GuessWord key={editions.yesterday?.date} onCorrect={recall} yesterday={editions.yesterday} save={editions.save} />
      <Recipes taskId={current.taskId} task={current.task} />
      <Lexicon catalog={catalog} deal={current} saved={editions.saved} book={book} task={current.task} recall={recall} />
      <Radar task={current.task} />
      {panel === "history" && (
        <Panel title="History" close={closePanel}>
          <div className="history">
            {history.map(item => (
              <button key={item.id} aria-current={item === current ? "true" : undefined} onClick={() => restore(item)}>
                <em>{item.reels[0].surface}</em><span>{item.task}</span>
              </button>
            ))}
          </div>
        </Panel>
      )}
      {panel === "word" && (
        <Panel title={anchor.word} close={closePanel}>
          {isNew && fresh.includes(anchor.id) && <small className="new">new</small>}
          <WordNote anchor={anchor} meaning={meaning}
            options={byRole.get(anchor.role)!.filter(a => a !== anchor).slice(0, 6)}
            replace={id => spin(anchorById.get(id)!)} />
        </Panel>
      )}
    </main>
  );
}
