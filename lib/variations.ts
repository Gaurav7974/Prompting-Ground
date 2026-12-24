import { aliasesByAnchor, anchorById, byRole } from "./words";
import type { Deal } from "./types";

function sample<T>(items: T[], id: string, count: number) {
  let seed = 0;
  for (const letter of id) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
  const pool = [...items];
  const chosen: T[] = [];
  while (pool.length && chosen.length < count) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    chosen.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return chosen;
}

export function pile(deal: Deal, index: number) {
  const { surface, anchorId } = deal.reels[index];
  const words = [anchorById.get(anchorId)!.word, ...aliasesByAnchor.get(anchorId)!];
  return [surface, ...sample(words.filter(word => word !== surface), deal.id + index, 3)];
}

export function candidates(deal: Deal, index: number) {
  const anchor = anchorById.get(deal.reels[index].anchorId)!;
  const options = byRole.get(anchor.role)!.filter(option =>
    deal.reels.every(reel => reel.anchorId !== option.id && !option.conflicts.includes(reel.anchorId)),
  );
  return sample(options, deal.id + index, 6);
}

export function swap(deal: Deal, index: number, anchorId: string, id: string): Deal {
  const anchor = candidates(deal, index).find(a => a.id === anchorId);
  if (!anchor) return deal;
  const reels: Deal["reels"] = [...deal.reels];
  reels[index] = { surface: anchor.word, anchorId };
  return { ...deal, id, reels };
}
