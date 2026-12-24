import { failure, hasText, play } from "./play";
import { useEffect, useRef, useState } from "react";

type Note = { text: string; detail: string };

export function useCoach() {
  const active = useRef<AbortController | null>(null);
  const [result, setResult] = useState<Note>();
  const [status, setStatus] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  function reset() {
    active.current?.abort();
    setResult(undefined);
    setStatus("");
  }

  async function ask(body: { action: string; [key: string]: string }) {
    reset();
    const controller = new AbortController();
    active.current = controller;
    setStatus("writing…");
    try {
      const note = await play(body, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
      if (controller.signal.aborted) return;
      if (!hasText(note?.text, 1100) || !hasText(note?.detail, 1100)) throw new Error();
      setResult(note);
      setStatus("");
    } catch (error) {
      if (!controller.signal.aborted) setStatus(failure(error));
    }
  }
  return { result, status, ask, reset, busy: status === "writing…" };
}

export function Explain({ id }: { id: string }) {
  const { ask, status, result, busy } = useCoach();
  return (
    <div className="explain">
      <button type="button" disabled={busy} onClick={() => ask({ action: "explain", id })}>explain simply · AI</button>
      <div role="status">{status || (result && <><p>{result.text}</p><small>useful when</small><p>{result.detail}</p></>)}</div>
    </div>
  );
}
