// Sambal Circuit track: a wet market loop at dawn, built from road segments.
// Each segment knows its curve, height, roadside stalls and item boxes, so the
// race rules and the renderer read the same single source of truth.

export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2150;
export const TOTAL_LAPS = 3;

const STALL_WORDS = ["SAMBAL", "KOPI", "SATE", "BAKSO", "ES TEH", "RENDANG", "MIE", "DURIAN"];
const AWNING_COLORS = ["#e2483d", "#f2a03d", "#2e9e8f", "#e86aa8", "#f6d743", "#5b8def"];

function easeInOut(a, b, t) { return a + (b - a) * (t * t * (3 - 2 * t)); }
function lastY(segments) { return segments.length ? segments[segments.length - 1].y2 : 0; }

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    y1: lastY(segments),
    y2: y,
    z1: n * SEGMENT_LENGTH,
    z2: (n + 1) * SEGMENT_LENGTH,
    sprites: [],
    boxes: [],
    slick: false,
    shortcut: false,
    boostPad: false,
  });
}

function addRoad(segments, enter, hold, leave, curve, height) {
  const startY = lastY(segments);
  const endY = startY + height * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, curve * (n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, curve * (1 - n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

// Deterministic scenery: the same market every lap, so racers learn the line.
function dressTrack(segments) {
  let word = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 4 === 0) {
      seg.sprites.push({ kind: "stall", side: -1, offset: -2.35, word: STALL_WORDS[word % STALL_WORDS.length], color: AWNING_COLORS[word % AWNING_COLORS.length] });
      word++;
    }
    if (i % 4 === 2) {
      seg.sprites.push({ kind: "stall", side: 1, offset: 2.35, word: STALL_WORDS[word % STALL_WORDS.length], color: AWNING_COLORS[(word + 3) % AWNING_COLORS.length] });
      word++;
    }
    if (i % 7 === 3) seg.sprites.push({ kind: "lanterns", side: 0, offset: 0, color: AWNING_COLORS[i % AWNING_COLORS.length] });
    if (i % 9 === 5) seg.sprites.push({ kind: "palm", side: i % 18 === 5 ? -1 : 1, offset: i % 18 === 5 ? -3.1 : 3.1, color: "#2f8f5b" });
    if (i % 11 === 6) seg.sprites.push({ kind: "crate", side: i % 22 === 6 ? 1 : -1, offset: i % 22 === 6 ? 1.55 : -1.55, color: "#b97a3f" });
    // Item boxes in a readable row of three, often enough to plan a comeback.
    if (i > 12 && i % 26 === 0) seg.boxes = [-0.62, 0, 0.62];
    // Chili boost pads on the exits of the two slowest corners.
    if (i % 26 === 13) seg.boostPad = true;
  }
  // The alley shortcut: a cobbled lane hugging the right stalls through the
  // long left-hander. Narrow and bumpy, but it cuts the corner and boosts.
  const start = Math.floor(segments.length * 0.56);
  for (let i = start; i < start + 34 && i < segments.length; i++) {
    segments[i].shortcut = true;
    if (i === start) segments[i].sprites.push({ kind: "sign", side: 1, offset: 1.7, word: "SHORTCUT →", color: "#173f35" });
  }
  segments[12].sprites.push({ kind: "gantry", side: 0, offset: 0, word: "SAMBAL CIRCUIT", color: "#c93a2e" });
  segments[4].sprites.push({ kind: "gantry", side: 0, offset: 0, word: "START · FINISH", color: "#173f35" });
}

export function buildTrack() {
  const segments = [];
  addRoad(segments, 25, 25, 25, 0, 0);        // market straight, start grid
  addRoad(segments, 30, 30, 30, 2.2, 6);      // lantern rise, right
  addRoad(segments, 25, 25, 25, -3.4, -4);    // spice-stall left
  addRoad(segments, 20, 20, 20, 0, 10);       // rooftop climb
  addRoad(segments, 35, 35, 35, 4.6, -8);     // durian hairpin, right
  addRoad(segments, 25, 25, 25, -1.6, 2);     // puddle esses
  addRoad(segments, 40, 40, 40, -4.2, 4);     // alley left-hander (shortcut)
  addRoad(segments, 25, 25, 25, 2.8, -6);     // kopi descent
  addRoad(segments, 30, 30, 30, 0, 0);        // finish straight
  // Flatten back to the start height so the loop joins cleanly.
  const drift = lastY(segments) / segments.length;
  segments.forEach((seg, i) => { seg.y1 -= drift * i; seg.y2 -= drift * (i + 1); });
  dressTrack(segments);
  return {
    segments,
    length: segments.length * SEGMENT_LENGTH,
    segmentAt(z) {
      const wrapped = ((z % this.length) + this.length) % this.length;
      return segments[Math.floor(wrapped / SEGMENT_LENGTH) % segments.length];
    },
  };
}

// A closed outline for the minimap, integrated from the same curves.
export function trackOutline(track) {
  const points = [];
  let x = 0, y = 0, heading = -Math.PI / 2;
  for (const seg of track.segments) {
    heading += seg.curve * 0.00072;
    x += Math.cos(heading) * 10;
    y += Math.sin(heading) * 10;
    points.push({ x, y });
  }
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return points.map((p) => ({
    x: (p.x - minX) / Math.max(1, maxX - minX),
    y: (p.y - minY) / Math.max(1, maxY - minY),
  }));
}
