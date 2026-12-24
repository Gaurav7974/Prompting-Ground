import "server-only";
import { readGuide } from "./feeds";
import { guides, validEdition, type Edition } from "./daily";
import { Busy, coach, dailyText, Limited, withModel } from "./groq";

let current: { date: string; promise: Promise<Edition> } | undefined;

async function generate(date: string, charge: (cost: number) => boolean) {
  const day = Date.parse(date) / 86400000;
  const sources = Object.keys(guides) as (keyof typeof guides)[];
  const deadline = AbortSignal.timeout(18000);
  function fallback(error: unknown) {
    if (error instanceof Busy || deadline.aborted) throw error;
    return null;
  }
  for (let i = 0; i < sources.length; i++) {
    if (!charge(1)) throw new Limited();
    const source = sources[(day + i) % sources.length];
    const sections = await readGuide(source, deadline);
    if (!sections.length) continue;
    const index = (Math.floor(day / sources.length) + i) % sections.length;
    const excerpt = [sections[index], sections[(index + 1) % sections.length]].join(" ").replace(/\s+/g, " ").slice(0, 4800);
    const note = await withModel(model => {
      if (!charge(1)) throw new Limited();
      return dailyText(model, excerpt, deadline);
    }).catch(fallback);
    if (!note) continue;
    for (const field of ["word", "other", "third"]) {
      if (typeof note[field] === "string") note[field] = note[field].trim().replace(/[‐‑–]/g, "-");
    }
    if (typeof note.word !== "string" || !/^[a-z][a-z -]{1,47}$/i.test(note.word) || note.word.split(/\s+/).length > 4) continue;
    const normalized = excerpt.toLowerCase().replace(/[‐‑–]/g, "-");
    if (!new RegExp("\\b" + note.word.toLowerCase() + "\\b").test(normalized)) continue;
    const example = await withModel(model => {
      if (!charge(1)) throw new Limited();
      return coach(model, "example", { word: note.word, instruction: note.meaning, topic: "software development" }, deadline, charge);
    }).catch(fallback);
    if (!example) continue;
    const edition = { ...note, prompt: example.text, reply: example.detail, source, date };
    if (validEdition(edition)) return edition as Edition;
  }
  throw new Error("No verified term");
}

// Concurrent readers share one request. A failed refresh can be retried.
export function today(charge: (cost: number) => boolean) {
  const date = new Date().toISOString().slice(0, 10);
  if (current?.date !== date) {
    current = { date, promise: generate(date, charge).catch(error => {
      if (current?.date === date) current = undefined;
      throw error;
    }) };
  }
  return current.promise;
}
