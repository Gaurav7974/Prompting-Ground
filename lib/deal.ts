import { aliasesByAnchor, byRole, pools, surfaceToAnchor, tasks } from "./words";
import { dealTask, taskText } from "./compose";
import type { Deal, Face, Held } from "./types";

type Random = () => number;

function pick<T>(rng: Random, items: T[]) {
  return items[Math.floor(rng() * items.length)];
}

function choose(rng: Random, index: number, current: Face, other?: Face): Face | undefined {
  const groups = pools[index].map(role => byRole.get(role)!.filter(a =>
    a.id !== current.anchorId && (!other || !a.conflicts.includes(other.anchorId)),
  )).filter(group => group.length);
  if (!groups.length) return;
  const anchor = pick(rng, pick(rng, groups));
  const surface = rng() < 0.65 ? pick(rng, aliasesByAnchor.get(anchor.id)!) : anchor.word;
  return { anchorId: anchor.id, surface };
}

export function deal(rng: Random, held: Held, current: Deal): { deal: Deal; note?: string } {
  if (held.every(Boolean)) return { deal: current, note: "all reels held" };
  const [a, b] = current.reels;
  const left = held[1] ? a : choose(rng, 0, a, held[2] ? b : undefined);
  const right = held[2] ? b : choose(rng, 1, b, left);
  if (!left || !right) return { deal: current, note: "nothing compatible" };
  const taskId = held[0] ? current.taskId : pick(rng, tasks.filter(t => t.id !== current.taskId)).id;
  const indexes = [0, 1, 2, 3];
  const first = held[1] ? current.frames[0] : pick(rng, indexes.filter(i => !held[2] || i !== current.frames[1]));
  const second = held[2] ? current.frames[1] : pick(rng, indexes.filter(i => i !== first));
  return {
    deal: { id: rng().toString(36), taskId, live: held[0] ? current.live : undefined, reels: [left, right], frames: [first, second] },
  };
}

const faces = [
  tasks.map(t => taskText(t.id)),
  ...pools.map(roles => [...surfaceToAnchor].filter(([, a]) => roles.includes(a.role)).map(([word]) => word)),
];

export function strips(rng: Random, target: Deal, held: Held) {
  const landed = [dealTask(target), ...target.reels.map(r => r.surface)];
  return landed.map((word, i) => {
    if (held[i]) return [word];
    const pool = faces[i].filter(w => w !== word);
    const strip = Array.from({ length: 5 }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return [...strip, word];
  });
}
