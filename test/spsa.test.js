import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { learned, numbersOf, versionsOf, withNumbers } from "../tools/spsa.js";
import { read, run, withFile } from "./help.js";

const source = read("rafflesia.js"), first = numbersOf(source);

test("the numbers of the search are found and written so that they are read back", () => {
  assert.equal(withNumbers(source, first), source);
  const other = first.map((v) => +(v * 1.1).toPrecision(3));
  assert.deepEqual(numbersOf(withNumbers(source, other)), other);
  assert.throws(() => numbersOf(source.replace(/low = [\d.]+/, "low = five")), /Found 0 times/);
});

test("the numbers go towards the version that wins, and never below a third of the first ones", () => {
  const signs = first.map((_, i) => (i % 2 ? 1 : -1)), state = { begun: 0, first, now: first };
  const [plus, minus] = versionsOf(state, signs, 100), after = (points) => learned(state, { signs, pair: 0 }, points, 100);
  first.forEach((v, i) => {
    assert.ok((plus[i] - v) * signs[i] > 0 && (minus[i] - v) * signs[i] < 0);
    assert.ok((after(2)[i] - v) * signs[i] > 0 && (after(0)[i] - v) * signs[i] < 0);
  });
  assert.deepEqual(after(1), first);
  const low = { begun: 0, first, now: first.map((v) => v / 3) };
  versionsOf(low, signs, 100).flat().forEach((v, i) => assert.ok(v >= first[i % first.length] / 3));
});

test("a tuning plays its games, goes on from its file, and writes the numbers into the engine", () => {
  withFile("numbers.json", (file) => {
    const engine = `${file}.js`, tune = (games) => run("tools/spsa.js", file, "--games", games, "--ms", "1", "--jobs", "2", "--engine", engine);
    const reached = () => JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(engine, source);
    assert.equal(tune("4").status, 0);
    assert.equal(reached().done, 2);
    assert.equal(tune("8").status, 0);
    assert.deepEqual([reached().done, reached().first], [4, first]);
    assert.equal(readFileSync(engine, "utf8"), withNumbers(source, reached().now));
    for (const broken of ["", "{}", "[1", JSON.stringify({ done: 1, first, now: first.map(() => null) })]) {
      writeFileSync(file, broken);
      assert.match(tune("4").stderr, /Not the numbers of this engine/);
    }
    assert.match(tune("none").stderr, /Not a number above 0/);
  });
});
