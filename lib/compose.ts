import { anchorById, tasks } from "./words";
import type { Deal } from "./types";
import frames from "../data/frames.json";

export { frames };

export function taskText(id: string) {
  const text = tasks.find(t => t.id === id)!.text;
  return text[0].toUpperCase() + text.slice(1) + ".";
}

export function dealTask(deal: Deal) {
  return deal.live?.task ?? taskText(deal.taskId);
}

export function clauses(deal: Deal) {
  const live = deal.live;
  return deal.reels.map((face, i) =>
    live && live.ids[i] === face.anchorId ? live.steps[i] : anchorById.get(face.anchorId)!.clause,
  );
}

export function folded(deal: Deal) {
  const parts = deal.reels.map((face, i) => frames[deal.frames[i]].replace("@", face.surface));
  return [dealTask(deal), ...parts].join(" ");
}

export function unfolded(deal: Deal) {
  return [dealTask(deal), ...clauses(deal)].join(" ");
}

export function structuredText(goal: string, instructions: string[], input?: string, examples?: string) {
  const sections = [`# Goal\n${goal}`];
  if (input?.trim()) sections.push(`# Input\n${input.trim()}`);
  if (examples?.trim()) sections.push(`# Examples\n${examples.trim()}`);
  sections.push(`# Instructions\n${instructions.join(" ")}`);
  return sections.join("\n\n");
}

export function copyText(deal: Deal) {
  return structuredText(dealTask(deal), clauses(deal));
}

export function recipeText(taskId: string, ingredients: string[], brief: string, task = taskText(taskId)) {
  return [`# Goal\n${task}`, brief, `# Instructions\n${ingredients.map(id => anchorById.get(id)!.clause).join(" ")}`].join("\n\n");
}

export function wordPrompt(task: string, word: string) {
  return task + " " + word + ".";
}
