// main.js — the game's conductor: screens, the loop, pointer and keyboard
// dispatch, flight sessions and the save. Rendering lives in render.js and
// screens.js; rules live in flight.js and world.js; this file wires them.

import { W, H, drawFlight } from './render.js';
import * as SCR from './screens.js';
import { makeT } from './strings.js';
import { createFlight, stepFlight, settle, outcomeOf, specsFor, guideFor } from './flight.js';
import { ISLANDS, genJobs, defaultSave, parseSave, serializeSave, UPGRADES, applyResult } from './world.js';
import { createKeyboard, attachPointer, createGyro, isTouchDevice, stickFrame, sliderValue, letterboxPoint } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const SAVE_KEY = 'senja-hopper-v7-save';
const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const audio = createAudio();

function loadSave() {
  try { return parseSave(localStorage.getItem(SAVE_KEY)); } catch { return defaultSave(); }
}

const S = {
  screen: 'title',
  time: 0,
  save: loadSave(),
  t: null,
  jobs: [],
  flight: null,
  paused: false,
  controlsReturn: 'title',
  heldZones: new Set(),
  stickVec: { x: 0, y: 0 },
  sliderVal: 0,
  gyroSensIdx: 1,
  gyroStatus: 'idle',
  receipt: null,
  flash: '',
  guideKey: 'guideThrottle',
  touchDevice: isTouchDevice(),
  hudTimerFont: 0,
  ribbonMarkerY: 0,
  frozen: false,
  hasProgress: false,
};
S.t = makeT(S.save.lang);
if (!S.save.scheme) S.save.scheme = S.touchDevice ? 'touch' : 'keyboard';

const gyro = createGyro();
gyro.setSensitivity([0.7, 1, 1.45][S.gyroSensIdx]);

function persist() {
  try { localStorage.setItem(SAVE_KEY, serializeSave(S.save)); } catch { /* private mode */ }
  S.hasProgress = S.save.day > 1 || S.save.stamps.length > 0 || S.save.stats.flights > 0;
}
S.hasProgress = S.save.day > 1 || S.save.stamps.length > 0 || S.save.stats.flights > 0;

function refreshJobs() {
  const seasonIdx = { calm: 0, breezy: 1, stormy: 2 }[S.save.season];
  S.jobs = genJobs(S.save.day * 1000 + S.save.island * 77 + seasonIdx * 13 + 5, S.save.island, S.save.season);
}
refreshJobs();

function applyAudioLevels() {
  audio.setLevels({ music: S.save.music, sfx: S.save.sfx, sound: S.save.sound });
}
applyAudioLevels();

// ---------- UI registry: rebuilt by every render, hit-tested on pointerdown
const ui = {
  buttons: [],
  zones: [],
  reset() { this.buttons = []; this.zones = []; },
  button(id, x, y, w, h, draw) {
    const b = { id, x, y, w, h };
    this.buttons.push(b);
    if (draw) draw(b);
    return b;
  },
  zone(z) { this.zones.push(z); },
};

// ---------- flight session ----------
function startFlight(job) {
  S.flight = createFlight(job, specsFor(S.save.upgrades));
  S.screen = 'flight';
  S.paused = false;
  S.heldZones.clear();
  S.stickVec = { x: 0, y: 0 };
  S.sliderVal = 0;
  audio.ensure();
  audio.engineStart();
  audio.musicStart('flight');
}

function finishFlight() {
  const f = S.flight;
  const outcome = outcomeOf(f);
  const settlement = settle(f.job, f, outcome);
  const before = S.save;
  const hadStamp = before.stamps.includes(ISLANDS[f.job.to].id);
  const { save: next, rewards } = applyResult(before, f.job, outcome, settlement, f);
  S.save = next;
  S.t = makeT(S.save.lang);
  S.receipt = {
    outcome, job: f.job, settlement, rewards,
    flightTime: f.t, touchdown: f.touchdown,
    newStamp: settlement.stamp && !hadStamp,
    grandTotal: settlement.total + rewards.reduce((a, r) => a + r.amount, 0),
    balanceAfter: next.cash,
  };
  persist();
  refreshJobs();
  S.screen = 'receipt';
  S.flight = null;
  audio.engineStop();
  audio.musicStart('menu');
  if (outcome === 'delivered') { audio.sfx('landed'); if (settlement.stamp) setTimeout(() => audio.sfx('stamp'), 350); }
  if (outcome === 'ditched') audio.sfx('ditched');
}

function composeFrame() {
  const scheme = S.save.scheme;
  if (scheme === 'keyboard') return keyboard.frame();
  if (scheme === 'joystick') {
    const f = stickFrame(S.stickVec.x, S.stickVec.y, 1);
    f.throttleSet = S.sliderVal;
    return f;
  }
  const f = { roll: 0, pitch: 0, throttleDelta: 0, throttleSet: null };
  if (S.heldZones.has('padLeft')) f.roll -= 1;
  if (S.heldZones.has('padRight')) f.roll += 1;
  if (S.heldZones.has('padUp')) f.pitch += 1;
  if (S.heldZones.has('padDown')) f.pitch -= 1;
  if (S.heldZones.has('thrPlus')) f.throttleDelta += 1;
  if (S.heldZones.has('thrMinus')) f.throttleDelta -= 1;
  if (scheme === 'gyro') {
    const gf = gyro.frame();
    f.roll = gf.roll; f.pitch = gf.pitch;
  }
  return f;
}

// ---------- button actions ----------
function goControls(returnTo) {
  S.controlsReturn = returnTo;
  S.screen = 'controls';
}

const actions = {
  newGame() {
    const keep = { lang: S.save.lang, scheme: S.save.scheme, music: S.save.music, sfx: S.save.sfx, sound: S.save.sound, season: S.save.season };
    S.save = { ...defaultSave(), ...keep };
    S.t = makeT(S.save.lang);
    persist(); refreshJobs();
    S.screen = 'board';
  },
  continue() { S.screen = 'board'; },
  gotoBoard() { S.screen = 'board'; },
  gotoHangar() { S.screen = 'hangar'; },
  gotoControls() { goControls('title'); },
  gotoChallenges() { S.screen = 'challenges'; },
  gotoStats() { S.screen = 'stats'; },
  gotoSettings() { S.screen = 'settings'; },
  gotoHow() { S.screen = 'how'; },
  back() {
    if (S.screen === 'controls' && S.controlsReturn === 'pause') { S.screen = 'flight'; return; }
    S.screen = 'title';
  },
  pause() { if (S.screen === 'flight' && S.flight) { S.paused = true; audio.engineThrottle(0); } },
  resume() { S.paused = false; },
  pauseControls() { goControls('pause'); },
  quit() {
    // Quitting a flight mid-way walks away from the flight only: the save
    // is not touched, so nothing earned is ever lost here.
    S.flight = null; S.paused = false; S.screen = 'title';
    audio.engineStop(); audio.musicStart('menu');
  },
  rcBoard() { S.screen = 'board'; },
  rcHangar() { S.screen = 'hangar'; },
  rcTitle() { S.screen = 'title'; },
  gyroEnable() {
    gyro.request().then((status) => { S.gyroStatus = status; });
  },
  gyroCal() { gyro.calibrate(); S.gyroStatus = gyro.status; },
  resetSave() {
    const lang = S.save.lang, scheme = S.save.scheme;
    S.save = defaultSave(); S.save.lang = lang; S.save.scheme = scheme;
    S.t = makeT(lang);
    persist(); refreshJobs();
    S.flash = 'reset';
    setTimeout(() => { S.flash = ''; }, 2600);
  },
};

function handleButton(id) {
  audio.ensure();
  if (id.startsWith('fly:')) {
    const job = S.jobs[Number(id.slice(4))];
    if (job) { audio.sfx('click'); startFlight(job); }
    return;
  }
  if (id.startsWith('buy:')) {
    const up = UPGRADES.find((u) => u.id === id.slice(4));
    const lvl = S.save.upgrades[up.id];
    if (lvl < 3 && S.save.cash >= up.prices[lvl]) {
      S.save.cash -= up.prices[lvl];
      S.save.upgrades[up.id] = lvl + 1;
      persist(); audio.sfx('buy');
    } else audio.sfx('denied');
    return;
  }
  if (id.startsWith('scheme:')) {
    const scheme = id.slice(7);
    S.save.scheme = scheme;
    persist(); audio.sfx('click');
    if (scheme === 'gyro') gyro.request().then((status) => { S.gyroStatus = status; });
    return;
  }
  if (id.startsWith('gyroSens:')) {
    S.gyroSensIdx = Number(id.slice(9));
    gyro.setSensitivity([0.7, 1, 1.45][S.gyroSensIdx]);
    audio.sfx('click');
    return;
  }
  if (id.startsWith('season:')) {
    S.save.season = id.slice(7);
    persist(); refreshJobs(); audio.sfx('click');
    return;
  }
  if (id === 'musicMinus' || id === 'musicPlus') {
    S.save.music = Math.max(0, Math.min(5, S.save.music + (id === 'musicPlus' ? 1 : -1)));
    persist(); applyAudioLevels(); audio.sfx('click');
    return;
  }
  if (id === 'sfxMinus' || id === 'sfxPlus') {
    S.save.sfx = Math.max(0, Math.min(5, S.save.sfx + (id === 'sfxPlus' ? 1 : -1)));
    persist(); applyAudioLevels(); audio.sfx('click');
    return;
  }
  if (id.startsWith('sound:')) {
    S.save.sound = id === 'sound:on';
    persist(); applyAudioLevels(); audio.sfx('click');
    return;
  }
  if (id.startsWith('lang:')) {
    S.save.lang = id.slice(5);
    S.t = makeT(S.save.lang);
    persist(); audio.sfx('click');
    return;
  }
  if (actions[id]) { audio.sfx('click'); actions[id](); }
}

// ---------- pointer dispatch: buttons fire on pointerdown, so the first
// click after any screen change works — nothing waits for a second tap.
const activePointers = new Map(); // pointerId -> zoneId | 'stick' | 'slider'
function onPointer(ev) {
  if (ev.type === 'down') {
    audio.ensure();
    for (let i = ui.buttons.length - 1; i >= 0; i--) {
      const b = ui.buttons[i];
      if (ev.x >= b.x && ev.x <= b.x + b.w && ev.y >= b.y && ev.y <= b.y + b.h) {
        handleButton(b.id);
        return;
      }
    }
    if (S.screen === 'flight' && !S.paused) {
      for (const z of ui.zones) {
        if (ev.x >= z.x && ev.x <= z.x + z.w && ev.y >= z.y && ev.y <= z.y + z.h) {
          activePointers.set(ev.id, z.id);
          if (z.kind === 'stick') moveStick(ev);
          else if (z.kind === 'slider') S.sliderVal = sliderValue(ev.y, z);
          else S.heldZones.add(z.id);
          return;
        }
      }
    }
  } else if (ev.type === 'move') {
    const zid = activePointers.get(ev.id);
    if (!zid) return;
    if (zid === 'stick') moveStick(ev);
    else if (zid === 'slider') {
      const z = ui.zones.find((zz) => zz.id === 'slider');
      if (z) S.sliderVal = sliderValue(ev.y, z);
    }
  } else if (ev.type === 'up' || ev.type === 'cancel') {
    const zid = activePointers.get(ev.id);
    if (zid) {
      S.heldZones.delete(zid);
      if (zid === 'stick') S.stickVec = { x: 0, y: 0 };
      activePointers.delete(ev.id);
    }
  }
}

function moveStick(ev) {
  const z = ui.zones.find((zz) => zz.id === 'stick');
  if (!z) return;
  const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
  S.stickVec = {
    x: Math.max(-1, Math.min(1, (ev.x - cx) / 84)),
    y: Math.max(-1, Math.min(1, (ev.y - cy) / 84)),
  };
}

const keyboard = createKeyboard(() => {
  if (S.screen === 'flight' && S.flight) S.paused = !S.paused;
  else if (S.screen === 'controls' && S.controlsReturn === 'pause') S.screen = 'flight';
});

function toGame(cx, cy, rect) {
  return letterboxPoint(cx, cy, rect.width, rect.height, W, H);
}
attachPointer(canvas, toGame, onPointer);

// ---------- the loop. The sim steps only in an unpaused flight; pause is
// structural, so time spent in pause submenus cannot move the flight.
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.time += dt;
  if (S.screen === 'flight' && S.flight && !S.paused && !S.frozen) {
    const events = stepFlight(S.flight, composeFrame(), dt);
    S.guideKey = guideFor(S.flight);
    audio.engineThrottle(S.flight.throttle);
    for (const e of events) {
      if (e === 'ring') audio.sfx('ring');
      else if (e === 'centre') audio.sfx('centre');
      else if (e === 'liftoff') audio.sfx('liftoff');
      else if (e === 'splash') audio.sfx('splash');
      else if (e === 'lowfuel') audio.sfx('lowfuel');
      else if (e === 'stormhit') audio.sfx('storm');
    }
    if (['landed', 'ditched', 'missed', 'taxied'].includes(S.flight.phase)) finishFlight();
  }
  ui.reset();
  render();
  requestAnimationFrame(frame);
}

function render() {
  g.clearRect(0, 0, W, H);
  switch (S.screen) {
    case 'title': SCR.drawTitle(g, S, ui); break;
    case 'board': SCR.drawBoard(g, S, ui); break;
    case 'hangar': SCR.drawHangar(g, S, ui); break;
    case 'controls': SCR.drawControls(g, S, ui); break;
    case 'challenges': SCR.drawChallenges(g, S, ui); break;
    case 'stats': SCR.drawStats(g, S, ui); break;
    case 'settings': SCR.drawSettings(g, S, ui); break;
    case 'how': SCR.drawHow(g, S, ui); break;
    case 'flight':
      if (S.flight) { drawFlight(g, S, ui); if (S.paused) SCR.drawPause(g, S, ui); }
      break;
    case 'receipt': SCR.drawReceipt(g, S, ui); break;
  }
}

// Screenshot staging: ?shot=<name> freezes a deterministic scene.
const params = new URLSearchParams(location.search);
if (params.get('shot')) {
  S.frozen = true;
  stageShot(S, params.get('shot'), { startFlight, gyro });
}
window.SENJA = S;
window.SENJA_TEST = { startFlight, handleButton, composeFrame, gyro, ui };
requestAnimationFrame(frame);
