import { useEffect, useRef, useState } from "react";
import { failure, hasText, play } from "./play";
import type { Anchor, Spin } from "@/lib/types";

type Pair = { before: string; after: string; model: string };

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
      const { task, ticket } = await play({ action: "task", taskId: local.taskId },
        AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]));
      if (!hasText(task, 100) || !hasText(ticket, 2048)) throw new Error();
      if (request.current === controller) return controller.signal.aborted ? local : { ...local, task, ticket };
    } catch {
      if (request.current !== controller) return;
      setMessage(controller.signal.aborted ? "" : "Using a prompt from the collection.");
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
        if (!hasText(text, 340)) throw new Error();
        if (controller.signal.aborted) return;
        cache.current.set(id, text);
        if (cache.current.size > 128) cache.current.delete(cache.current.keys().next().value!);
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
    play({ action: "word", taskId: spin.taskId, ticket: spin.ticket, id },
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .then((answer: Pair) => {
        if (controller.signal.aborted) return;
        if (!hasText(answer?.before, 700) || !hasText(answer?.after, 700)) throw new Error();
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
