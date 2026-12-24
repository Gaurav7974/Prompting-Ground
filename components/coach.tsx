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

  async function ask(body: Record<string, string>) {
    reset();
    const controller = new AbortController();
    active.current = controller;
    setStatus("writing…");
    try {
      const response = await fetch("/api/play", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(21000)]),
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setStatus(response.status === 429 ? "busy right now. try again shortly." :
          response.status === 503 ? "AI is off on this server." : "no reply. try again.");
        return;
      }
      const note = await response.json();
      if (controller.signal.aborted) return;
      setResult(note);
      setStatus("");
    } catch {
      if (!controller.signal.aborted) setStatus("couldn’t connect. try again.");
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
