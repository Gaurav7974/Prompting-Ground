import raw from "../data/anchors.json";
import aliases from "../data/aliases.json";
import tasks from "../data/tasks.json";
import first from "../data/opening.json";
import type { Anchor, Deal, Role } from "./types";

export { tasks };
export const anchors = raw as Anchor[];
export const anchorById = new Map(anchors.map(a => [a.id, a]));
export const surfaceToAnchor = new Map(anchors.map(a => [a.word, a]));
export const aliasesByAnchor = new Map(anchors.map(a => [a.id, [] as string[]]));
for (const { word, anchorId } of aliases) {
  surfaceToAnchor.set(word, anchorById.get(anchorId)!);
  aliasesByAnchor.get(anchorId)!.push(word);
}

export const pools: Role[][] = [["method", "grounding"], ["quality", "shape", "audience"]];
export const byRole = new Map(pools.flat().map(role => [role, anchors.filter(a => a.role === role)]));

export function catalogWith(discovered: Anchor[]) {
  const words = [...discovered, ...anchors];
  return {
    words,
    byId: new Map(words.map(a => [a.id, a])),
    groups: new Map(pools.flat().map(role => [role, words.filter(a => a.role === role)])),
  };
}
export type Catalog = ReturnType<typeof catalogWith>;

export const opening: Deal = {
  id: "opening",
  taskId: first.taskId,
  reels: first.surfaces.map(surface => ({ surface, anchorId: surfaceToAnchor.get(surface)!.id })) as Deal["reels"],
  frames: [first.frames[0], first.frames[1]],
};
