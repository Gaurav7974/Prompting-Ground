import { retrySeconds } from "@/lib/retry";

let resumeAt = 0;

class PlayError extends Error {}

export function failure(error: unknown) {
  return error instanceof PlayError ? error.message : "Live replies are unavailable right now.";
}

function busy() {
  const seconds = Math.max(1, Math.ceil((resumeAt - Date.now()) / 1000));
  return new PlayError("Live requests are busy. Try again in " + (seconds < 60 ? seconds + "s." : Math.ceil(seconds / 60) + " min."));
}

export function hasText(value: unknown, limit: number): value is string {
  return typeof value === "string" && !!value.trim() && value.length <= limit;
}

// A single limit applies across the spinner, daily word and coach in this tab.
export async function play(body: { action: string; [key: string]: unknown }, signal: AbortSignal) {
  if (Date.now() < resumeAt) throw busy();
  const response = await fetch("/api/play", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(body),
  });
  signal.throwIfAborted();
  if (response.status === 429) {
    resumeAt = Math.max(resumeAt, Date.now() + retrySeconds(response.headers.get("retry-after")) * 1000);
    throw busy();
  }
  if (response.status === 503) throw new PlayError("Live replies are off on this server.");
  if (response.status === 400 && body.action === "word") throw new PlayError("Pick a new example to refresh this prompt.");
  if (!response.ok) throw new Error();
  return response.json();
}
