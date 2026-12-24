import { guides } from "./feeds";
export { guides };

export type Edition = {
  date: string; source: keyof typeof guides; word: string; meaning: string; when: string;
  prompt: string; reply: string; quiz: string; why: string; other: string; third: string;
};

export function validEdition(value: Edition) {
  if (!value || typeof value.source !== "string" || !Object.hasOwn(guides, value.source) || typeof value.date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(value.date)) return false;
  const terms = [value.word, value.other, value.third];
  return terms.every(term => typeof term === "string" && term.split(/\s+/).length <= 4 && /^[a-z][a-z -]{1,47}$/i.test(term)) &&
    new Set(terms.map(term => term.trim().toLowerCase())).size === 3 &&
    [value.meaning, value.when, value.prompt, value.reply, value.quiz, value.why].every(text =>
      typeof text === "string" && text.trim() && text.length <= 500 && !/https?:|www\./i.test(text));
}
