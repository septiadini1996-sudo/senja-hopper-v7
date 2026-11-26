// render.js — the golden-hour world: sky, sea, islands, the seaplane,
// rings, storm edges and the flight HUD. Everything is drawn on one canvas
// in flat illustration style; the sun-glitter path and the wake live here,
// in the flight scene only, and never leak onto a menu screen.

import { clamp, lerp } from './rng.js';
import { ISLANDS } from './world.js';
import { controlZones } from './input.js';
import { fmtRp, fmtTime, fmtKm } from './strings.js';

export const W = 1280;
export const H = 720;
const HORIZON = 302;

export const PAL = {
  ink: '#3a2410', paper: '#fff6e3', card: '#4a2c14', cardEdge: '#ffb347',
  gold: '#ffc53d', red: '#c93a2e', sea: '#1b7f8c', seaDeep: '#0d5a68',
  cream: '#ffe9c4', dark: '#2a1a0c',
};

export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function text(g, str, x, y, size, color, align = 'left', weight = 700, font = 'Georgia, serif') {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

export function wrapLines(g, str, size, maxWidth, weight = 400, font = 'Georgia, serif') {
  g.font = `${weight} ${size}px ${font}`;
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? line + ' ' + w : w;
    if (g.measureText(trial).width > maxWidth && line) { lines.push(line); line = w; }
    else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawSky(g, scroll) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#ffd98a');
  grad.addColorStop(0.38, '#ffb45e');
  grad.addColorStop(0.55, '#ff9a52');
  grad.addColorStop(0.58, PAL.sea);
  grad.addColorStop(1, PAL.seaDeep);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // sun, low and bright, with its glitter path on the water
  const sunX = W * 0.68, sunY = HORIZON - 64;
  g.fillStyle = 'rgba(255,236,170,0.5)';
  g.beginPath(); g.arc(sunX, sunY, 66, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffedb5';
  g.beginPath(); g.arc(sunX, sunY, 44, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,240,190,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const y = HORIZON + 26 + i * 34;
    const wob = Math.sin(scroll * 0.7 + i * 1.7) * 14;
    const len = 120 - i * 9;
    g.beginPath(); g.moveTo(sunX - len / 2 + wob, y); g.lineTo(sunX + len / 2 + wob, y); g.stroke();
  }
  // clouds, always behind everything else
  g.fillStyle = 'rgba(255,244,214,0.85)';
  const clouds = [[140, 74, 54], [420, 44, 38], [880, 66, 48], [1150, 40, 34], [640, 96, 30]];
  for (const [cx, cy, s] of clouds) {
    const x = ((cx - scroll * 12) % (W + 240) + W + 240) % (W + 240) - 120;
    g.beginPath();
    g.ellipse(x, cy, s * 1.5, s * 0.42, 0, 0, Math.PI * 2);
    g.ellipse(x + s * 0.7, cy + 4, s, s * 0.34, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function drawIsland(g, x, baseY, scale, palms) {
  g.fillStyle = '#8a5a2b';
  g.beginPath();
  g.moveTo(x - 150 * scale, baseY);
  g.quadraticCurveTo(x - 60 * scale, baseY - 74 * scale, x, baseY - 60 * scale);
  g.quadraticCurveTo(x + 70 * scale, baseY - 88 * scale, x + 150 * scale, baseY);
  g.closePath(); g.fill();
  g.fillStyle = '#5d7d2a';
  g.beginPath();
  g.moveTo(x - 150 * scale, baseY);
  g.quadraticCurveTo(x, baseY - 96 * scale, x + 150 * scale, baseY);
  g.quadraticCurveTo(x, baseY - 30 * scale, x - 150 * scale, baseY);
  g.closePath(); g.fill();
  g.strokeStyle = '#4a3418';
  g.lineWidth = 3 * scale;
  for (const off of palms) {
    const px = x + off * scale, py = baseY - 62 * scale - Math.abs(off) * 0.12 * scale;
    g.beginPath(); g.moveTo(px, py + 16 * scale); g.lineTo(px, py - 8 * scale); g.stroke();
    g.strokeStyle = '#3f7023';
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.moveTo(px, py - 8 * scale);
      g.quadraticCurveTo(px + k * 9 * scale, py - 16 * scale, px + k * 14 * scale, py - 4 * scale);
      g.stroke();
    }
    g.strokeStyle = '#4a3418';
  }
}

// The seaplane from behind: floats and struts first, tapered fuselage,
// tailplane, cabin, wing, the prop disc on its pylon, and the red tail fin
// drawn LAST, over the disc, so she reads as an aeroplane and not an egg.
export function drawPlane(g, x, y, s, bankDeg, propSpin) {
  g.save();
  g.translate(x, y);
  g.rotate((bankDeg * Math.PI) / 180 * 0.35);
  g.scale(s, s);
  // floats
  g.fillStyle = '#e8e2d2';
  for (const fx of [-46, 46]) {
    g.beginPath(); g.ellipse(fx, 66, 34, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c93a2e';
    g.beginPath(); g.ellipse(fx, 62, 34, 5, 0, 0, Math.PI); g.fill();
    g.fillStyle = '#e8e2d2';
  }
  // struts
  g.strokeStyle = '#8b8578'; g.lineWidth = 5;
  for (const fx of [-46, 46]) { g.beginPath(); g.moveTo(fx, 58); g.lineTo(fx * 0.4, 22); g.stroke(); }
  // tapered fuselage: wide at the wing, narrow at the tail (up)
  const grad = g.createLinearGradient(0, -78, 0, 62);
  grad.addColorStop(0, '#f4e3bb'); grad.addColorStop(1, '#ffe9c4');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-17, -74);
  g.quadraticCurveTo(-30, -10, -27, 34);
  g.quadraticCurveTo(-24, 60, 0, 62);
  g.quadraticCurveTo(24, 60, 27, 34);
  g.quadraticCurveTo(30, -10, 17, -74);
  g.closePath(); g.fill();
  // tailplane
  g.fillStyle = '#f7ead0';
  rr(g, -34, -66, 68, 10, 5); g.fill();
  // cabin glass
  g.fillStyle = '#274b63';
  g.beginPath(); g.ellipse(0, 18, 15, 20, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(160,220,255,0.7)';
  g.beginPath(); g.ellipse(-4, 12, 6, 9, -0.4, 0, Math.PI * 2); g.fill();
  // main wing with red tips
  g.fillStyle = '#f7ead0';
  rr(g, -118, -6, 236, 17, 8); g.fill();
  g.fillStyle = '#c93a2e';
  rr(g, -118, -6, 20, 17, 8); g.fill();
  rr(g, 98, -6, 20, 17, 8); g.fill();
  // engine pylon + prop blur disc
  g.fillStyle = '#d9c9a3';
  rr(g, -7, -52, 14, 30, 5); g.fill();
  g.fillStyle = 'rgba(240,240,235,0.4)';
  g.beginPath(); g.ellipse(0, -56, 52, 9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(120,110,90,0.65)'; g.lineWidth = 2;
  const off = (propSpin % 1) * Math.PI;
  g.beginPath(); g.ellipse(0, -56, 52, 9, off, 0, Math.PI); g.stroke();
  // tail fin LAST, over the disc: red, with its white stripe
  g.fillStyle = '#c93a2e';
  g.beginPath();
  g.moveTo(-11, -30);
  g.quadraticCurveTo(-13, -84, -3, -104);
  g.lineTo(9, -104);
  g.quadraticCurveTo(13, -70, 11, -30);
  g.closePath(); g.fill();
  g.fillStyle = '#fff6e3';
  g.fillRect(-8, -78, 16, 7);
  g.restore();
}

function drawRing(g, x, y, r, done) {
  g.save();
  g.globalAlpha = done ? 0.25 : 1;
  g.strokeStyle = '#ffcf3f';
  g.lineWidth = Math.max(3, r * 0.16);
  g.beginPath(); g.ellipse(x, y, r, r * 1.18, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,240,180,0.8)';
  g.lineWidth = Math.max(1.5, r * 0.05);
  g.beginPath(); g.ellipse(x, y, r * 0.82, r * 0.97, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
}

function drawDial(g, x, y, label, value, frac) {
  g.fillStyle = 'rgba(24,32,38,0.92)';
  g.beginPath(); g.arc(x, y, 58, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d8c9a3'; g.lineWidth = 2.5; g.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    g.strokeStyle = '#d8c9a3'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 46, y + Math.sin(a) * 46);
    g.lineTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52);
    g.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  g.strokeStyle = '#ffc53d'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g.stroke();
  g.fillStyle = '#ffc53d';
  g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  text(g, label, x, y - 30, 13, '#d8c9a3', 'center', 700, 'system-ui, sans-serif');
  text(g, value, x, y + 34, 19, '#fff6e3', 'center', 800, 'system-ui, sans-serif');
}

// The flight scene + HUD. `ui` collects the pause button and, for the
// touch-like schemes, the control zones drawn this frame.
export function drawFlight(g, S, ui) {
  const f = S.flight;
  const job = f.job;
  drawSky(g, f.dist / 60);
  const remaining = Math.max(0, job.distance - f.dist);
  const closeness = clamp(1 - remaining / job.distance, 0, 1);

  // destination island ahead, growing as she closes in; its name rides
  // above it on a small sign, clear of the ring line and the plane
  const destScale = 0.55 + closeness * 1.15;
  const destX = W * 0.62 - f.lat * 0.12;
  drawIsland(g, destX, HORIZON + 6, destScale, [-70, -20, 40, 88]);
  const label = ISLANDS[job.to].name.toUpperCase();
  g.font = '800 21px system-ui, sans-serif';
  const lw = g.measureText(label).width + 30;
  const lx = clamp(destX - lw / 2, W * 0.52, W - lw - 90);
  const ly = HORIZON - 150 * destScale - 40;
  g.fillStyle = 'rgba(42,26,12,0.88)';
  rr(g, lx, ly, lw, 34, 9); g.fill();
  text(g, label, lx + lw / 2, ly + 18, 21, '#ffd98a', 'center', 800, 'system-ui, sans-serif');

  // side islands drifting past for parallax
  const sideOff = (f.dist * 0.5) % 1500;
  drawIsland(g, W * 0.16 - sideOff * 0.14, HORIZON + 4, 0.5, [-40, 30]);
  drawIsland(g, W * 1.02 - sideOff * 0.2, HORIZON + 4, 0.62, [-55, 10, 60]);

  // storm masses: small, and only at the frame edges
  const storminess = job.weather === 'stormy' ? 1 : job.weather === 'breezy' ? 0.35 : 0;
  if (storminess > 0) {
    g.fillStyle = `rgba(52,54,72,${0.5 * storminess})`;
    for (const [ex, ey, es] of [[-30, 120, 90], [W + 20, 190, 110]]) {
      g.beginPath();
      g.ellipse(ex, ey, es, es * 0.45, 0, 0, Math.PI * 2);
      g.ellipse(ex + es * 0.5, ey + 10, es * 0.7, es * 0.36, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (f.inStorm) {
    g.fillStyle = 'rgba(30,34,52,0.3)';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(200,220,255,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 173 + f.t * 620) % W), ry = ((i * 257 + f.t * 900) % H);
      g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 8, ry + 26); g.stroke();
    }
  }

  // the wake, behind the plane while she is on the water
  const planeX = W / 2 - f.lat * 0.35;
  const planeY = H * 0.66 - f.altFt * 0.55 + Math.sin(f.t * 2.1) * (f.phase === 'air' ? 2.5 : 0.8);
  if (f.phase === 'water' && f.speedKt > 4) {
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(planeX + side * 30, planeY + 58);
      g.quadraticCurveTo(planeX + side * (60 + f.speedKt), planeY + 96, planeX + side * (90 + f.speedKt * 1.6), planeY + 150);
      g.stroke();
    }
  }

  // rings ahead, projected along the line
  for (const ring of job.rings) {
    const rel = ring.dist - f.dist;
    if (rel <= 0 || rel > 2400) continue;
    const r = clamp(46 * (1500 / (rel + 300)), 9, 132);
    const rx = planeX + (ring.lat - f.lat) * (1150 / (rel + 260));
    const ry = planeY - (ring.alt - f.altFt) * (640 / (rel + 240)) - 40;
    if (rx > -160 && rx < W + 160 && ry > 40 && ry < H - 40) drawRing(g, rx, ry, r, ring.done);
  }

  drawPlane(g, planeX, planeY, 1.18, f.bankDeg, f.t * 9);

  // ---------- HUD ----------
  const t = S.t;
  // mission banner, top-left
  g.fillStyle = 'rgba(42,26,12,0.88)';
  rr(g, 14, 14, 470, 56, 12); g.fill();
  text(g, t('deliverTo', { dest: ISLANDS[job.to].name, km: fmtKm(remaining) }), 30, 43, 21, '#ffe9c4', 'left', 800, 'system-ui, sans-serif');
  // TIMER, top-centre, big and always there
  g.fillStyle = 'rgba(42,26,12,0.88)';
  rr(g, W / 2 - 78, 12, 156, 60, 12); g.fill();
  text(g, fmtTime(f.t), W / 2, 44, 32, '#fff6e3', 'center', 800, 'system-ui, sans-serif');
  S.hudTimerFont = 32;
  // heading pill under the timer
  g.fillStyle = 'rgba(42,26,12,0.8)';
  rr(g, W / 2 - 52, 78, 104, 30, 9); g.fill();
  text(g, 'HDG ' + String(Math.round(f.headingDeg)).padStart(3, '0') + '°', W / 2, 94, 16, '#ffd98a', 'center', 700, 'system-ui, sans-serif');
  // pause button, top-right
  ui.button('pause', W - 110, 14, 96, 62, (b) => {
    g.fillStyle = 'rgba(42,26,12,0.88)';
    rr(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.fillStyle = '#ffe9c4';
    g.fillRect(b.x + 32, b.y + 16, 10, 30);
    g.fillRect(b.x + 54, b.y + 16, 10, 30);
  });
  // rings chip + fuel/hull bars, left
  g.fillStyle = 'rgba(42,26,12,0.85)';
  rr(g, 14, 84, 190, 56, 12); g.fill();
  g.strokeStyle = PAL.gold; g.lineWidth = 3;
  g.beginPath(); g.ellipse(40, 112, 11, 13, 0, 0, Math.PI * 2); g.stroke();
  text(g, t('ringsChip', { a: f.ringsHit, b: job.rings.length }), 62, 113, 20, '#ffe9c4', 'left', 800, 'system-ui, sans-serif');
  const bars = [[t('fuel'), f.fuel / f.specs.fuelCapacity, '#7ed957'], [t('hullLabel'), f.hull / 100, '#ffb347']];
  bars.forEach(([label, frac, color], i) => {
    const y = 152 + i * 34;
    g.fillStyle = 'rgba(42,26,12,0.85)';
    rr(g, 14, y, 190, 28, 9); g.fill();
    text(g, label, 24, y + 15, 13, '#ffd98a', 'left', 700, 'system-ui, sans-serif');
    g.fillStyle = 'rgba(255,255,255,0.22)';
    rr(g, 74, y + 8, 118, 12, 6); g.fill();
    g.fillStyle = color;
    if (frac > 0.01) { rr(g, 74, y + 8, 118 * clamp(frac, 0, 1), 12, 6); g.fill(); }
  });
  // guidance line, above the dials
  text(g, t(S.guideKey), W / 2, H - 196, 22, '#fff6e3', 'center', 800, 'system-ui, sans-serif');
  // dials: SPD / ALT / VS
  drawDial(g, W / 2 - 160, H - 92, 'SPD', Math.round(f.speedKt) + ' KT', f.speedKt / 95);
  drawDial(g, W / 2, H - 92, 'ALT', Math.round(f.altFt) + ' FT', f.altFt / 500);
  drawDial(g, W / 2 + 160, H - 92, 'VS', (f.vsFps >= 0 ? '+' : '') + Math.round(f.vsFps * 60), (f.vsFps + 15) / 30);
  // altitude ribbon, right edge: marker tracks ALT across the whole scale
  const ribX = W - 62, ribY = 148, ribH = 292, ribMax = 500;
  g.fillStyle = 'rgba(24,32,38,0.88)';
  rr(g, ribX, ribY, 48, ribH, 10); g.fill();
  text(g, String(Math.round(f.altFt)), ribX + 24, ribY + 18, 16, '#fff6e3', 'center', 800, 'system-ui, sans-serif');
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
  for (const v of [0, 100, 200, 300, 400, 500]) {
    const y = ribY + ribH - 24 - (v / ribMax) * (ribH - 48);
    g.beginPath(); g.moveTo(ribX + 8, y); g.lineTo(ribX + 20, y); g.stroke();
    if (v < 500) text(g, String(v), ribX + 33, y, 10, '#d8c9a3', 'center', 600, 'system-ui, sans-serif');
  }
  const markerY = ribY + ribH - 24 - (clamp(f.altFt, 0, ribMax) / ribMax) * (ribH - 48);
  g.fillStyle = PAL.gold;
  g.beginPath();
  g.moveTo(ribX - 4, markerY); g.lineTo(ribX + 10, markerY - 8); g.lineTo(ribX + 10, markerY + 8);
  g.closePath(); g.fill();
  S.ribbonMarkerY = markerY;

  drawSchemeControls(g, S, ui);
}

// On-screen controls for the schemes that have them, drawn exactly on the
// shared zone geometry and registered as held-zones with the UI.
function drawSchemeControls(g, S, ui) {
  const scheme = S.save.scheme;
  if (S.screen !== 'flight' || S.paused) return;
  if (scheme === 'touch' || scheme === 'gyro') {
    for (const z of controlZones(scheme, W, H)) {
      const held = S.heldZones.has(z.id);
      ui.zone(z);
      g.fillStyle = held ? 'rgba(255,197,61,0.5)' : 'rgba(42,26,12,0.55)';
      rr(g, z.x, z.y, z.w, z.h, 14); g.fill();
      g.strokeStyle = 'rgba(255,233,196,0.7)'; g.lineWidth = 2; g.stroke();
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
      g.fillStyle = '#ffe9c4';
      if (z.id === 'padLeft') arrow(g, cx, cy, Math.PI);
      else if (z.id === 'padRight') arrow(g, cx, cy, 0);
      else if (z.id === 'padUp') arrow(g, cx, cy, -Math.PI / 2);
      else if (z.id === 'padDown') arrow(g, cx, cy, Math.PI / 2);
      else text(g, z.id === 'thrPlus' ? 'THR +' : 'THR −', cx, cy, 21, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
    }
  }
  if (scheme === 'joystick') {
    const [stick, slider] = controlZones('joystick', W, H);
    ui.zone(stick); ui.zone(slider);
    const cx = stick.x + stick.w / 2, cy = stick.y + stick.h / 2;
    g.fillStyle = 'rgba(42,26,12,0.5)';
    g.beginPath(); g.arc(cx, cy, 84, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,233,196,0.7)'; g.lineWidth = 2; g.stroke();
    const kx = cx + S.stickVec.x * 52, ky = cy + S.stickVec.y * 52;
    g.strokeStyle = '#d8c9a3'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(kx, ky); g.stroke();
    g.fillStyle = '#ffc53d';
    g.beginPath(); g.arc(kx, ky, 24, 0, Math.PI * 2); g.fill();
    // throttle rail
    g.fillStyle = 'rgba(42,26,12,0.55)';
    rr(g, slider.x, slider.y, slider.w, slider.h, 14); g.fill();
    const val = S.sliderVal;
    g.fillStyle = 'rgba(255,197,61,0.55)';
    const fillH = slider.h * val;
    if (fillH > 4) { rr(g, slider.x + 6, slider.y + slider.h - fillH, slider.w - 12, fillH - 6, 9); g.fill(); }
    text(g, 'THR', slider.x + slider.w / 2, slider.y - 18, 15, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
    text(g, Math.round(val * 100) + '%', slider.x + slider.w / 2, slider.y + slider.h + 20, 15, '#ffe9c4', 'center', 700, 'system-ui, sans-serif');
  }
}

function arrow(g, cx, cy, rot) {
  g.save();
  g.translate(cx, cy); g.rotate(rot);
  g.beginPath();
  g.moveTo(16, 0); g.lineTo(-10, -13); g.lineTo(-10, 13);
  g.closePath(); g.fill();
  g.restore();
}
