import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Explain } from "./coach";
import { Icon } from "./icon";
import type { Anchor } from "@/lib/types";
import { aliasesByAnchor } from "@/lib/words";
import { guides } from "@/lib/daily";

export function Panel({ title, close, children }: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  function dismiss() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) close();
    else setLeaving(true);
  }

  useLayoutEffect(() => {
    if (!leaving) return;
    const fallback = window.setTimeout(close, 260);
    return () => clearTimeout(fallback);
  }, [leaving, close]);

  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("button")?.focus();
    return () => {
      dialog.close();
      const more = document.querySelector<HTMLButtonElement>(".more");
      const fallback = more?.offsetWidth ? more : document.getElementById("collection-link");
      const target = trigger instanceof HTMLButtonElement && trigger.isConnected && trigger.offsetWidth && !trigger.disabled ? trigger : fallback;
      target?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog role="dialog" aria-modal="true" ref={ref} aria-labelledby="title" className={leaving ? "leaving" : ""}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onTransitionEnd={event => { if (leaving && event.target === event.currentTarget) close(); }}
      onClick={event => {
        if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) dismiss();
      }}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, select:enabled, summary, a[href]"))
          .filter(item => item.tagName === "SUMMARY" || !item.closest("details:not([open])"));
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}>
      <header>
        <h2 id="title">{title}</h2>
        <button onClick={dismiss} aria-label="close" title="close"><Icon name="close" /></button>
      </header>
      {children}
    </dialog>
  );
}

export function GuideNote({ guide }: { guide: NonNullable<Anchor["guide"]> }) {
  return (
    <div className="guide-note">
      <a href={guides[guide.source] + "#:~:text=" + encodeURIComponent(guide.section)} target="_blank" rel="noreferrer">
        {guide.source} guide ↗
      </a>
      <small> · added {guide.date}</small>
      <p>{guide.when}</p>
      <small>example prompt · AI</small>
      <p>{guide.example}</p>
    </div>
  );
}

export function WordNote({ anchor, meaning, options, replace }: {
  anchor: Anchor;
  meaning?: string;
  options: Anchor[];
  replace: (id: string) => void;
}) {
  const { word } = anchor;
  const others = aliasesByAnchor.get(anchor.id)?.slice(0, 5) ?? [];
  return (
    <div className="note">
      <div className="definition">
        <p>{meaning ?? anchor.meaning}</p>
        {anchor.track === "coding" && <small className="track-note">Coding agent workflow — strongest when tools can inspect files and run checks.</small>}
        <div className="note-links">
          <Explain id={anchor.id} />
          {options.length > 0 && <button onClick={event => {
            const first = event.currentTarget.closest(".note")?.querySelector<HTMLButtonElement>(".swaps button");
            first?.focus({ preventScroll: true });
            first?.scrollIntoView({ block: "center" });
          }}>Alternatives ↓</button>}
        </div>
        {others.length > 0 && <><small>Also known as</small><p className="aliases">{others.join(" · ")}</p></>}
        {anchor.guide && <GuideNote guide={anchor.guide} />}
        <small>Reusable instruction</small>
        <p>{anchor.clause}</p>
        <Copy text={anchor.clause} label="copy instruction" />
        {anchor.why && <><small>Why it works</small><p>{anchor.why}</p></>}
      </div>
      <div className="swaps">
        <small>Replace {word} with</small>
        {options.length ? options.map(option => (
          <button key={option.id} onClick={() => replace(option.id)}>
            <em>{option.word}</em><span>{option.meaning}</span><span aria-hidden="true">↗</span>
          </button>
        )) : <small>No other words fit here.</small>}
      </div>
    </div>
  );
}

function fallback(text: string) {
  const field = document.createElement("textarea");
  const active = document.activeElement;
  field.value = text;
  field.style.position = "fixed";
  field.style.opacity = "0";
  (document.querySelector("dialog[open]") ?? document.body).append(field);
  try {
    field.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

export function Copy({ text, label, context, disabled = false }: { text: string; label: string; context?: string; disabled?: boolean }) {
  const [feedback, setFeedback] = useState<{ id: number; ok: boolean }>();
  const status = !feedback ? "idle" : feedback.ok ? "success" : "error";
  const attempt = useRef(0);
  const timer = useRef<number>(0);

  useLayoutEffect(() => {
    setFeedback(undefined);
    return () => {
      attempt.current++;
      clearTimeout(timer.current);
    };
  }, [text, disabled]);

  async function copy() {
    const id = ++attempt.current;
    clearTimeout(timer.current);
    setFeedback(undefined);
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (id !== attempt.current) return;
      ok = fallback(text);
    }
    if (id !== attempt.current) return;
    setFeedback({ id, ok });
    timer.current = window.setTimeout(() => setFeedback(undefined), 1400);
  }

  const name = context ? label + " " + context : label;
  const message = status === "success" ? "copied" : status === "error" ? "couldn't copy" : "";
  return (
    <button type="button" className="copy" disabled={disabled} onClick={copy} data-status={status} aria-label={name}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path className="back-sheet" d="M4 16H2.5V2.5H16V4" />
        <rect className="front-sheet" x="7" y="7" width="14" height="14" />
        {status === "success" && <path key={feedback?.id} className="check" pathLength="1" d="m7.5 12 3 3 6-6" />}
        {status === "error" && <path d="M12 7v6m0 3v.4" />}
      </svg>
      <span className="copy-target" aria-hidden="true">{label === "copy prompt" && !context ? "Copy" : label.replace(/^copy /, "")}</span>
      <span className="copy-hint" aria-hidden="true">{status === "error" ? message : label}</span>
      <span className="sr-only" role="status">{message && name + ", " + message}</span>
    </button>
  );
}
