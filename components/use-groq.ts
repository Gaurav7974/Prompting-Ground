import { useEffect, useRef, useState } from "react";
import type { Anchor, Spin } from "@/lib/types";

type Pair = { before: string; after: string; model: string };

async function play(body: object, signal: AbortSignal) {
  const response = await fetch("/api/play", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    body: JSON.stringify(body),
  });
  if (response.status === 429) throw new Error("Groq is busy. Try again in " + (Number(response.headers.get("retry-after")) || 10) + "s.");
  if (response.status === 503) throw new Error("Live answers need a server key.");
  if (response.status === 400) throw new Error("This task expired. Pick a new example.");
  if (!response.ok) throw new Error("Groq is unavailable.");
  return response.json();
}

function failure(error: unknown) {
  return error instanceof Error && /^(Groq |Live answers |This task )/.test(error.message) ? error.message : "Connection interrupted.";
}

export function useGroq() {
  const request = useRef<AbortController | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => request.current?.abort(), []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPreparing(false);
    setMessage("");
  }

  async function prepare(local: Spin) {
    cancel();
    const controller = new AbortController();
    request.current = controller;
    setPreparing(true);
    try {
      const { task, ticket } = await play({ action: "task", taskId: local.taskId }, controller.signal);
      if (request.current === controller) return { ...local, task, ticket };
    } catch (error) {
      if (request.current !== controller) return;
      setMessage(controller.signal.aborted ? "" : failure(error) + " Using a local example.");
      return local;
    } finally {
      if (request.current === controller) setPreparing(false);
    }
  }

  return { preparing, message, prepare, cancel, useLocal: () => request.current?.abort() };
}

export function useMeaning(anchor: Anchor, live: boolean) {
  const cache = useRef(new Map<string, string>());
  const [note, setNote] = useState<{ id: string; text: string }>();
  useEffect(() => {
    if (!live) {
      setNote(undefined);
      return;
    }
    const { id, meaning } = anchor;
    const cached = cache.current.get(id);
    if (cached) {
      setNote({ id, text: cached });
      return;
    }
    const controller = new AbortController();
    // The normal spin and reading pause take 5.2s. Never replace a sentence mid-read.
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);
    play({ action: "meaning", id }, signal)
      .then(({ text }) => {
        if (typeof text !== "string" || !text.trim() || text.length > 340) throw new Error();
        if (controller.signal.aborted) return;
        cache.current.set(id, text);
        setNote({ id, text });
      })
      .catch(() => {
        if (!controller.signal.aborted) setNote({ id, text: meaning });
      });
    return () => controller.abort();
  }, [anchor, live]);
  if (!live) return anchor.meaning;
  return note?.id === anchor.id ? note.text : undefined;
}

export function useAnswers(spin: Spin, active: boolean) {
  const cache = useRef(new Map<string, Pair>());
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ spin: Spin; error?: string; pair?: Pair }>();
  useEffect(() => {
    if (!active) {
      setResult(undefined);
      return;
    }
    const id = spin.reels[0].anchorId;
    const key = JSON.stringify([spin.task, id]);
    const pair = cache.current.get(key);
    if (pair) {
      setResult({ spin, pair });
      return;
    }
    const controller = new AbortController();
    play({ action: "word", taskId: spin.taskId, ticket: spin.ticket, id }, controller.signal)
      .then((answer: Pair) => {
        if (controller.signal.aborted) return;
        cache.current.set(key, answer);
        if (cache.current.size > 48) cache.current.delete(cache.current.keys().next().value!);
        setResult({ spin, pair: answer });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ spin, error: failure(error) });
      });
    return () => controller.abort();
  }, [spin, active, attempt]);

  return {
    pair: result?.spin === spin ? result.pair : undefined,
    error: result?.spin === spin ? result.error : undefined,
    retry: () => { setResult(undefined); retry(n => n + 1); },
  };
}
