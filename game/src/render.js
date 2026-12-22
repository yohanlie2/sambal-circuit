// Sambal Circuit renderer: pseudo-3D chase camera over a wet market loop.
// Draws the road, stalls, lanterns, rival karts, items and the full race HUD
// on one canvas, readable at a glance and at contact-sheet size.

import { SEGMENT_LENGTH, ROAD_WIDTH, TOTAL_LAPS, trackOutline } from "./track.js";
import { ITEMS, MAX_SPEED, formatTime, lapOf, positionOf, standings } from "./race.js";

const W = 1280, H = 720;
const CAMERA_HEIGHT = 1180;
const CAMERA_DEPTH = 0.46;
const DRAW_SEGMENTS = 92;
let outlineCache = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = "rgba(10,38,40,0.78)") {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,224,150,0.85)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color = "#fff7df", align = "left", weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText(value, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawSky(ctx, race, skyShift) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, "#7fd4c9");
  grad.addColorStop(0.45, "#f9d976");
  grad.addColorStop(1, "#ffb26b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Rising sun with a soft halo, low over the market roofs.
  const sunX = W * 0.72 - skyShift * 0.4, sunY = 168;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  halo.addColorStop(0, "rgba(255,246,190,0.95)");
  halo.addColorStop(1, "rgba(255,246,190,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = "#fff3b0";
  ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, Math.PI * 2); ctx.fill();
  // Clouds and birds.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 - skyShift * (0.25 + i * 0.05)) % (W + 260) + W + 260) % (W + 260) - 130;
    const cy = 52 + (i % 3) * 44;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 46, cy + 6, 52, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(23,63,53,0.7)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const bx = 150 + i * 90 - skyShift * 0.2, by = 92 + (i % 2) * 26;
    ctx.beginPath();
    ctx.arc(bx - 11, by, 11, Math.PI * 1.15, Math.PI * 1.85);
    ctx.arc(bx + 11, by, 11, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  // Tiled market roofs and a minaret-like tower on the horizon.
  ctx.fillStyle = "#1d5c55";
  for (let i = 0; i < 16; i++) {
    const rx = ((i * 137 - skyShift) % (W + 180) + W + 180) % (W + 180) - 90;
    const rh = 58 + ((i * 37) % 54);
    ctx.beginPath();
    ctx.moveTo(rx - 78, 356); ctx.lineTo(rx, 356 - rh); ctx.lineTo(rx + 78, 356);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(rx - 58, 356, 116, 30);
  }
  ctx.fillStyle = "#174f4b";
  const towerX = ((980 - skyShift * 0.7) % (W + 200) + W + 200) % (W + 200) - 100;
  ctx.fillRect(towerX - 17, 196, 34, 190);
  ctx.beginPath();
  ctx.moveTo(towerX - 30, 200); ctx.lineTo(towerX, 138); ctx.lineTo(towerX + 30, 200);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath(); ctx.arc(towerX, 128, 9, 0, Math.PI * 2); ctx.fill();
  void race;
}

function project(cameraX, cameraY, cameraZ, worldX, worldY, worldZ) {
  const dz = Math.max(1, worldZ - cameraZ);
  const scale = CAMERA_DEPTH / dz;
  return {
    scale,
    x: W / 2 + scale * (worldX - cameraX) * (W / 2),
    y: H / 2 - scale * (worldY - cameraY) * (H / 2),
    w: scale * ROAD_WIDTH * (W / 2),
  };
}

function drawRoad(ctx, race) {
  const track = race.track;
  const player = race.player;
  const base = track.segmentAt(player.progress);
  const basePercent = (player.progress % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = base.y1 + (base.y2 - base.y1) * basePercent;
  const cameraZ = player.progress - 420;
  const cameraX = player.x * ROAD_WIDTH;
  const cameraY = playerY + CAMERA_HEIGHT;
  let x = 0, dx = -(base.curve * basePercent);
  let maxY = H;
  const projected = [];
  const lapBase = Math.floor(Math.max(0, player.progress) / track.length) * track.length;
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = track.segments[(base.index + n) % track.segments.length];
    const looped = seg.index < base.index;
    const zOffset = lapBase + (looped ? track.length : 0);
    const p1 = project(cameraX, cameraY, cameraZ, x, seg.y1, seg.z1 + zOffset);
    const p2 = project(cameraX, cameraY, cameraZ, x + dx, seg.y2, seg.z2 + zOffset);
    x += dx;
    dx += seg.curve;
    p1.clip = maxY;
    if (p1.y <= p2.y || p2.y >= maxY) { projected.push({ seg, p1, p2, hidden: true }); continue; }
    projected.push({ seg, p1, p2, hidden: false });
    const band = Math.floor(seg.index / 3) % 2 === 0;
    // Wet plaza either side of the road, alternating market tiles.
    ctx.fillStyle = band ? "#3d9b8a" : "#35907f";
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    ctx.fillStyle = band ? "rgba(255,243,196,0.20)" : "rgba(10,60,55,0.16)";
    ctx.fillRect(0, p2.y, W, Math.max(1, (p1.y - p2.y) * 0.34));
    // Kerbs, then the wet asphalt with a dawn sheen down its middle.
    const r1 = p1.w * 0.14, r2 = p2.w * 0.14;
    polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, band ? "#e2483d" : "#fff4e0");
    polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, band ? "#fff4e0" : "#e2483d");
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, band ? "#3c4a5a" : "#425262");
    polygon(ctx, p1.x - p1.w * 0.34, p1.y, p1.x + p1.w * 0.34, p1.y, p2.x + p2.w * 0.34, p2.y, p2.x - p2.w * 0.34, p2.y, "rgba(255,190,110,0.13)");
    if (seg.shortcut) {
      // Cobble alley lane on the right, gold-edged so the line reads.
      polygon(ctx, p1.x + p1.w * 0.76, p1.y, p1.x + p1.w * 1.42, p1.y, p2.x + p2.w * 1.42, p2.y, p2.x + p2.w * 0.76, p2.y, band ? "#c98f4e" : "#bd8347");
      polygon(ctx, p1.x + p1.w * 0.76, p1.y, p1.x + p1.w * 0.84, p1.y, p2.x + p2.w * 0.84, p2.y, p2.x + p2.w * 0.76, p2.y, "#ffd23f");
    }
    if (seg.index < 2) {
      // Chequered start/finish paint.
      for (let c = 0; c < 8; c++) {
        const fx1 = p1.x - p1.w + (2 * p1.w * c) / 8, fx2 = p1.x - p1.w + (2 * p1.w * (c + 1)) / 8;
        const gx1 = p2.x - p2.w + (2 * p2.w * c) / 8, gx2 = p2.x - p2.w + (2 * p2.w * (c + 1)) / 8;
        polygon(ctx, fx1, p1.y, fx2, p1.y, gx2, p2.y, gx1, p2.y, (c + seg.index) % 2 ? "#17252b" : "#ffffff");
      }
    }
    if (band) {
      for (const lane of [-0.36, 0.36]) {
        const lw1 = p1.w * 0.035, lw2 = p2.w * 0.035;
        polygon(ctx, p1.x + p1.w * lane - lw1, p1.y, p1.x + p1.w * lane + lw1, p1.y,
          p2.x + p2.w * lane + lw2, p2.y, p2.x + p2.w * lane - lw2, p2.y, "rgba(255,247,223,0.85)");
      }
    }
    if (seg.boostPad) {
      for (let c = 0; c < 3; c++) {
        const cx1 = p1.x + (c - 1) * p1.w * 0.52, cx2 = p2.x + (c - 1) * p2.w * 0.52;
        polygon(ctx, cx1 - p1.w * 0.2, p1.y, cx1, p1.y - (p1.y - p2.y) * 0.8, cx1 + p1.w * 0.2, p1.y,
          cx2, p2.y, "#ff7a1a");
        polygon(ctx, cx1 - p1.w * 0.11, p1.y, cx1, p1.y - (p1.y - p2.y) * 0.55, cx1 + p1.w * 0.11, p1.y,
          cx2, p2.y + (p1.y - p2.y) * 0.2, "#ffd23f");
      }
    }
    if (seg.slick) {
      ctx.fillStyle = "rgba(120,205,255,0.75)";
      ctx.beginPath();
      ctx.ellipse(p1.x, p1.y, p1.w * 0.62, Math.max(2, (p1.y - p2.y) * 0.8), 0, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, "💧", p1.x, p1.y - 6, Math.min(34, p1.w * 0.16), "#fff", "center");
    }
    maxY = p2.y;
  }
  return { projected, base, cameraX, cameraY, cameraZ };
}

function drawStall(ctx, x, y, w, sprite) {
  const h = w * 0.92;
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.58, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a2b";
  ctx.fillRect(x - w * 0.46, y - h * 0.52, w * 0.07, h * 0.52);
  ctx.fillRect(x + w * 0.39, y - h * 0.52, w * 0.07, h * 0.52);
  ctx.fillStyle = "#a5673a";
  ctx.fillRect(x - w * 0.5, y - h * 0.42, w, h * 0.34);
  // Goods: bright fruit piles on the counter.
  const goods = ["#ff8c42", "#ffd23f", "#e2483d", "#7ac74f", "#e86aa8"];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = goods[i];
    ctx.beginPath(); ctx.arc(x - w * 0.36 + i * w * 0.18, y - h * 0.47, w * 0.085, 0, Math.PI * 2); ctx.fill();
  }
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? "#fff4e0" : sprite.color;
    const ax = x - w * 0.58 + (w * 1.16 * i) / 6;
    polygon(ctx, ax, y - h * 0.62, ax + (w * 1.16) / 6, y - h * 0.62,
      ax + (w * 1.16) / 6 - w * 0.1, y - h, ax - w * 0.1, y - h, ctx.fillStyle);
  }
  if (w > 46) {
    roundRect(ctx, x - w * 0.42, y - h * 0.78, w * 0.84, h * 0.17, 5);
    ctx.fillStyle = "#173f35"; ctx.fill();
    text(ctx, sprite.word, x, y - h * 0.695, Math.min(30, w * 0.17), "#ffe9bb", "center");
  }
}

function drawSprite(ctx, sprite, p) {
  const x = p.x + sprite.offset * p.w;
  const y = p.y;
  const w = p.w * 0.62;
  if (w < 4 || y < 0) return;
  if (sprite.kind === "stall") drawStall(ctx, x, y, w, sprite);
  else if (sprite.kind === "palm") {
    ctx.strokeStyle = "#7a4a2b"; ctx.lineWidth = Math.max(2, w * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w * 0.12, y - w * 0.7, x + w * 0.3, y - w * 1.15); ctx.stroke();
    ctx.strokeStyle = "#2f8f5b"; ctx.lineWidth = Math.max(2, w * 0.06);
    for (let i = 0; i < 6; i++) {
      const a = -0.3 - i * 0.42;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y - w * 1.15);
      ctx.quadraticCurveTo(x + w * 0.3 + Math.cos(a) * w * 0.5, y - w * 1.15 + Math.sin(a) * w * 0.34 - w * 0.16,
        x + w * 0.3 + Math.cos(a) * w * 0.78, y - w * 1.15 + Math.sin(a) * w * 0.4 + w * 0.14);
      ctx.stroke();
    }
  } else if (sprite.kind === "crate") {
    ctx.fillStyle = sprite.color;
    ctx.fillRect(x - w * 0.24, y - w * 0.4, w * 0.48, w * 0.4);
    ctx.fillRect(x - w * 0.17, y - w * 0.72, w * 0.36, w * 0.32);
    ctx.strokeStyle = "rgba(80,45,20,0.8)"; ctx.lineWidth = Math.max(1.5, w * 0.03);
    ctx.strokeRect(x - w * 0.24, y - w * 0.4, w * 0.48, w * 0.4);
    ctx.fillStyle = "#ff8c42";
    ctx.beginPath(); ctx.arc(x, y - w * 0.78, w * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (sprite.kind === "lanterns") {
    const topY = y - w * 2.05;
    ctx.strokeStyle = "rgba(23,63,53,0.85)"; ctx.lineWidth = Math.max(1.5, w * 0.025);
    ctx.beginPath();
    ctx.moveTo(x - w * 1.65, topY);
    ctx.quadraticCurveTo(x, topY + w * 0.42, x + w * 1.65, topY);
    ctx.stroke();
    const colors = ["#e2483d", "#ffd23f", "#2e9e8f", "#e86aa8", "#f2a03d"];
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7;
      const lx = x - w * 1.65 + w * 3.3 * t;
      const ly = topY + w * 0.42 * (1 - Math.pow(2 * t - 1, 2)) + w * 0.1;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath(); ctx.ellipse(lx, ly, w * 0.11, w * 0.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,246,190,0.9)";
      ctx.beginPath(); ctx.ellipse(lx, ly, w * 0.05, w * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (sprite.kind === "sign") {
    ctx.fillStyle = "#7a4a2b";
    ctx.fillRect(x - w * 0.04, y - w * 0.85, w * 0.08, w * 0.85);
    roundRect(ctx, x - w * 0.72, y - w * 1.28, w * 1.44, w * 0.46, 8);
    ctx.fillStyle = "#ffd23f"; ctx.fill();
    ctx.strokeStyle = "#173f35"; ctx.lineWidth = Math.max(2, w * 0.04); ctx.stroke();
    if (w > 40) text(ctx, sprite.word, x, y - w * 1.05, Math.min(34, w * 0.24), "#173f35", "center");
  } else if (sprite.kind === "gantry") {
    const topY = y - w * 2.25;
    ctx.fillStyle = "#c93a2e";
    ctx.fillRect(x - w * 1.28, topY, w * 0.14, w * 2.25);
    ctx.fillRect(x + w * 1.14, topY, w * 0.14, w * 2.25);
    roundRect(ctx, x - w * 1.42, topY - w * 0.34, w * 2.84, w * 0.42, 10);
    ctx.fillStyle = sprite.color; ctx.fill();
    ctx.strokeStyle = "#ffe9bb"; ctx.lineWidth = Math.max(2, w * 0.035); ctx.stroke();
    if (w > 34) text(ctx, `🏁 ${sprite.word} 🏁`, x, topY - w * 0.13, Math.min(40, w * 0.26), "#fff7df", "center");
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? "#17252b" : "#ffffff";
      ctx.fillRect(x - w * 1.28 + i * w * 0.256, topY + w * 0.1, w * 0.256, w * 0.13);
    }
  }
}

function drawItemBox(ctx, x, y, w, time, index) {
  const bob = Math.sin(time * 3.4 + index * 1.7) * w * 0.08;
  const size = w * 0.34;
  const cy = y - w * 0.42 + bob;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath(); ctx.ellipse(x, y, size * 0.62, size * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, size * 1.15);
  glow.addColorStop(0, "rgba(255,210,63,0.75)");
  glow.addColorStop(1, "rgba(255,210,63,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - size * 1.2, cy - size * 1.2, size * 2.4, size * 2.4);
  roundRect(ctx, x - size / 2, cy - size / 2, size, size, size * 0.18);
  const grad = ctx.createLinearGradient(x, cy - size / 2, x, cy + size / 2);
  grad.addColorStop(0, "#ffe066"); grad.addColorStop(1, "#f2991f");
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = "#fff7df"; ctx.lineWidth = Math.max(2, size * 0.07); ctx.stroke();
  text(ctx, "?", x, cy + 1, size * 0.72, "#8a3b12", "center", 900);
}

export function drawKart(ctx, x, y, w, kart, opts = {}) {
  const h = w * 0.78;
  const tilt = (opts.tilt || 0) * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  if (opts.spinAngle) ctx.rotate(opts.spinAngle);
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.56, w * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  if (opts.boosting) {
    for (const side of [-1, 1]) {
      const flame = w * (0.34 + 0.12 * Math.sin(performance.now() / 38 + side));
      polygon(ctx, side * w * 0.2 - w * 0.09, -h * 0.16, side * w * 0.2 + w * 0.09, -h * 0.16,
        side * w * 0.2, flame, side * w * 0.2, flame, "#ff7a1a");
      polygon(ctx, side * w * 0.2 - w * 0.045, -h * 0.14, side * w * 0.2 + w * 0.045, -h * 0.14,
        side * w * 0.2, flame * 0.62, side * w * 0.2, flame * 0.62, "#ffd23f");
    }
  }
  // Wheels with bright hubs.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#17252b";
    roundRect(ctx, side * w * 0.5 - w * 0.11, -h * 0.42, w * 0.22, h * 0.42, w * 0.07); ctx.fill();
    roundRect(ctx, side * w * 0.38 - w * 0.08, -h * 0.78, w * 0.16, h * 0.3, w * 0.05); ctx.fill();
    ctx.fillStyle = "#ffe9bb";
    ctx.beginPath(); ctx.arc(side * w * 0.5, -h * 0.2, w * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  // Body: nose, side pods, seat and rear wing in the kart colour.
  polygon(ctx, -w * 0.3, -h * 0.34, w * 0.3, -h * 0.34, w * 0.18, -h * 0.78, -w * 0.18, -h * 0.78, kart.color);
  polygon(ctx, -w * 0.52, -h * 0.2, -w * 0.2, -h * 0.2, -w * 0.24, -h * 0.48, -w * 0.5, -h * 0.48, kart.color);
  polygon(ctx, w * 0.52, -h * 0.2, w * 0.2, -h * 0.2, w * 0.24, -h * 0.48, w * 0.5, -h * 0.48, kart.color);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  polygon(ctx, -w * 0.3, -h * 0.34, 0, -h * 0.34, 0, -h * 0.78, -w * 0.18, -h * 0.78, "rgba(255,255,255,0.28)");
  roundRect(ctx, -w * 0.46, -h * 0.62, w * 0.92, h * 0.13, w * 0.04);
  ctx.fillStyle = kart.color; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = Math.max(1.5, w * 0.015); ctx.stroke();
  // Number plate on the rear.
  roundRect(ctx, -w * 0.17, -h * 0.52, w * 0.34, h * 0.3, w * 0.05);
  ctx.fillStyle = "#fff7df"; ctx.fill();
  text(ctx, opts.plate || "★", 0, -h * 0.37, w * 0.24, "#173f35", "center", 900);
  // Driver: suit, arms to the wheel, helmet with visor and stripe.
  ctx.fillStyle = kart.color;
  roundRect(ctx, -w * 0.2, -h * 0.98, w * 0.4, h * 0.42, w * 0.12); ctx.fill();
  ctx.strokeStyle = kart.color; ctx.lineWidth = w * 0.11; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-w * 0.18, -h * 0.86); ctx.lineTo(-w * 0.3, -h * 0.66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.18, -h * 0.86); ctx.lineTo(w * 0.3, -h * 0.66); ctx.stroke();
  ctx.strokeStyle = "#17252b"; ctx.lineWidth = Math.max(2, w * 0.035);
  ctx.beginPath(); ctx.ellipse(0, -h * 0.68, w * 0.17, h * 0.09, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(0, -h * 1.08, w * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff7df";
  ctx.beginPath(); ctx.arc(0, -h * 1.08, w * 0.21, Math.PI * 1.08, Math.PI * 1.42); ctx.lineTo(0, -h * 1.08); ctx.fill();
  roundRect(ctx, -w * 0.17, -h * 1.13, w * 0.34, h * 0.11, w * 0.05);
  ctx.fillStyle = "#173f35"; ctx.fill();
  if (opts.shield) {
    ctx.strokeStyle = "rgba(140,230,255,0.95)"; ctx.lineWidth = Math.max(2.5, w * 0.03);
    ctx.fillStyle = "rgba(140,230,255,0.16)";
    ctx.beginPath(); ctx.ellipse(0, -h * 0.62, w * 0.68, h * 0.78, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  if (opts.name && w > 52) {
    const labelH = Math.min(28, Math.max(20, w * 0.24));
    const labelW = Math.max(54, kart.name.length * labelH * 0.72);
    roundRect(ctx, x - labelW / 2, y - h * 1.52, labelW, labelH, 8);
    ctx.fillStyle = "rgba(10,38,40,0.82)"; ctx.fill();
    text(ctx, kart.name.toUpperCase(), x, y - h * 1.52 + labelH / 2, Math.min(20, Math.max(13, w * 0.17)), "#fff7df", "center");
  }
}

function drawMinimap(ctx, race) {
  if (!outlineCache) outlineCache = trackOutline(race.track);
  const x = 1052, y = 118, w = 196, h = 150;
  panel(ctx, x, y, w, h, "rgba(10,38,40,0.66)");
  text(ctx, "MARKET LOOP", x + w / 2, y + 17, 14, "#ffe9bb", "center");
  ctx.strokeStyle = "rgba(255,247,223,0.92)";
  ctx.lineWidth = 5; ctx.lineJoin = "round";
  ctx.beginPath();
  outlineCache.forEach((p, i) => {
    const px = x + 18 + p.x * (w - 36), py = y + 34 + p.y * (h - 50);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const kart of race.karts) {
    const idx = Math.floor(((kart.progress % race.track.length) + race.track.length) % race.track.length / SEGMENT_LENGTH);
    const p = outlineCache[idx % outlineCache.length];
    ctx.fillStyle = kart.isPlayer ? "#ffd23f" : kart.color;
    ctx.strokeStyle = "#173f35"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + 18 + p.x * (w - 36), y + 34 + p.y * (h - 50), kart.isPlayer ? 6.5 : 4.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawHud(ctx, race) {
  const p = race.player;
  const pos = positionOf(race, p);
  const lap = lapOf(race, p);
  panel(ctx, 22, 20, 252, 92);
  text(ctx, `LAP ${lap}/${TOTAL_LAPS}`, 40, 48, 38, "#ffd23f");
  text(ctx, `⏱ ${formatTime(race.time)}`, 40, 88, 24, "#fff7df");
  if (p.bestLap) text(ctx, `BEST ${formatTime(p.bestLap)}`, 158, 88, 17, "#9fe8d8");
  panel(ctx, 1006, 20, 252, 92);
  text(ctx, `${pos}${["st", "nd", "rd"][pos - 1] || "th"} / 8`, 1132, 50, 44, pos === 1 ? "#ffd23f" : "#fff7df", "center", 900);
  text(ctx, pos === 1 ? "LEADING THE MARKET" : `CHASE ${standings(race)[pos - 2]?.name.toUpperCase() || ""}`, 1132, 90, 17, "#9fe8d8", "center");
  drawMinimap(ctx, race);
  // Live standings, compact, under the lap panel.
  panel(ctx, 22, 124, 196, 196, "rgba(10,38,40,0.62)");
  text(ctx, "STANDINGS", 38, 144, 15, "#ffe9bb");
  standings(race).forEach((kart, i) => {
    const y = 168 + i * 19;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(44, y, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, 58, y, 16, kart.isPlayer ? "#ffd23f" : "#fff7df");
  });
  // Item slot, big enough to read before it is used.
  panel(ctx, 22, 574, 238, 124);
  text(ctx, "ITEM · SPACE", 141, 594, 15, "#ffe9bb", "center");
  if (p.item) {
    text(ctx, ITEMS[p.item].icon, 74, 650, 54, "#fff", "center");
    text(ctx, ITEMS[p.item].name, 104, 638, 19, "#ffd23f");
    text(ctx, ITEMS[p.item].blurb, 104, 666, 14, "#d8f3ea");
  } else {
    text(ctx, "?", 74, 650, 48, "rgba(255,247,223,0.55)", "center", 900);
    text(ctx, "DRIVE THROUGH", 104, 638, 18, "#fff7df");
    text(ctx, "A GOLD ? BOX", 104, 664, 18, "#fff7df");
  }
  // Speed and drift-heat meter.
  panel(ctx, 1018, 574, 240, 124);
  const kmh = Math.round((p.speed / MAX_SPEED) * 142);
  text(ctx, `${kmh}`, 1158, 624, 52, p.boost > 0 ? "#ff9f1a" : "#fff7df", "center", 900);
  text(ctx, "km/h", 1232, 636, 19, "#9fe8d8", "center");
  roundRect(ctx, 1040, 662, 196, 16, 8);
  ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fill();
  const charge = Math.min(1, p.driftCharge / 2);
  if (charge > 0) {
    roundRect(ctx, 1040, 662, 196 * charge, 16, 8);
    ctx.fillStyle = p.driftCharge > 1.35 ? "#ff7a1a" : "#57c7ff"; ctx.fill();
  }
  text(ctx, p.driftCharge > 1.35 ? "🔥 ORANGE! RELEASE!" : "DRIFT HEAT · SHIFT", 1138, 692, 14, "#ffe9bb", "center");
  if (race.messageTime > 0 && race.message) {
    const w = Math.max(360, race.message.length * 21);
    panel(ctx, W / 2 - w / 2, 26, w, 58, "rgba(201,58,46,0.88)");
    text(ctx, race.message, W / 2, 56, 30, "#fff7df", "center", 900);
  }
}

function drawRain(ctx, race, time) {
  ctx.strokeStyle = "rgba(220,245,255,0.34)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = (i * 173 + time * 620) % W;
    const y = (i * 97 + time * 880) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
  void race;
}

function drawConfetti(ctx, time) {
  const colors = ["#e2483d", "#ffd23f", "#2e9e8f", "#e86aa8", "#5b8def"];
  for (let i = 0; i < 130; i++) {
    const x = (i * 137) % W;
    const y = ((i * 89 + time * (120 + (i % 5) * 36)) % (H + 40)) - 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 3 + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-7, -4, 14, 8);
    ctx.restore();
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = "rgba(9,34,36,0.42)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 264, 92, 752, 300, "rgba(10,38,40,0.88)");
  text(ctx, "🌶 SAMBAL CIRCUIT 🌶", W / 2, 162, 64, "#ffd23f", "center", 900);
  text(ctx, "MONSOON MARKET GRAND PRIX", W / 2, 218, 30, "#9fe8d8", "center", 900);
  text(ctx, "3 laps · 8 karts · drift heat · alley shortcut · comeback items", W / 2, 262, 22, "#fff7df", "center");
  text(ctx, "W drive · A/D steer · SHIFT drift · SPACE item", W / 2, 306, 24, "#ffe9bb", "center");
  roundRect(ctx, 500, 332, 280, 48, 14);
  ctx.fillStyle = "#e2483d"; ctx.fill();
  ctx.strokeStyle = "#ffe9bb"; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, "▶  START RACE", W / 2, 357, 27, "#fff7df", "center", 900);
  void race;
}

function drawFinish(ctx, race, time) {
  drawConfetti(ctx, time);
  panel(ctx, 354, 108, 572, 470, "rgba(10,38,40,0.92)");
  const pos = positionOf(race, race.player);
  text(ctx, pos === 1 ? "🏆 MARKET CHAMPION!" : `🏁 FINISHED ${pos}${["st", "nd", "rd"][pos - 1] || "th"}`, W / 2, 162, 46, "#ffd23f", "center", 900);
  text(ctx, `TIME ${formatTime(race.player.finishTime)} · BEST LAP ${formatTime(race.player.bestLap)}`, W / 2, 208, 22, "#9fe8d8", "center");
  standings(race).forEach((kart, i) => {
    const y = 256 + i * 36;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(470, y, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, 496, y, 25, kart.isPlayer ? "#ffd23f" : "#fff7df");
    text(ctx, kart.finishTime ? formatTime(kart.finishTime) : "still racing", 810, y, 21, "#d8f3ea", "right");
  });
  text(ctx, "Press R to race the market again", W / 2, 552, 21, "#ffe9bb", "center");
}

export function renderRace(ctx, race, time = 0) {
  const skyShift = (race.player.progress / 90) % 900;
  drawSky(ctx, race, skyShift);
  const { projected } = drawRoad(ctx, race);
  // Scenery, item boxes and rival karts, far to near.
  for (let n = projected.length - 1; n >= 0; n--) {
    const { seg, p2, hidden } = projected[n];
    if (hidden) continue;
    for (const sprite of seg.sprites) drawSprite(ctx, sprite, p2);
    if (seg.boxes.length && race.phase !== "title") {
      const lap = lapOf(race, race.player);
      seg.boxes.forEach((boxX, i) => {
        if (!race.boxesTaken.has(`${lap}:${seg.index}:${boxX}`)) {
          drawItemBox(ctx, p2.x + boxX * p2.w, p2.y, p2.w, time, seg.index + i);
        }
      });
    }
  }
  const rivalsAhead = race.rivals
    .map((rival) => ({ rival, dz: rival.progress - race.player.progress }))
    .filter(({ dz }) => dz > -SEGMENT_LENGTH && dz < DRAW_SEGMENTS * SEGMENT_LENGTH)
    .sort((a, b) => b.dz - a.dz);
  for (const { rival, dz } of rivalsAhead) {
    const segIndex = Math.floor(Math.max(0, dz) / SEGMENT_LENGTH);
    const proj = projected[Math.min(projected.length - 1, segIndex)];
    if (!proj || proj.hidden) continue;
    const p = proj.p2;
    const kartW = Math.max(18, p.w * 0.46);
    drawKart(ctx, p.x + rival.x * p.w, p.y + 2, kartW, rival, {
      name: true, plate: String(positionOf(race, rival)),
      boosting: rival.boost > 0,
      spinAngle: rival.spin > 0 ? (1 - rival.spin) * Math.PI * 2 : 0,
    });
  }
  // Player kart, large at the bottom, leaning with steer and drift.
  const p = race.player;
  const bounce = p.offroad && p.speed > 1000 ? Math.sin(time * 42) * 4 : Math.sin(time * 9) * 1.6;
  const playerX = W / 2 + p.steer * 26;
  if (p.drift !== 0) {
    // Drift sparks: blue, then orange at full heat.
    for (let i = 0; i < 22; i++) {
      const sx = playerX + (i % 2 ? -118 : 118) + Math.sin(i * 7.3 + time * 30) * 34;
      const sy = 668 + (i * 13) % 34;
      ctx.fillStyle = p.driftCharge > 1.35 ? "#ff9f1a" : "#57c7ff";
      ctx.beginPath(); ctx.arc(sx, sy, 3 + (i % 4), 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, p.driftCharge > 1.35 ? "🔥 ORANGE DRIFT!" : "💨 DRIFTING…", W / 2, 428, 34,
      p.driftCharge > 1.35 ? "#ff9f1a" : "#9fe8ff", "center", 900);
  }
  drawKart(ctx, playerX, 710 + bounce, 302, p, {
    tilt: p.steer + p.drift * 0.7, plate: "★",
    boosting: p.boost > 0, shield: p.shield > 0,
    spinAngle: p.spin > 0 ? (1 - p.spin) * Math.PI * 2 : 0,
  });
  drawRain(ctx, race, time);
  drawHud(ctx, race);
  if (race.phase === "title") drawTitle(ctx, race);
  if (race.phase === "countdown") {
    const count = Math.ceil(race.countdown);
    text(ctx, count > 0 ? String(count) : "GO!", W / 2, 300, 150, "#ffd23f", "center", 900);
    text(ctx, "ON THE GRID — 8 KARTS, 3 LAPS", W / 2, 402, 30, "#fff7df", "center", 900);
  }
  if (race.phase === "finished") drawFinish(ctx, race, time);
  if (race.paused) {
    ctx.fillStyle = "rgba(9,34,36,0.55)";
    ctx.fillRect(0, 0, W, H);
    text(ctx, "⏸ PAUSED", W / 2, 330, 64, "#ffd23f", "center", 900);
    text(ctx, "P to resume · R to restart", W / 2, 392, 24, "#fff7df", "center");
  }
}
