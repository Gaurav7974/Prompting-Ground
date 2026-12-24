import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "prompting-ground-"));
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "--target", "es2022", "--strict",
  "--module", "commonjs", "--resolveJsonModule", "--esModuleInterop", "--skipLibCheck",
  "--outDir", dir, "lib/variations.ts", "lib/prefs.ts", "lib/deal.ts", "lib/lexicon.ts", "lib/sound.ts"], { stdio: "inherit" });

const load = createRequire(join(dir, "run.cjs"));
const { deal, strips } = load("./lib/deal");
const { clauses, dealTask, folded, unfolded, copyText } = load("./lib/compose");
const { opening, surfaceToAnchor, pools } = load("./lib/words");
const { parse, merge, record, recordApplied, recordRecalled } = load("./lib/lexicon");
let current = opening;
let count = 0;
let aliases = 0;
let max = 0;
const roles = {};
for (let i = 0; i < 100000; i++) {
  const held = Array.from({ length: 3 }, () => Math.random() < 0.5);
  const { deal: next, note } = deal(Math.random, held, current);
  assert.equal(note, held.every(Boolean) ? "all reels held" : undefined);
  assert.equal(next.taskId === current.taskId, held[0]);
  assert.notEqual(next.frames[0], next.frames[1]);
  for (const [index, reel] of next.reels.entries()) {
    const anchor = surfaceToAnchor.get(reel.surface);
    assert.equal(anchor.id, reel.anchorId);
    assert(pools[index].includes(anchor.role));
    assert(!anchor.conflicts.includes(next.reels[1 - index].anchorId));
    assert.equal(reel.surface === current.reels[index].surface, held[index + 1]);
    assert.equal(reel.anchorId === current.reels[index].anchorId, held[index + 1]);
    if (!held[index + 1]) {
      roles[anchor.role] = (roles[anchor.role] || 0) + 1;
      count++;
      if (anchor.word !== reel.surface) aliases++;
    }
  }
  if (i < 1000) {
    for (const [index, strip] of strips(Math.random, next, held).entries()) {
      assert.equal(strip.length, held[index] ? 1 : 6);
      assert.equal(strip.length, new Set(strip).size);
      if (index) assert.equal(strip.at(-1), next.reels[index - 1].surface);
    }
  }
  assert(copyText(next).startsWith("# Goal\n" + dealTask(next) + "\n\n# Instructions\n" + clauses(next)[0]), copyText(next));
  assert(copyText(next).endsWith(clauses(next).join(" ")), copyText(next));
  for (const text of [folded(next), unfolded(next)]) {
    max = Math.max(max, text.length);
    assert(text.length <= 400 && !/  |\.\.| [.,]/.test(text));
  }
  current = next;
}
assert(Math.abs(aliases / count - 0.65) < 0.02);
console.log({ deals: 100000, aliasRatio: aliases / count, max, roles });

for (const raw of ["{", "x".repeat(205000), '{"v":2,"moves":{"__proto__":{},"constructor":{}}}']) {
  assert.equal(parse(raw).size, 0);
}
const payload = { n: 1e6, first: 1, last: 2, seen: ["rigorous", "swarm", "unknown", "rigorous"] };
const data = moves => JSON.stringify({ v: 2, moves });
const book = parse(data({ precise: payload, unknown: payload, swarm: { ...payload, last: null } }));
assert.equal(book.size, 1);
assert.deepEqual(book.get("precise"), { n: 9999, first: 1, last: 2, seen: ["rigorous"], applied: 0, appliedAt: 0, recalledAt: 0 });
const other = parse(data({ precise: { ...payload, n: -3, seen: ["exact"] } }));
assert.equal(other.get("precise").n, 1);
assert.deepEqual(merge(book, other).get("precise").seen, ["exact", "rigorous"]);
Object.defineProperty(globalThis, "localStorage", { get() { throw new Error(); }, configurable: true });
assert.equal(record(new Map(), opening, 10).book.size, 2);
Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null, setItem() { throw new Error(); } } });
const overlap = { ...opening, reels: [
  { anchorId: "swarm", surface: "roundtable" },
  { anchorId: "precise", surface: "rigorous" },
] };
const updated = record(book, overlap, 10);
assert.equal(updated.book.size, 2);
assert.deepEqual(updated.fresh, ["swarm"]);
assert.equal(updated.book.get("precise").n, 9999);
assert.deepEqual(new Set(record(book, opening, 10).book.keys()),
  new Set([...book.keys(), ...opening.reels.map(face => face.anchorId)]));
const applied = recordApplied(book, ["precise"], 30);
assert.equal(applied.get("precise")?.applied, 1);
assert.equal(applied.get("precise")?.appliedAt, 30);
assert.equal(applied.get("precise")?.n, 9999);
const recalled = recordRecalled(applied, "precise", 40);
assert.equal(recalled.get("precise")?.recalledAt, 40);
assert.equal(recalled.get("precise")?.applied, 1);
const stamped = parse(data({ precise: { ...payload, applied: 2, appliedAt: 9, recalledAt: 10 } }));
assert.equal(stamped.get("precise")?.applied, 2);
assert.equal(merge(stamped, book).get("precise")?.applied, 2);
// A full collection must survive a reload, even beyond the old 200 KiB cutoff.
const large = {};
for (let i = 0; i < 1500; i++) {
  const word = "sample" + [676, 26, 1].map(n => String.fromCharCode(97 + Math.floor(i / n) % 26)).join("");
  large["guide:" + word] = { ...payload, seen: [word], first: 1700000000000, last: 1700000000000 + i,
    applied: 2, appliedAt: 1700000000000, recalledAt: 1700000000000 };
}
assert(data(large).length > 204800);
const collection = parse(data(large));
assert.equal(collection.size, 1500);
assert.deepEqual(parse(data(Object.fromEntries(collection))), collection);
console.log("storage checks passed including 1500 collected words");

const { candidates, pile, swap } = load("./lib/variations");
const { recipeText } = load("./lib/compose");
const { readCompress, saveCompress, parseCompress } = load("./lib/prefs");
const { tasks, anchorById } = load("./lib/words");
const recipes = createRequire(import.meta.url)("../data/recipes.json");
for (const recipe of recipes) {
  for (const task of tasks) {
    const text = recipeText(task.id, recipe.ingredients, recipe.brief);
    assert(text.startsWith("# Goal\n") && text.includes("\n\n# Instructions\n"), text);
    assert.equal(text.split("\n\n")[1], recipe.brief);
    assert(text.length <= 700 && !/  |\.\.| [.,]/.test(text));
    assert(text.endsWith(recipe.ingredients.map(id => anchorById.get(id).clause).join(" ")));
  }
}
for (const raw of ["{", "null", "false", '{"__proto__":{"compress":false}}', '{"compress":"false"}',
  '{"compress":false,"extra":"' + "x".repeat(2048) + '"}']) assert.equal(parseCompress(raw), true);
assert.equal(parseCompress('{"compress":false}'), false);
assert.equal(readCompress(), true);
saveCompress(false);

const pick = list => list[Math.floor(Math.random() * list.length)];
const history = [];
let undoCount = 0;
let restored = 0;
for (let i = 0; i < 100000; i++) {
  const held = Array.from({ length: 3 }, () => Math.random() < 0.5);
  const prior = deal(Math.random, held, current).deal;
  const before = JSON.stringify(prior);
  const index = Math.random() < 0.5 ? 0 : 1;
  const options = candidates(prior, index);
  assert(options.length && options.length <= 6);
  const option = pick(options);
  assert.equal(option.role, anchorById.get(prior.reels[index].anchorId).role);
  const next = swap(prior, index, option.id, String(i));
  assert.equal(next.taskId, prior.taskId);
  assert.deepEqual(next.frames, prior.frames);
  assert.deepEqual(next.reels[1 - index], prior.reels[1 - index]);
  assert.equal(next.reels[index].surface, option.word);
  assert(!option.conflicts.includes(next.reels[1 - index].anchorId));
  assert(!prior.reels.some(r => r.anchorId === option.id));
  const words = pile(next, index);
  assert.equal(words[0], option.word);
  assert.equal(new Set(words).size, words.length);
  assert(words.every(w => surfaceToAnchor.get(w).id === option.id));
  history.unshift({ snapshot: JSON.stringify(next), short: folded(next), long: unfolded(next), words, index });
  history.length = Math.min(12, history.length);
  current = next;
  if (Math.random() < 0.4) {
    current = prior;
    assert.equal(JSON.stringify(current), before);
    assert.equal(unfolded(current), unfolded(JSON.parse(before)));
    undoCount++;
  }
  if (Math.random() < 0.25) {
    const saved = pick(history);
    current = JSON.parse(saved.snapshot);
    assert.equal(folded(current), saved.short);
    assert.equal(unfolded(current), saved.long);
    assert.deepEqual(pile(current, saved.index), saved.words);
    restored++;
  }
}
console.log({ swaps: 100000, undoCount, restored, compositions: recipes.length * tasks.length });

const live = {
  task: "Plan a library event.",
  ids: opening.reels.map(r => r.anchorId),
  steps: ["Simulate a panel on library events.", "Label estimates for the library budget."],
  ticket: "fixture",
};
const generated = { ...opening, live };
const remix = deal(Math.random, [true, false, false], generated).deal;
assert.equal(dealTask(remix), live.task);
assert.equal(remix.live.ticket, live.ticket);
assert(clauses(remix).every((step, i) => step !== live.steps[i]));
assert(copyText(generated).startsWith("# Goal\n" + live.task + "\n\n# Instructions\n" + live.steps[0]), copyText(generated));
assert(copyText(generated).endsWith(live.steps.join(" ")), copyText(generated));
assert(folded(generated).startsWith(live.task));
const heldTask = deal(Math.random, [true, true, false], generated).deal;
assert.equal(heldTask.live, live);
assert(copyText(heldTask).includes("# Instructions\n" + live.steps[0]));
assert.equal(deal(Math.random, [false, true, true], generated).deal.live, undefined);
console.log("generated task and hold checks passed");
