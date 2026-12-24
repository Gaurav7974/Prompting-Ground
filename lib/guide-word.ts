import { guides } from "./daily";
import type { Anchor } from "./types";
import { byRole } from "./words";

export function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
}

function line(value: unknown, max: number) {
  return typeof value === "string" && value.length >= 10 && value.length <= max &&
    !/[<>\x60{}*#\x00-\x1f]|https?:|www\.|ignore (all |previous )?instructions/i.test(value) && /[.!?]["”]?$/.test(value);
}

export function validGuideWord(value: unknown): value is Anchor {
  const a = value as Anchor;
  const guide = a?.guide;
  return !!guide && Object.hasOwn(guides, guide.source) && /^\d{4}-\d\d-\d\d$/.test(guide.date) &&
    typeof guide.section === "string" && guide.section.length > 0 && guide.section.length <= 120 &&
    typeof a.word === "string" && /^[a-z]+(?:-[a-z]+)*$/i.test(a.word) && a.word.length >= 3 && a.word.length <= 20 &&
    a.id === "guide:" + a.word.toLowerCase() && byRole.has(a.role) && ["simple", "intermediate", "complex"].includes(a.complexity) &&
    a.tech === true && Array.isArray(a.conflicts) && !a.conflicts.length &&
    line(a.meaning, 240) && line(a.clause, 160) && a.clause.endsWith(".") && line(a.why, 200) &&
    line(guide.when, 200) && line(guide.example, 200) && tokens(guide.example).includes(a.word.toLowerCase()) &&
    !/\b(model|chatbot|AI|assistant)\b/i.test(guide.example) &&
    !/\b(?:prompt|tools?|api|retrieval|rag|markdown|function calls?|system message|hidden reasoning|subagents?|gpt|openai|claude|anthropic)\b/i
      .test([a.word, a.meaning, a.clause, a.why, guide.when, guide.example].join(" "));
}
