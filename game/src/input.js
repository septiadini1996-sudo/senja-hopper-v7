// input.js — one normalized input frame from four control schemes.
// Every scheme answers the same frame {roll, pitch, throttleDelta,
// throttleSet}; the flight model cannot tell them apart, and a test proves
// full deflection means the same thing in each. All pointer work goes
// through Pointer Events with capture, so a mouse drives the touch pad,
// the stick and the slider exactly like a finger does.

import { clamp } from './rng.js';

export const SCHEMES = ['keyboard', 'joystick', 'touch', 'gyro'];

// ---- keyboard: HOLD-based. A held key commands full deflection for as
// long as it is held; nothing steps per tap.
export function keyboardFrame(held) {
  const f = { roll: 0, pitch: 0, throttleDelta: 0, throttleSet: null };
  if (held.has('ArrowLeft') || held.has('KeyA')) f.roll -= 1;
  if (held.has('ArrowRight') || held.has('KeyD')) f.roll += 1;
  if (held.has('ArrowUp') || held.has('KeyW')) f.pitch += 1;
  if (held.has('ArrowDown') || held.has('KeyS')) f.pitch -= 1;
  if (held.has('KeyE')) f.throttleDelta += 1;
  if (held.has('KeyQ')) f.throttleDelta -= 1;
  return f;
}

export function createKeyboard(onPause) {
  const held = new Set();
  const down = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) onPause();
    held.add(e.code);
  };
  const up = (e) => held.delete(e.code);
  const blur = () => held.clear();
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return { held, frame: () => keyboardFrame(held) };
}

// ---- pointer: one dispatcher for buttons and control zones alike.
// Coordinates arrive already mapped into game space by the caller's view.
export function attachPointer(canvas, toGame, handler) {
  const send = (type) => (e) => {
    const rect = canvas.getBoundingClientRect();
    const p = toGame(e.clientX - rect.left, e.clientY - rect.top, rect);
    handler({ type, x: p.x, y: p.y, id: e.pointerId, pointerType: e.pointerType });
  };
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* headless */ }
    send('down')(e);
  });
  canvas.addEventListener('pointermove', send('move'));
  canvas.addEventListener('pointerup', send('up'));
  canvas.addEventListener('pointercancel', send('cancel'));
}

// The on-screen control geometry for a scheme, in game space. The render
// layer draws exactly these rects and the hit tests use exactly these
// rects, and a node test proves none of them covers the dial cluster, the
// RINGS readout or the altitude ribbon.
export function controlZones(scheme, W, H) {
  const zones = [];
  if (scheme === 'touch' || scheme === 'gyro') {
    zones.push({ id: 'padLeft', x: 28, y: H - 328, w: 100, h: 300, kind: 'roll', value: -1 });
    zones.push({ id: 'padRight', x: 228, y: H - 328, w: 100, h: 300, kind: 'roll', value: 1 });
    zones.push({ id: 'padUp', x: 128, y: H - 328, w: 100, h: 150, kind: 'pitch', value: 1 });
    zones.push({ id: 'padDown', x: 128, y: H - 178, w: 100, h: 150, kind: 'pitch', value: -1 });
    zones.push({ id: 'thrPlus', x: W - 140, y: H - 250, w: 112, h: 110, kind: 'thr', value: 1 });
    zones.push({ id: 'thrMinus', x: W - 140, y: H - 128, w: 112, h: 110, kind: 'thr', value: -1 });
  }
  if (scheme === 'joystick') {
    zones.push({ id: 'stick', x: 52, y: H - 292, w: 236, h: 236, kind: 'stick' });
    zones.push({ id: 'slider', x: W - 168, y: 168, w: 76, h: 372, kind: 'slider' });
  }
  return zones;
}

// HUD keep-out areas the control zones must never cover.
export function hudKeepOuts(W, H) {
  return [
    { id: 'dials', x: W / 2 - 232, y: H - 172, w: 464, h: 156 },
    { id: 'rings', x: 14, y: 84, w: 190, h: 56 },
    { id: 'ribbon', x: W - 62, y: 148, w: 48, h: 292 },
  ];
}

export function stickFrame(dx, dy, radius) {
  return {
    roll: clamp(dx / radius, -1, 1),
    pitch: clamp(-dy / radius, -1, 1),
    throttleDelta: 0, throttleSet: null,
  };
}

export function sliderValue(y, zone) {
  return clamp(1 - (y - zone.y) / zone.h, 0, 1);
}

// ---- gyro: deviceorientation against a calibrated neutral pose.
export function gyroFrame(beta, gamma, neutral, sens) {
  if (beta === null || gamma === null || !neutral) return { roll: 0, pitch: 0, throttleDelta: 0, throttleSet: null };
  return {
    roll: clamp(((gamma - neutral.gamma) / 22) * sens, -1, 1),
    pitch: clamp((-(beta - neutral.beta) / 22) * sens, -1, 1),
    throttleDelta: 0, throttleSet: null,
  };
}

export function createGyro() {
  const state = {
    status: 'idle', // idle | active | denied | unsupported | calibrated
    beta: null, gamma: null, neutral: null, sens: 1,
    frame() { return gyroFrame(state.beta, state.gamma, state.neutral, state.sens); },
    calibrate() {
      if (state.beta !== null) { state.neutral = { beta: state.beta, gamma: state.gamma }; state.status = 'calibrated'; }
    },
    setSensitivity(mult) { state.sens = mult; },
  };
  const onOrient = (e) => { state.beta = e.beta; state.gamma = e.gamma; };
  // The permission request is the FIRST synchronous statement of the tap
  // handler that calls this — iOS only grants it inside the gesture.
  state.request = function request() {
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) { state.status = 'unsupported'; return Promise.resolve(state.status); }
    const begin = () => {
      window.addEventListener('deviceorientation', onOrient);
      state.status = state.neutral ? 'calibrated' : 'active';
      if (!state.neutral) state.neutral = { beta: 45, gamma: 0 };
      return state.status;
    };
    if (typeof DOE.requestPermission === 'function') {
      return DOE.requestPermission()
        .then((res) => { state.status = res === 'granted' ? begin() : 'denied'; return state.status; })
        .catch(() => { state.status = 'denied'; return state.status; });
    }
    return Promise.resolve(begin());
  };
  return state;
}

// Map a point inside the canvas element's CSS box into game space. The
// canvas is letterboxed by CSS, so its bounding rect already is the game
// area at any window shape — a tap at 4:3 lands where it should.
export function letterboxPoint(cx, cy, rectW, rectH, W, H) {
  return { x: (cx / rectW) * W, y: (cy / rectH) * H };
}

export function isTouchDevice() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
}
