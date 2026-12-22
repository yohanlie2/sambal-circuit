// Race rules for Sambal Circuit: karts, drift heat, items and laps.
// Pure state and stepping, no DOM, so tests can drive a whole Grand Prix.

import { buildTrack, SEGMENT_LENGTH, TOTAL_LAPS } from "./track.js";

export const MAX_SPEED = 11800;
export const BOOST_SPEED = 15600;
export const ITEMS = {
  chili: { name: "SAMBAL BOOST", icon: "🌶", blurb: "chili fire, top speed up" },
  coconut: { name: "COCONUT SHIELD", icon: "🥥", blurb: "one hit bounces off" },
  rain: { name: "RAIN SLICK", icon: "💧", blurb: "a puddle dropped behind you" },
  kite: { name: "KITE DRAFT", icon: "🪁", blurb: "catch the kart ahead, surge past" },
};

const RIVALS = [
  { name: "Bima", color: "#e2483d", skill: 0.965 },
  { name: "Sari", color: "#e86aa8", skill: 0.955 },
  { name: "Dimas", color: "#5b8def", skill: 0.945 },
  { name: "Putri", color: "#f2a03d", skill: 0.935 },
  { name: "Raka", color: "#7a5fd0", skill: 0.925 },
  { name: "Nina", color: "#2e9e8f", skill: 0.915 },
  { name: "Eko", color: "#8a9a3b", skill: 0.9 },
];

function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createRace(seed = 7) {
  const track = buildTrack();
  const random = seededRandom(seed);
  const player = {
    name: "YOU", color: "#ffd23f", isPlayer: true,
    progress: 0, x: 0.35, speed: 0, steer: 0,
    item: null, boost: 0, shield: 0, spin: 0, drift: 0, driftCharge: 0,
    offroad: false, finished: false, finishTime: null, bestLap: null,
  };
  const rivals = RIVALS.map((r, i) => ({
    ...r, isPlayer: false,
    progress: (i % 2 === 0 ? 1 : -1) * 0 + (7 - i) * SEGMENT_LENGTH * 0.9,
    x: i % 2 === 0 ? -0.55 : 0.55,
    speed: 0, phase: random() * Math.PI * 2, wobble: 0.5 + random() * 0.7,
    spin: 0, boost: 0, finished: false, finishTime: null,
  }));
  // Grid order: rivals ahead in two columns, player last with a clear view.
  rivals.forEach((r, i) => { r.progress = (Math.floor(i / 2) + 1) * SEGMENT_LENGTH * 2.7; });
  player.progress = 0;
  return {
    track, random, player, rivals,
    karts: [player, ...rivals],
    phase: "title", // title | countdown | racing | finished
    countdown: 3.2, time: 0, lapStart: 0, lap: 1, message: "", messageTime: 0,
    boxesTaken: new Map(), confetti: 0, events: [],
  };
}

export function lapOf(race, kart) {
  return Math.min(TOTAL_LAPS, Math.floor(Math.max(0, kart.progress) / race.track.length) + 1);
}

export function standings(race) {
  return [...race.karts].sort((a, b) => b.progress - a.progress);
}

export function positionOf(race, kart) {
  return standings(race).indexOf(kart) + 1;
}

// Comeback-weighted item roll: leaders get defence, trailers get fire.
export function rollItem(race) {
  const pos = positionOf(race, race.player);
  const roll = race.random();
  if (pos <= 2) return roll < 0.45 ? "coconut" : roll < 0.75 ? "rain" : "chili";
  if (pos >= 6) return roll < 0.45 ? "chili" : roll < 0.8 ? "kite" : "coconut";
  return roll < 0.34 ? "chili" : roll < 0.58 ? "kite" : roll < 0.82 ? "coconut" : "rain";
}

function say(race, text) { race.message = text; race.messageTime = 2.4; }

export function useItem(race) {
  const p = race.player;
  if (!p.item || race.phase !== "racing" || p.spin > 0) return null;
  const item = p.item;
  p.item = null;
  if (item === "chili") { p.boost = Math.max(p.boost, 2.3); say(race, "🌶 SAMBAL BOOST!"); }
  if (item === "coconut") { p.shield = 7; say(race, "🥥 COCONUT SHIELD UP"); }
  if (item === "rain") {
    const seg = race.track.segmentAt(p.progress - SEGMENT_LENGTH * 2);
    seg.slick = true;
    say(race, "💧 RAIN SLICK DROPPED");
  }
  if (item === "kite") {
    const ahead = standings(race).filter((k) => k.progress > p.progress).pop();
    p.boost = Math.max(p.boost, ahead ? 3.1 : 1.6);
    say(race, ahead ? `🪁 KITE DRAFT — CATCH ${ahead.name.toUpperCase()}!` : "🪁 KITE DRAFT!");
  }
  race.events.push({ type: "item", item });
  return item;
}

function spinKart(race, kart, why) {
  if (kart.spin > 0) return;
  if (kart.isPlayer && kart.shield > 0) {
    kart.shield = 0;
    say(race, "🥥 SHIELD ATE THE HIT!");
    race.events.push({ type: "shield" });
    return;
  }
  kart.spin = 1.0; // exactly one spin, then grip returns
  kart.speed *= 0.32;
  if (kart.isPlayer) say(race, why);
  race.events.push({ type: "spin", kart: kart.name });
}

function stepPlayer(race, input, dt) {
  const p = race.player;
  const seg = race.track.segmentAt(p.progress);
  const speedRatio = p.speed / MAX_SPEED;
  const onShortcut = seg.shortcut && p.x > 0.78 && p.x < 1.45;
  p.offroad = Math.abs(p.x) > 1 && !onShortcut;

  const top = p.boost > 0 ? BOOST_SPEED : MAX_SPEED;
  if (p.spin > 0) {
    p.spin -= dt;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 0.9 * dt);
  } else if (input.up) {
    p.speed += (top - p.speed) * Math.min(1, dt * (p.boost > 0 ? 1.5 : 0.55));
  } else if (input.down) {
    p.speed = Math.max(0, p.speed - MAX_SPEED * 1.15 * dt);
  } else {
    p.speed = Math.max(0, p.speed - MAX_SPEED * 0.16 * dt);
  }
  if (p.offroad && p.boost <= 0) p.speed = Math.min(p.speed, MAX_SPEED * 0.42);
  if (onShortcut && p.speed > MAX_SPEED * 0.55) {
    p.boost = Math.max(p.boost, 0.55);
    if (!race.shortcutTold) { say(race, "SHORTCUT! ALLEY BOOST"); race.shortcutTold = true; }
  }
  if (seg.boostPad && Math.abs(p.x) < 0.8 && p.speed > 2000) {
    p.boost = Math.max(p.boost, 1.1);
    race.events.push({ type: "pad" });
  }

  // Steering fights the curve; drifting trades grip for charge, then fire.
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.steer += (steerInput - p.steer) * Math.min(1, dt * 9);
  const drifting = input.drift && steerInput !== 0 && speedRatio > 0.42 && p.spin <= 0;
  if (drifting) {
    p.drift = steerInput;
    p.driftCharge = Math.min(2, p.driftCharge + dt * 1.15);
    p.x += steerInput * dt * 1.45 * speedRatio;
  } else {
    if (p.drift !== 0 && p.driftCharge > 0.55) {
      p.boost = Math.max(p.boost, p.driftCharge > 1.35 ? 1.7 : 0.95);
      say(race, p.driftCharge > 1.35 ? "🔥 ORANGE DRIFT BOOST!" : "💨 DRIFT BOOST!");
      race.events.push({ type: "driftBoost" });
    }
    p.drift = 0;
    p.driftCharge = Math.max(0, p.driftCharge - dt * 2.4);
    p.x += p.steer * dt * 1.85 * (0.35 + speedRatio);
  }
  p.x -= seg.curve * speedRatio * dt * 0.34;
  p.x = Math.max(-2.1, Math.min(2.1, p.x));
  if (Math.abs(p.x) > 1.95 && speedRatio > 0.7) spinKart(race, p, "💥 STALL WALL! ONE SPIN");

  p.progress += p.speed * dt;
  p.boost = Math.max(0, p.boost - dt);
  p.shield = Math.max(0, p.shield - dt);

  // Item boxes: drive through the row, take one, it respawns next lap.
  if (!p.item && seg.boxes.length) {
    const lap = lapOf(race, p);
    for (const boxX of seg.boxes) {
      const key = `${lap}:${seg.index}:${boxX}`;
      if (Math.abs(p.x - boxX) < 0.34 && !race.boxesTaken.has(key)) {
        race.boxesTaken.set(key, race.time);
        p.item = rollItem(race);
        say(race, `${ITEMS[p.item].icon} ${ITEMS[p.item].name} — SPACE!`);
        race.events.push({ type: "pickup", item: p.item });
        break;
      }
    }
  }
  if (seg.slick && Math.abs(p.x) < 0.9 && speedRatio > 0.35) {
    seg.slick = false;
    spinKart(race, p, "💧 RAIN SLICK! ONE SPIN");
  }
}

function stepRival(race, rival, dt) {
  const seg = race.track.segmentAt(rival.progress);
  const rubberBand = Math.max(-0.035, Math.min(0.045, (race.player.progress - rival.progress) / race.track.length * 0.12));
  let target = MAX_SPEED * (rival.skill + rubberBand);
  if (Math.abs(seg.curve) > 3.6) target *= 0.82;
  if (rival.boost > 0) target = BOOST_SPEED * 0.92;
  if (rival.spin > 0) { rival.spin -= dt; target = MAX_SPEED * 0.25; }
  rival.speed += (target - rival.speed) * Math.min(1, dt * 0.7);
  rival.progress += rival.speed * dt;
  rival.boost = Math.max(0, rival.boost - dt);
  // Racing line: lean into the curve, wander a little, dodge the player.
  const line = Math.max(-0.72, Math.min(0.72, -seg.curve * 0.14)) + Math.sin(race.time * rival.wobble + rival.phase) * 0.22;
  rival.x += (line - rival.x) * Math.min(1, dt * 1.4);
  if (seg.slick && Math.abs(rival.x) < 0.9 && rival.speed > MAX_SPEED * 0.4 && race.random() < dt * 2.2) {
    seg.slick = false;
    spinKart(race, rival, "");
    say(race, `💧 ${rival.name.toUpperCase()} SLIPPED ON YOUR SLICK!`);
  }
  if (seg.boxes.length && race.random() < dt * 0.05) rival.boost = Math.max(rival.boost, 1.2);
}

function checkCollisions(race) {
  const p = race.player;
  for (const rival of race.rivals) {
    const gap = rival.progress - p.progress;
    if (Math.abs(gap) < SEGMENT_LENGTH * 0.85 && Math.abs(rival.x - p.x) < 0.42) {
      if (p.boost > 0 && gap > 0) {
        spinKart(race, rival, "");
        say(race, `🌶 ${rival.name.toUpperCase()} SPUN IN YOUR FIRE!`);
        p.speed *= 0.94;
      } else if (gap > 0 && p.speed > rival.speed + 900) {
        spinKart(race, p, `💥 CLIPPED ${rival.name.toUpperCase()}! ONE SPIN`);
      } else {
        p.x += p.x < rival.x ? -0.012 : 0.012;
      }
    }
  }
}

export function stepRace(race, input, dt) {
  race.events = [];
  race.messageTime = Math.max(0, race.messageTime - dt);
  if (race.phase === "countdown") {
    race.countdown -= dt;
    if (race.countdown <= 0) { race.phase = "racing"; say(race, "GO! GO! GO!"); race.events.push({ type: "go" }); }
    return race;
  }
  if (race.phase !== "racing") return race;
  race.time += dt;
  const beforeLap = lapOf(race, race.player);
  stepPlayer(race, input, dt);
  for (const rival of race.rivals) stepRival(race, rival, dt);
  checkCollisions(race);
  const afterLap = lapOf(race, race.player);
  if (afterLap > beforeLap && race.player.progress < race.track.length * TOTAL_LAPS) {
    const lapTime = race.time - race.lapStart;
    race.player.bestLap = race.player.bestLap === null ? lapTime : Math.min(race.player.bestLap, lapTime);
    race.lapStart = race.time;
    race.lap = afterLap;
    say(race, afterLap === TOTAL_LAPS ? "🏁 FINAL LAP!" : `LAP ${afterLap} / ${TOTAL_LAPS}`);
    race.events.push({ type: "lap", lap: afterLap });
  }
  for (const kart of race.karts) {
    if (!kart.finished && kart.progress >= race.track.length * TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = race.time;
      if (kart.isPlayer) {
        race.phase = "finished";
        race.confetti = 1;
        say(race, positionOf(race, kart) === 1 ? "🏆 YOU WIN THE MARKET GP!" : "🏁 FINISH!");
        race.events.push({ type: "finish", position: positionOf(race, kart) });
      }
    }
  }
  return race;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return "--:--.-";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}
