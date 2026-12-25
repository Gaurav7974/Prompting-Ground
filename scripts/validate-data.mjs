import { findClash } from "../lib/clash.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(name) {
  const raw = readFileSync(new URL("../data/" + name + ".json", import.meta.url), "utf8");
  assert.match(raw, /^[\x0a\x20-\x7e]+$/);
  const data = JSON.parse(raw);
  assert.match(JSON.stringify(data), /^[\x20-\x7e]+$/);
  return data;
}

const anchors = read("anchors");
const aliases = read("aliases");
const tasks = read("tasks");
const opening = read("opening");
const minima = { method: 28, grounding: 18, quality: 28, shape: 22, audience: 12 };
const approach = a => ["method", "grounding"].includes(a.role);
const ids = new Map(anchors.map(a => [a.id, a]));
const surfaces = new Map();
const token = /^[a-z]+(-[a-z0-9]+)*$/;
const phrase = /^[a-z]+(?:-[a-z0-9]+)*(?: [a-z]+(?:-[a-z0-9]+)*){0,2}$/;
const pick = items => items[Math.floor(Math.random() * items.length)];
const frames = read("frames");
assert(Array.isArray(frames) && frames.length === 4 && new Set(frames).size === 4);
for (const frame of frames) assert.match(frame, /^[A-Z][a-z ]+ @ [a-z ]+\.$/);

function surface(word, id) {
  assert.match(word, phrase);
  assert(!surfaces.has(word) && ids.has(id), word);
  surfaces.set(word, ids.get(id));
}

function line(text, min, max) {
  assert(typeof text === "string" && text.length >= min && text.length <= max, text);
  assert.match(text, /^[ -~]+$/);
  assert.equal(text.trim(), text);
  assert.doesNotMatch(text, /  |\.\.| [.,?!:;]/);
}

assert(anchors.length >= 120 && tasks.length >= 48 && aliases.length >= 450);
for (const rows of [anchors, tasks]) {
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  for (const row of rows) assert.match(row.id, token);
}
for (const { text, track } of tasks) {
  line(text, 12, 28);
  assert.match(text, /^[a-z].*[a-zA-Z0-9]$/);
  assert.doesNotMatch(text, /\bthis\b|\?/i);
  if (track !== undefined) assert.equal(track, "coding", text);
}
assert(new Set(anchors.map(a => a.meaning.toLowerCase())).size === anchors.length);
assert(anchors.filter(a => a.tech).length >= anchors.length / 2);
for (const [role, min] of Object.entries(minima)) {
  assert(anchors.filter(a => a.role === role).length >= min, role);
}
const sets = [];
for (const a of anchors) {
  const { id, word, clause, conflicts } = a;
  line(id, 1, 24);
  line(word, 3, 24);
  surface(word, id);
  assert(Object.hasOwn(minima, a.role) && typeof a.tech === "boolean");
  if (a.track !== undefined) assert.equal(a.track, "coding", id);
  line(a.meaning, 1, 90);
  assert.doesNotMatch(a.meaning, /\bthe (AI|assistant|chatbot|model)\b/i, id);
  if (a.why !== undefined) line(a.why, 1, 110);
  line(clause, 30, 150);
  assert.match(clause, /^[A-Z][^.!?]*\.( [A-Z][^.!?]*\.)?$/);
  assert.doesNotMatch(clause, /[*_`#~<>|\[\]%]|\b(this|these|above|below)\b|\d+\s*x\s+faster/i);
  if (id === "few-shot") assert.doesNotMatch(clause, /hypothetical|invent/i, id);
  assert(Array.isArray(conflicts) && new Set(conflicts).size === conflicts.length);
  for (const other of conflicts) assert(other !== id && ids.get(other)?.conflicts.includes(id), id);
  assert(anchors.filter(b => approach(a) !== approach(b) && !conflicts.includes(b.id)).length >= 5);
  const count = aliases.filter(alias => alias.anchorId === id).length;
  assert(count >= 3 && count <= 8, id);
  const words = new Set(clause.toLowerCase().match(/[a-z0-9]+/g));
  for (const previous of sets) {
    const shared = [...words].filter(w => previous.has(w)).length;
    assert(shared / (words.size + previous.size - shared) < 0.6, id);
  }
  sets.push(words);
}
const cot = ids.get("chain-of-thought");
assert(cot && cot.role === "method", "chain-of-thought anchor");
assert.match(cot.clause, /step by step/i, "chain-of-thought clause");
assert.match(cot.why ?? "", /without internal reasoning|does not reason internally|reasoning models/i, "chain-of-thought caveat");
for (const id of ["delimited", "chained", "aggregation"]) assert.equal(ids.get(id)?.role, "method", id);
for (const alias of aliases) surface(alias.word, alias.anchorId);
for (const [word, id] of [
  ["decomposition", "modular"], ["sub-tasks", "modular"], ["plan-and-solve", "stepwise"],
  ["in-context-learning", "few-shot"], ["multishot", "few-shot"], ["exemplars", "few-shot"],
  ["persona", "role-based"], ["role-prompting", "role-based"],
  ["self-refine", "self-critical"], ["self-critique", "self-critical"],
  ["self-check", "verified"], ["self-verification", "verified"], ["chain-of-verification", "verified"],
  ["self-consistency", "self-consistent"], ["ensembling", "self-consistent"],
  ["grounding", "grounded"], ["say-i-dont-know", "grounded"], ["inline-citations", "cited"],
  ["self-calibration", "calibrated"], ["context", "contextual"],
  ["constraints", "constraint-led"], ["guardrails", "constraint-led"],
  ["success-criteria", "measurable"], ["evals", "measurable"], ["evaluation", "measurable"],
  ["test-cases", "requirements-led"], ["recap", "requirements-led"],
  ["output-format", "schema-first"], ["response-format", "schema-first"],
  ["prompt-template", "template"], ["clarifying-questions", "assumption-free"], ["clarify-first", "assumption-free"],
  ["edge-cases", "exhaustive"],
]) assert.equal(surfaces.get(word)?.id, id, word);

const cap = text => text[0].toUpperCase() + text.slice(1);
const longest = tasks.reduce((a, b) => a.text.length > b.text.length ? a : b);
const pairs = [];
for (const a of anchors.filter(approach)) {
  for (const b of anchors.filter(b => !approach(b) && !a.conflicts.includes(b.id))) {
    line(`${cap(longest.text)}. ${a.clause} ${b.clause}`, 1, 400);
    pairs.push([a, b]);
  }
}
const forms = new Map(anchors.map(a => [a, [...surfaces.keys()].filter(w => surfaces.get(w) === a)]));
function folded({ taskId, surfaces: words, frames: indexes }) {
  const task = tasks.find(t => t.id === taskId);
  assert(task && Array.isArray(words) && words.length === 2);
  const [a, b] = words.map(w => surfaces.get(w));
  assert(a && b && approach(a) && !approach(b) && !a.conflicts.includes(b.id));
  assert(Array.isArray(indexes) && indexes.length === 2 && indexes[0] !== indexes[1]);
  assert(indexes.every(i => Number.isInteger(i) && i >= 0 && i < 4));
  line(cap(task.text) + ". " + words.map((w, i) => frames[indexes[i]].replace("@", w)).join(" "), 1, 400);
}

folded(opening);
assert(opening.surfaces.some(word => word !== surfaces.get(word).word));
for (let i = 0; i < 5000; i++) {
  const frame = pick([0, 1, 2, 3]);
  folded({ taskId: pick(tasks).id, surfaces: pick(pairs).map(a => pick(forms.get(a))),
    frames: [frame, (frame + pick([1, 2, 3])) % 4] });
}
console.log(anchors.length, "anchors,", aliases.length, "aliases,", tasks.length, "tasks,", pairs.length, "compatible pairs");

const clashes = read("clashes");
const recipes = read("recipes");
assert(Array.isArray(clashes) && Array.isArray(recipes));
const edges = anchors.flatMap(a => a.conflicts.filter(id => a.id < id).map(id => [a.id, id]));
assert.equal(clashes.length, edges.length);
for (const [a, b] of edges) {
  const clash = findClash(clashes, a, b);
  assert(clash, a + " / " + b);
  assert.equal(findClash(clashes, b, a), clash);
  line(clash.tension, 1, 110);
  line(clash.reconcile, 1, 150);
  assert.match(clash.reconcile, /^[A-Z][a-zA-Z0-9 ,'()-]+\.$/);
  const words = new Set(clash.reconcile.toLowerCase().match(/[a-z0-9]+/g));
  for (const id of [a, b]) {
    const other = new Set(ids.get(id).clause.toLowerCase().match(/[a-z0-9]+/g));
    const common = [...words].filter(w => other.has(w)).length;
    assert(common / (words.size + other.size - common) < 0.6, id);
  }
}
assert.equal(findClash(clashes, "precise", "precise"), undefined);
assert.equal(findClash(clashes, "swarm", "precise"), undefined);

assert(recipes.length >= 8 && recipes.length <= 12);
for (const key of ["id", "name"]) {
  assert.equal(new Set(recipes.map(r => r[key].toLowerCase())).size, recipes.length);
}
const lessons = ["Specify", "Decompose", "Ground", "Verify", "Compare"];
for (const { id, name, blurb, brief, ingredients, lesson } of recipes) {
  assert(lessons.includes(lesson), id);
  assert.match(id, token);
  line(name, 1, 24);
  assert.doesNotMatch(name, /\b(senior|expert)\b/i);
  line(blurb, 1, 80);
  line(brief, 1, 180);
  assert(brief.endsWith("."));
  assert(Array.isArray(ingredients) && ingredients.length >= 2 && ingredients.length <= 4);
  assert.equal(new Set(ingredients).size, ingredients.length);
  const moves = ingredients.map(key => ids.get(key));
  assert(moves.every(Boolean), id);
  assert(new Set(moves.map(a => a.role)).size >= 2, id);
  assert(!moves.some(a => a.conflicts.some(other => ingredients.includes(other))), id);
  const prompt = [cap(longest.text) + ".", brief, moves.map(a => a.clause).join(" ")].join("\n\n");
  assert(prompt.length <= 700, id);
}
assert.deepEqual(new Set(recipes.map(r => r.lesson)), new Set(lessons));
console.log(clashes.length, "clashes,", recipes.length, "recipes");
const glossary = read("glossary");
assert(Array.isArray(glossary) && glossary.length >= 12);
assert.equal(new Set(glossary.map(g => g.term)).size, glossary.length);
for (const term of ["system prompt", "developer prompt", "zero-shot", "retrieval-augmented generation", "structured outputs", "tool use", "agent", "react", "tree of thoughts", "temperature", "top-p", "reasoning effort", "max output tokens", "rubric"]) {
  const entry = glossary.find(g => g.term === term);
  assert(entry, term);
  line(entry.text, 20, 180);
  assert(["api", "setting", "term"].includes(entry.kind), term);
}
console.log(glossary.length, "glossary terms");

const guesses = read("guesses");
assert(Array.isArray(guesses) && guesses.length >= 18);
assert.equal(new Set(guesses.map(g => g.text)).size, guesses.length);
for (const { text, answer, clue, why, options } of guesses) {
  assert(Array.isArray(options) && options.length === 3 && new Set(options).size === 3);
  assert(options.every(id => ids.has(id)) && options.includes(answer), answer);
  line(text.replaceAll("\n", " "), 20, 175);
  line(why, 15, 120);
  assert(clue && text.split(clue).length === 2, answer);
  assert(!text.toLowerCase().includes(ids.get(answer).word), answer);
}
console.log(guesses.length, "guess the word rounds");
