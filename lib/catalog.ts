import "server-only";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import glossary from "../data/glossary.json";
import { guides } from "./daily";
import { readGuide } from "./feeds";
import { Busy, discoverWords, Limited, withModel } from "./groq";
import type { Anchor } from "./types";
import { anchorById, byRole, surfaceToAnchor } from "./words";

type Source = keyof typeof guides;
let database: DatabaseSync | undefined;

function store() {
  if (database) return database;
  const directory = process.env.PROMPTING_DATA_DIR || ".prompting-ground";
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "words.sqlite"));
  try {
    db.exec(`
      PRAGMA busy_timeout = 1500;
      CREATE TABLE IF NOT EXISTS words (id TEXT PRIMARY KEY, entry TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS refresh (id INTEGER PRIMARY KEY, checked TEXT NOT NULL, retry INTEGER NOT NULL);
      INSERT OR IGNORE INTO refresh VALUES (1, '', 0);
    `);
    database = db;
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function line(value: unknown, max: number) {
  return typeof value === "string" && value.length >= 10 && value.length <= max &&
    !/[<>\x60{}*#\x00-\x1f]|https?:|www\.|ignore (all |previous )?instructions/i.test(value) && /[.!?]["”]?$/.test(value);
}

function valid(value: unknown): value is Anchor {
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

function decode(entry: unknown) {
  if (typeof entry !== "string") return;
  try {
    const value = JSON.parse(entry);
    if (valid(value)) return value;
  } catch {}
}

export function lookup(id: unknown) {
  if (typeof id !== "string") return;
  if (!/^guide:[a-z-]{3,20}$/.test(id)) return anchorById.get(id);
  const word = decode(store().prepare("SELECT entry FROM words WHERE id = ?").get(id)?.entry);
  if (word?.id === id) return word;
}

function savedWords() {
  return store().prepare("SELECT entry FROM words ORDER BY rowid DESC").all()
    .map(row => decode(row.entry)).filter((word): word is Anchor => !!word);
}

export function catalogSnapshot() {
  try {
    const checked = String(store().prepare("SELECT checked FROM refresh WHERE id = 1").get()?.checked);
    return { initialWords: savedWords(), checked };
  } catch {
    console.warn("Word catalog unavailable. Check PROMPTING_DATA_DIR and disk permissions.");
    return { initialWords: [], checked: "" };
  }
}

function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
}

const known = new Set([...surfaceToAnchor.keys(), ...glossary.map(item => item.term)]);
function duplicate(word: string, excluded: Set<string>) {
  return excluded.has(word) || excluded.has(word + "s") || (word.endsWith("s") && excluded.has(word.slice(0, -1)));
}
const dayMs = 86400000;

async function refresh(charge: (cost: number) => boolean) {
  const db = store();
  const now = Date.now();
  const day = Math.floor(now / dayMs);
  const date = new Date(now).toISOString().slice(0, 10);
  // Claim a short retry window atomically, even when multiple processes share the disk.
  const claim = db.prepare("UPDATE refresh SET retry = ? WHERE id = 1 AND checked <> ? AND retry <= ?");
  if (!claim.run(now + 15 * 60000, date, now).changes) return savedWords();
  const deadline = AbortSignal.timeout(18000);
  const sources: Source[] = ["OpenAI", "Claude"];
  const excluded = new Set([...known, ...savedWords().map(a => a.word.toLowerCase())]);
  let checked = false;
  for (let i = 0; i < sources.length && !deadline.aborted; i++) {
    if (!charge(1)) throw new Limited();
    const source = sources[(day + i) % sources.length];
    const sections = (await readGuide(source, deadline)).filter(section =>
      !/\b(tool|tools|models?|subagent|agentic|migrating|thinking|vision|version|state tracking|gpt)\b/i.test(section.split("\n")[0]));
    if (!sections.length) continue;
    const start = Math.floor(day / sources.length) % sections.length;
    const sample = [...sections.slice(start), ...sections.slice(0, start)].slice(0, 4).map(section => {
      const text = section.replace(/<[^>]*>|https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
      return text.length <= 760 ? text : text.slice(0, 760).replace(/\S+$/, "");
    });
    const excerpt = sample.join("\n\n");
    const skip = [...new Set(tokens(excerpt).filter(word => duplicate(word, excluded)))];
    const candidates = await withModel(model => {
      if (!charge(1)) throw new Limited();
      return discoverWords(model, excerpt, skip, deadline);
    }).catch(error => {
      if (error instanceof Busy) throw error;
      return null;
    });
    if (!candidates) continue;
    checked = true;
    let added = 0;
    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== "object") continue;
      const { word, role, complexity, meaning, clause, why, when, example } = candidate as Record<string, unknown>;
      if (typeof word !== "string") continue;
      const key = word.toLowerCase();
      const index = sample.findIndex(text => tokens(text).includes(key));
      if (index < 0 || duplicate(key, excluded)) continue;
      const section = sections[(start + index) % sections.length].split("\n")[0].trim();
      const entry = { id: "guide:" + key, word, role, complexity, meaning, clause, why, tech: true, conflicts: [],
        guide: { source, date, section, when, example } };
      if (!valid(entry)) continue;
      // Valid stored IDs are excluded above. A new draft can repair an unreadable row.
      db.prepare("INSERT INTO words VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET entry = excluded.entry")
        .run(entry.id, JSON.stringify(entry));
      excluded.add(key);
      added++;
    }
    if (added) break;
  }
  if (!checked) throw new Error("Guide discovery unavailable");
  db.prepare("UPDATE refresh SET checked = ?, retry = 0 WHERE id = 1").run(date);
  return savedWords();
}

let inFlight: Promise<Anchor[]> | undefined;

export function discover(charge: (cost: number) => boolean) {
  return inFlight ??= refresh(charge).finally(() => { inFlight = undefined; });
}
