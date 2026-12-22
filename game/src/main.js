// Sambal Circuit entry point: input, game loop, staged screenshot states.
// Keyboard and mouse/touch both drive; ?shot= stages a real race moment so
// screenshots are honest renders of this same code.

import { createRace, stepRace, useItem, MAX_SPEED } from "./race.js";
import { renderRace } from "./render.js";
import { createAudio } from "./audio.js";
import { SEGMENT_LENGTH, TOTAL_LAPS } from "./track.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = createAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 7);
let race = createRace(seed);
const input = { up: false, down: false, left: false, right: false, drift: false };
let lastCount = 4;

function startRace() {
  race = createRace(seed);
  race.phase = "countdown";
  race.countdown = 3.2;
  lastCount = 4;
  audio.unlock();
}

function stageShot(name) {
  race = createRace(seed);
  const p = race.player;
  const track = race.track;
  if (name === "grid") {
    race.phase = "countdown";
    race.countdown = 3;
    p.progress = 0;
    p.x = 0.35;
  } else if (name === "drift") {
    race.phase = "racing";
    const shortcutSeg = Math.floor(track.segments.length * 0.56) + 9;
    p.progress = track.length * 2 + shortcutSeg * SEGMENT_LENGTH;
    p.x = 1.08;
    p.speed = MAX_SPEED * 1.08;
    p.drift = 1;
    p.driftCharge = 1.72;
    p.steer = 0.8;
    p.item = "coconut";
    p.shield = 5;
    race.time = 138.4;
    race.lap = 3;
    race.message = "SHORTCUT! ALLEY BOOST";
    race.messageTime = 3;
    race.rivals[0].progress = p.progress + 1500;
    race.rivals[0].x = -0.3;
    race.rivals[1].progress = p.progress + 2600;
    race.rivals[1].x = 0.42;
    race.rivals.slice(2).forEach((r, i) => { r.progress = p.progress - 1800 - i * 900; });
  } else if (name === "finish") {
    race.phase = "finished";
    p.progress = track.length * TOTAL_LAPS + 300;
    p.x = 0.1;
    p.speed = MAX_SPEED * 0.9;
    p.boost = 1.4;
    p.finished = true;
    p.finishTime = 176.2;
    p.bestLap = 56.8;
    race.time = 176.2;
    race.confetti = 1;
    race.rivals.forEach((r, i) => {
      r.progress = p.progress - 900 - i * 750;
      r.x = i % 2 ? 0.55 : -0.55;
      r.finishTime = i < 2 ? 177.1 + i * 1.3 : null;
      r.finished = i < 2;
    });
  } else {
    // Cover: lap 2, third place, boosting toward gold item boxes and rivals.
    race.phase = "racing";
    p.progress = track.length + 17 * SEGMENT_LENGTH;
    p.x = -0.18;
    p.speed = MAX_SPEED * 1.16;
    p.boost = 1.8;
    p.steer = 0.35;
    p.item = "chili";
    race.time = 74.6;
    race.lap = 2;
    race.message = "🌶 SAMBAL BOOST!";
    race.messageTime = 3;
    race.rivals[0].progress = p.progress + 1250;
    race.rivals[0].x = 0.38;
    race.rivals[1].progress = p.progress + 2350;
    race.rivals[1].x = -0.48;
    race.rivals[2].progress = p.progress + 760;
    race.rivals[2].x = -0.82;
    race.rivals.slice(3).forEach((r, i) => { r.progress = p.progress - 1400 - i * 850; });
  }
  renderRace(ctx, race, 12.5);
}

const shot = params.get("shot");
if (shot) document.body.classList.add("shot");
if (shot) {
  stageShot(shot);
} else {
  renderRace(ctx, race, 0);
}

const KEYMAP = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ShiftLeft: "drift", ShiftRight: "drift",
};

addEventListener("keydown", (event) => {
  audio.unlock();
  if (KEYMAP[event.code]) { input[KEYMAP[event.code]] = true; event.preventDefault(); }
  if (event.code === "Space" || event.code === "KeyE") {
    event.preventDefault();
    if (race.phase === "title") startRace();
    else if (useItem(race)) audio.item();
  }
  if (event.code === "Enter" && race.phase === "title") startRace();
  if (event.code === "KeyR") startRace();
  if (event.code === "KeyP" && race.phase === "racing") race.paused = !race.paused;
  if (event.code === "KeyM") audio.toggleMute();
});
addEventListener("keyup", (event) => {
  if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
});

canvas.addEventListener("pointerdown", (event) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (race.phase === "title") { startRace(); return; }
  if (race.phase === "finished") { startRace(); return; }
  input.up = true;
  input.left = x < 0.38;
  input.right = x > 0.62;
  input.drift = y > 0.78 && (input.left || input.right);
});
addEventListener("pointerup", () => {
  input.up = false; input.left = false; input.right = false; input.drift = false;
});

function bindHold(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); audio.unlock(); input[key] = true; input.up = true; });
  el.addEventListener("pointerup", () => { input[key] = false; });
  el.addEventListener("pointerleave", () => { input[key] = false; });
}
bindHold("btn-left", "left");
bindHold("btn-right", "right");
document.getElementById("btn-item")?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (race.phase === "title") startRace();
  else if (useItem(race)) audio.item();
});

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  if (!shot && !race.paused) {
    if (race.phase === "countdown") {
      const count = Math.ceil(race.countdown);
      if (count !== lastCount && count > 0) { lastCount = count; audio.count(); }
    }
    stepRace(race, input, dt);
    for (const event of race.events) {
      if (event.type === "pickup") audio.pickup();
      if (event.type === "driftBoost" || event.type === "pad") audio.boost();
      if (event.type === "spin") audio.spin();
      if (event.type === "lap") audio.lap();
      if (event.type === "go") audio.go();
      if (event.type === "finish") audio.finish(event.position === 1);
    }
    audio.engine(race.player.speed / MAX_SPEED, race.player.boost > 0);
    renderRace(ctx, race, now / 1000);
  }
  requestAnimationFrame(frame);
}
if (!shot) requestAnimationFrame(frame);
