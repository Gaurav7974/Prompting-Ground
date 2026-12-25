// Promotes approved entries from .prompting-ground/candidates.json into
// data/anchors.json and data/aliases.json, validating every invariant.
//
// Usage:
//   node scripts/promote-candidate.mjs --list
//   node scripts/promote-candidate.mjs --id foo --id bar
//   node scripts/promote-candidate.mjs --in .prompting-ground/candidates.json --id foo

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROLES = new Set(["method", "grounding", "quality", "shape", "audience"]);
const COMPLEXITIES = new Set(["simple", "intermediate", "complex"]);
const TOKEN_RE = /^[a-z]+(-[a-z0-9]+)*$/;
const PHRASE_RE = /^[a-z]+(?:-[a-z0-9]+)*(?: [a-z]+(?:-[a-z0-9]+)*){0,2}$/;

function parseArgs(argv) {
  const args = { inFile: ".prompting-ground/candidates.json", list: false, ids: [], noValidate: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--list") args.list = true;
    else if (flag === "--no-validate") args.noValidate = true;
    else if (flag === "--in" && argv[i + 1]) args.inFile = argv[++i];
    else if (flag === "--id" && argv[i + 1]) args.ids.push(argv[++i]);
    else throw new Error(`Unknown or incomplete flag: ${flag}`);
  }
  return args;
}

function wordSet(text) {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

function jaccard(a, b) {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const union = a.size + b.size - shared;
  return union ? shared / union : 0;
}

function checkAscii(text, label) {
  if (typeof text !== "string" || !/^[ -~]+$/.test(text) || text.trim() !== text) {
    throw new Error(`Invalid ASCII string for ${label}: ${String(text)}`);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const queuePath = resolve(args.inFile);
  if (!existsSync(queuePath)) throw new Error(`Queue file not found: ${args.inFile}`);
  const queue = JSON.parse(readFileSync(queuePath, "utf8"));
  const candidates = queue.candidates ?? [];

  if (args.list || !args.ids.length) {
    const pending = candidates.filter(c => c.status === "pending-review");
    console.log(`${pending.length} pending-review candidate(s) in ${args.inFile}:`);
    for (const c of pending) {
      console.log(`  - ${c.id} (${c.word}, ${c.role}/${c.track}): ${c.meaning}`);
    }
    return;
  }

  const anchors = JSON.parse(readFileSync("data/anchors.json", "utf8"));
  const aliases = JSON.parse(readFileSync("data/aliases.json", "utf8"));
  const existingIds = new Set(anchors.map(a => a.id));
  const existingSurfaces = new Set([...anchors.map(a => a.word), ...aliases.map(a => a.word)]);
  const existingMeanings = new Set(anchors.map(a => a.meaning.toLowerCase()));
  const clauseSets = anchors.map(a => wordSet(a.clause));

  let promoted = 0;
  for (const id of args.ids) {
    const candidate = candidates.find(c => c.id === id);
    if (!candidate) throw new Error(`Candidate not found in queue: ${id}`);
    if (existingIds.has(candidate.id)) throw new Error(`Anchor id already exists: ${candidate.id}`);
    if (!TOKEN_RE.test(candidate.id) || candidate.id.length > 24) throw new Error(`Invalid anchor id: ${candidate.id}`);
    if (!PHRASE_RE.test(candidate.word) || candidate.word.length < 3 || candidate.word.length > 24) {
      throw new Error(`Invalid anchor word: ${candidate.word}`);
    }
    if (existingSurfaces.has(candidate.word)) throw new Error(`Surface word already exists: ${candidate.word}`);
    if (!ROLES.has(candidate.role)) throw new Error(`Invalid role: ${candidate.role}`);
    if (!COMPLEXITIES.has(candidate.complexity)) throw new Error(`Invalid complexity: ${candidate.complexity}`);
    checkAscii(candidate.meaning, `${id}.meaning`);
    checkAscii(candidate.clause, `${id}.clause`);
    checkAscii(candidate.why, `${id}.why`);
    if (candidate.meaning.length > 90) throw new Error(`${id}.meaning exceeds 90 chars`);
    if (candidate.clause.length < 30 || candidate.clause.length > 150) throw new Error(`${id}.clause must be 30-150 chars`);
    if (candidate.why.length > 110) throw new Error(`${id}.why exceeds 110 chars`);
    if (existingMeanings.has(candidate.meaning.toLowerCase())) throw new Error(`Duplicate meaning for ${id}`);
    const cWords = wordSet(candidate.clause);
    for (const prev of clauseSets) {
      if (jaccard(cWords, prev) >= 0.6) throw new Error(`${id}.clause too similar to existing clause (Jaccard >= 0.6)`);
    }
    const cleanAliases = (candidate.aliases ?? []).filter(al => PHRASE_RE.test(al) && !existingSurfaces.has(al));
    if (cleanAliases.length < 3 || cleanAliases.length > 8) {
      throw new Error(`${id} needs 3-8 unique aliases (got ${cleanAliases.length})`);
    }

    const entry = {
      id: candidate.id,
      role: candidate.role,
      word: candidate.word,
      complexity: candidate.complexity,
      meaning: candidate.meaning,
      clause: candidate.clause,
      why: candidate.why,
      tech: true,
      ...(candidate.track === "coding" ? { track: "coding" } : {}),
      conflicts: [],
    };
    anchors.push(entry);
    for (const word of cleanAliases) {
      aliases.push({ word, anchorId: candidate.id });
      existingSurfaces.add(word);
    }
    existingIds.add(candidate.id);
    existingSurfaces.add(candidate.word);
    existingMeanings.add(candidate.meaning.toLowerCase());
    clauseSets.push(cWords);
    candidate.status = "promoted";
    candidate.promotedAt = new Date().toISOString().slice(0, 10);
    promoted++;
    console.log(`Promoted ${candidate.id} (${candidate.word}) + ${cleanAliases.length} aliases`);
  }

  writeFileSync("data/anchors.json", JSON.stringify(anchors, null, 2) + "\n");
  writeFileSync("data/aliases.json", JSON.stringify(aliases, null, 2) + "\n");
  writeFileSync(queuePath, JSON.stringify(queue, null, 2) + "\n");

  if (!args.noValidate) {
    execFileSync(process.execPath, ["scripts/validate-data.mjs"], { stdio: "inherit" });
  }
  console.log(`Done: promoted ${promoted} anchor(s). Catalog now has ${anchors.length} anchors, ${aliases.length} aliases.`);
}

main();
