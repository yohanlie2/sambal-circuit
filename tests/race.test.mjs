// Unit tests for Sambal Circuit race rules. Run: node --test tests/race.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRace, stepRace, useItem, positionOf, lapOf, rollItem } from "../game/src/race.js";
import { buildTrack, TOTAL_LAPS } from "../game/src/track.js";

test("track is a closed loop with item boxes and a shortcut", () => {
  const track = buildTrack();
  assert.ok(track.segments.length > 400);
  assert.ok(track.segments.some((s) => s.boxes.length === 3));
  assert.ok(track.segments.some((s) => s.shortcut));
  assert.ok(track.segments.some((s) => s.boostPad));
  assert.equal(track.segmentAt(track.length + 10).index, track.segmentAt(10).index);
});

test("grid puts eight karts on track, player last", () => {
  const race = createRace(7);
  assert.equal(race.karts.length, 8);
  assert.equal(positionOf(race, race.player), 8);
  assert.equal(lapOf(race, race.player), 1);
});

test("countdown releases into racing and driving gains speed", () => {
  const race = createRace(7);
  race.phase = "countdown";
  race.countdown = 0.01;
  stepRace(race, {}, 0.05);
  assert.equal(race.phase, "racing");
  for (let i = 0; i < 240; i++) stepRace(race, { up: true }, 1 / 60);
  assert.ok(race.player.speed > 6000);
  assert.ok(race.player.progress > 0);
});

test("items: chili boosts, coconut shields, rain drops a slick", () => {
  const race = createRace(3);
  race.phase = "racing";
  race.player.item = "chili";
  assert.equal(useItem(race), "chili");
  assert.ok(race.player.boost > 0);
  race.player.item = "coconut";
  useItem(race);
  assert.ok(race.player.shield > 0);
  race.player.item = "rain";
  useItem(race);
  assert.ok(race.track.segments.some((s) => s.slick));
});

test("item roll always returns a known item", () => {
  const race = createRace(11);
  for (let i = 0; i < 60; i++) {
    assert.ok(["chili", "coconut", "rain", "kite"].includes(rollItem(race)));
  }
});

test("drift charge releases into a boost", () => {
  const race = createRace(5);
  race.phase = "racing";
  race.player.speed = 10000;
  race.player.progress = race.track.length * 0.3;
  race.rivals.forEach((r) => { r.progress = 0; });
  for (let i = 0; i < 70; i++) stepRace(race, { up: true, right: true, drift: true }, 1 / 60);
  assert.ok(race.player.driftCharge > 0.55);
  stepRace(race, { up: true }, 1 / 60);
  assert.ok(race.player.boost > 0);
});

test("crossing the line after three laps finishes the race", () => {
  const race = createRace(9);
  race.phase = "racing";
  race.player.progress = race.track.length * TOTAL_LAPS - 50;
  race.player.speed = 11000;
  stepRace(race, { up: true }, 0.05);
  assert.equal(race.phase, "finished");
  assert.ok(race.player.finished);
});

test("a full simulated race keeps every kart moving", () => {
  const race = createRace(13);
  race.phase = "racing";
  for (let i = 0; i < 60 * 45; i++) {
    stepRace(race, { up: true, left: i % 240 < 60, right: i % 240 >= 180 }, 1 / 60);
    if (race.phase === "finished") break;
  }
  for (const rival of race.rivals) assert.ok(rival.progress > race.track.length * 0.4);
});
