import { anchorById, surfaceToAnchor } from "./words";
import type { Face } from "./types";

export const key = "prompting-ground:lexicon:v2";
type Move = { n: number; first: number; last: number; seen: string[]; applied: number; appliedAt: number; recalledAt: number };
export type Book = Map<string, Move>;

// Keep reads and writes within the same budget. Never save a book we can't load.
const maxBytes = 1024 * 1024;
function fits(raw: string) {
  return raw.length <= maxBytes && new TextEncoder().encode(raw).length <= maxBytes;
}

export function parse(raw: string | null): Book {
  const book: Book = new Map();
  if (!raw || !fits(raw)) return book;
  try {
    const value = JSON.parse(raw);
    if (value?.v !== 2 || !value.moves || typeof value.moves !== "object") return book;
    for (const id of Object.keys(value.moves)) {
      // A second tab may have collected a new word before this tab refreshes its catalog.
      const guide = /^guide:[a-z]+(?:-[a-z]+)*$/.test(id) && id.length >= 9 && id.length <= 32;
      if (!guide && !anchorById.has(id)) continue;
      const move = value.moves[id];
      if (!move || !Number.isFinite(move.n) || !Number.isFinite(move.first) ||
          !Number.isFinite(move.last) || !Array.isArray(move.seen)) continue;
      const seen = new Set<string>();
      for (const word of move.seen) {
        if (surfaceToAnchor.get(word)?.id === id || (guide && typeof word === "string" && "guide:" + word.toLowerCase().replace(/\s+/g, "-") === id)) seen.add(word);
        if (seen.size === 12) break;
      }
      book.set(id, {
        n: Math.max(1, Math.min(9999, Math.floor(move.n))),
        first: move.first,
        last: move.last,
        seen: [...seen],
        applied: Number.isFinite(move.applied) ? Math.max(0, Math.min(9999, Math.floor(move.applied))) : 0,
        appliedAt: Number.isFinite(move.appliedAt) ? move.appliedAt : 0,
        recalledAt: Number.isFinite(move.recalledAt) ? move.recalledAt : 0,
      });
    }
  } catch {}
  return book;
}

export function merge(a: Book, b: Book): Book {
  const combined = new Map(a);
  for (const [id, item] of b) {
    const old = a.get(id);
    combined.set(id, old ? {
      n: Math.max(old.n, item.n),
      first: Math.min(old.first, item.first),
      last: Math.max(old.last, item.last),
      seen: [...new Set([...old.seen, ...item.seen])].sort().slice(0, 12),
      applied: Math.max(old.applied ?? 0, item.applied ?? 0),
      appliedAt: Math.max(old.appliedAt ?? 0, item.appliedAt ?? 0),
      recalledAt: Math.max(old.recalledAt ?? 0, item.recalledAt ?? 0),
    } : item);
  }
  return combined;
}

export function read() {
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return new Map<string, Move>();
  }
}

export function save(book: Book) {
  const next = merge(book, read());
  const value = JSON.stringify({ v: 2, moves: Object.fromEntries([...next].sort(([a], [b]) => a.localeCompare(b))) });
  try {
    const stored = localStorage.getItem(key);
    if (stored !== value && (!stored || fits(stored)) && fits(value)) localStorage.setItem(key, value);
  } catch {}
  return next;
}

export function record(book: Book, deal: { reels: Face[] }, now: number, changed?: number) {
  const next = merge(book, read());
  const fresh: string[] = [];
  for (const [index, { anchorId, surface }] of deal.reels.entries()) {
    if (changed !== undefined && changed !== index) continue;
    const old = next.get(anchorId);
    if (!old) fresh.push(anchorId);
    next.set(anchorId, {
      n: Math.min(9999, (old?.n ?? 0) + 1),
      first: old?.first ?? now,
      last: now,
      seen: [...new Set([...(old?.seen ?? []), surface])].slice(0, 12),
      applied: old?.applied ?? 0,
      appliedAt: old?.appliedAt ?? 0,
      recalledAt: old?.recalledAt ?? 0,
    });
  }
  return { book: save(next), fresh };
}

function stamp(book: Book, ids: string[], now: number, kind: "applied" | "recalled") {
  const next = merge(book, read());
  for (const id of ids) {
    if (!anchorById.has(id) && !next.has(id)) continue;
    const old = next.get(id);
    next.set(id, {
      n: old?.n ?? 1,
      first: old?.first ?? now,
      last: now,
      seen: old?.seen ?? [],
      applied: Math.min(9999, (old?.applied ?? 0) + (kind === "applied" ? 1 : 0)),
      appliedAt: kind === "applied" ? now : (old?.appliedAt ?? 0),
      recalledAt: kind === "recalled" ? now : (old?.recalledAt ?? 0),
    });
  }
  return save(next);
}

export function recordApplied(book: Book, ids: string[], now: number) {
  return stamp(book, ids, now, "applied");
}

export function recordRecalled(book: Book, id: string, now: number) {
  return stamp(book, [id], now, "recalled");
}
