// flight.js — the flight model and the money. Pure logic, no DOM: the node
// test suite flies this file directly, and the browser game steps the same
// code. Pace is true: distance advanced is speed × time, nothing else.

import { clamp } from './rng.js';

export const KT_MS = 0.514444; // one knot in metres per second
export const ROTATE_KT = 55;    // she lifts off past this speed with pitch held
export const RING_RADIUS_M = 46;
export const RING_CENTRE_M = 18;
export const STRIP_LEN_M = 280; // the landing strip is the last stretch of a leg
export const OVERSHOOT_M = 160; // fly this far past the strip and it is missed

export const GRADE_BONUS = { S: 15000, A: 8000, B: 4000, C: 1500, D: 0 };
export const RING_PAY = 1500;
export const CENTRE_PAY = 1500;
export const TAXI_FEE = 400;
export const SALVAGE_FEE = 600;

const BASE = { maxSpeedKt: 84, accel: 0.55, climbFps: 16.5, fuelCapacity: 100, stormWear: 1 };
const PER_LEVEL = { maxSpeedKt: 3, accel: 0.07, climbFps: 1.6, fuelCapacity: 22, stormWear: -0.16 };

export function specsFor(upgrades) {
  const s = { ...BASE };
  s.maxSpeedKt += PER_LEVEL.maxSpeedKt * upgrades.engine;
  s.accel += PER_LEVEL.accel * upgrades.engine;
  s.climbFps += PER_LEVEL.climbFps * upgrades.engine;
  s.fuelCapacity += PER_LEVEL.fuelCapacity * upgrades.tank;
  s.stormWear += PER_LEVEL.stormWear * upgrades.hull;
  return s;
}

export const WEATHERS = {
  calm: { fuelBurn: 1.0, gust: 0 },
  breezy: { fuelBurn: 1.08, gust: 0.55 },
  stormy: { fuelBurn: 1.18, gust: 1.0 },
};

export function createFlight(job, specs) {
  // The flight owns its copy of the job: rings resolve as they are crossed,
  // and the board's ticket must never be mutated by flying it.
  const own = { ...job, rings: job.rings.map((r) => ({ ...r })), stormCells: (job.stormCells || []).map((c) => ({ ...c })) };
  return {
    job: own, specs,
    phase: 'water', // water | air | landed | ditched | missed | taxied
    t: 0, dist: 0, lat: 0, altFt: 0, vsFps: 0,
    speedKt: 0, throttle: 0, bankDeg: 0, pitchDeg: 0, headingDeg: 90,
    fuel: specs.fuelCapacity, hull: 100,
    ringsHit: 0, centres: 0, everAirborne: false,
    lowFuelWarned: false, stormWarned: false, inStorm: false,
    touchdown: null, // {softness, centreline, approach, score, grade}
  };
}

function insideStorm(f, cells) {
  for (const c of cells) if (f.dist >= c.from && f.dist <= c.to && f.altFt < 340) return true;
  return false;
}

// Grade a touchdown from the three landing numbers, each 0..100.
export function gradeLanding(vsFps, latM, speedKt) {
  const softness = clamp(100 - (Math.abs(vsFps) - 2.2) * 10.5, 0, 100);
  const centreline = clamp(100 - Math.max(0, Math.abs(latM) - 6) * 1.25, 0, 100);
  const tooSlow = Math.max(0, 42 - speedKt) * 3.2;
  const tooFast = Math.max(0, speedKt - 68) * 3.0;
  const approach = clamp(100 - tooSlow - tooFast, 0, 100);
  const score = softness * 0.45 + centreline * 0.3 + approach * 0.25;
  const grade = score >= 88 ? 'S' : score >= 74 ? 'A' : score >= 58 ? 'B' : score >= 42 ? 'C' : 'D';
  return { softness, centreline, approach, score, grade };
}

// Advance the flight by dt seconds. `input` is the normalized frame every
// control scheme produces: {roll: -1..1, pitch: -1..1 (positive = climb),
// throttleDelta: -1..1, throttleSet: 0..1|null}. Returns event strings.
export function stepFlight(f, input, dt) {
  const events = [];
  if (f.phase === 'landed' || f.phase === 'ditched' || f.phase === 'missed' || f.phase === 'taxied') return events;
  const step = Math.min(dt, 0.05);
  const forces = WEATHERS[f.job.weather] || WEATHERS.calm;
  f.t += step;

  // Throttle: a set value wins; otherwise the delta walks it.
  if (typeof input.throttleSet === 'number') f.throttle = clamp(input.throttleSet, 0, 1);
  else if (input.throttleDelta) f.throttle = clamp(f.throttle + input.throttleDelta * step * 0.7, 0, 1);

  // Attitude walks toward the commanded values at every speed: holding a key
  // or a pad pitches her continuously, the same for every scheme.
  const targetBank = clamp(input.roll, -1, 1) * 38;
  const targetPitch = clamp(input.pitch, -1, 1) * 14;
  f.bankDeg += (targetBank - f.bankDeg) * Math.min(1, step * 5);
  f.pitchDeg += (targetPitch - f.pitchDeg) * Math.min(1, step * 4.5);

  const hasFuel = f.fuel > 0;
  const power = hasFuel ? f.throttle : 0;

  // Speed walks toward what the throttle asks, slower on the water.
  const targetSpeed = power * f.specs.maxSpeedKt;
  const rate = f.phase === 'water' ? f.specs.accel * 0.62 : f.specs.accel * 1.5;
  f.speedKt += (targetSpeed - f.speedKt) * Math.min(1, step * rate);
  if (f.phase === 'water') f.speedKt = Math.max(0, f.speedKt - step * 1.15); // water drag

  if (hasFuel) {
    f.fuel = Math.max(0, f.fuel - step * (0.16 + power * 0.55) * forces.fuelBurn);
    if (f.fuel < f.specs.fuelCapacity * 0.22 && !f.lowFuelWarned) { f.lowFuelWarned = true; events.push('lowfuel'); }
  }

  const ms = f.speedKt * KT_MS;
  const prevDist = f.dist;
  f.dist += ms * step;

  // Lateral drift from bank, plus a gust push inside storm cells.
  f.inStorm = insideStorm(f, f.job.stormCells || []);
  const gust = f.inStorm ? Math.sin(f.t * 2.3) * 9 * forces.gust : 0;
  f.lat = clamp(f.lat + (f.bankDeg * 0.055 * (f.speedKt / 60) + gust * 0.14) * ms * step * 0.06, -420, 420);
  f.headingDeg = 90 + f.bankDeg * 0.55;

  if (f.inStorm && f.phase === 'air') {
    const wear = step * 2.6 * f.specs.stormWear;
    f.hull = Math.max(0, f.hull - wear);
    if (!f.stormWarned) { f.stormWarned = true; events.push('stormhit'); }
    if (f.hull <= 0) { f.phase = 'ditched'; events.push('ditched'); return events; }
  }

  const stripStart = f.job.distance - STRIP_LEN_M;

  if (f.phase === 'water') {
    f.altFt = 0; f.vsFps = 0;
    if (f.speedKt >= ROTATE_KT && input.pitch > 0.25) {
      f.phase = 'air'; f.everAirborne = true; events.push('liftoff');
    }
  }

  if (f.phase === 'air') {
    // Vertical speed: pitch authority scaled by airflow, minus the sink of a
    // slow wing. Full throttle at cruise she climbs ~15 ft/s, so 250 ft is
    // there well inside the first third of any leg.
    const airflow = clamp(f.speedKt / 64, 0, 1.15);
    let vs = input.pitch * f.specs.climbFps * airflow;
    if (f.speedKt < 42) vs -= (42 - f.speedKt) * 0.32;
    if (!hasFuel) vs -= 6;
    f.vsFps = vs;
    f.altFt = Math.max(0, f.altFt + vs * step);
    if (f.altFt <= 0) {
      if (f.dist >= stripStart) {
        f.phase = 'landed';
        f.touchdown = gradeLanding(vs, f.lat, f.speedKt);
        events.push('landed');
        return events;
      }
      f.phase = 'water'; // splashed back down short of the strip
      events.push('splash');
    }
  }

  // Rings resolve as their distance is crossed, hit or missed for good.
  for (const ring of f.job.rings) {
    if (ring.done || prevDist >= ring.dist || f.dist < ring.dist) continue;
    ring.done = true;
    if (Math.abs(f.lat - ring.lat) <= RING_RADIUS_M && Math.abs(f.altFt - ring.alt) <= RING_RADIUS_M) {
      const centre = Math.abs(f.lat - ring.lat) <= RING_CENTRE_M && Math.abs(f.altFt - ring.alt) <= RING_CENTRE_M;
      f.ringsHit += 1;
      if (centre) f.centres += 1;
      events.push(centre ? 'centre' : 'ring');
    }
  }

  // Endings that happen by distance.
  if (f.phase === 'water' && f.dist >= f.job.distance) {
    f.phase = f.everAirborne ? 'ditched' : 'taxied';
    events.push(f.phase);
  } else if (f.phase === 'air' && f.dist > f.job.distance + OVERSHOOT_M) {
    f.phase = 'missed';
    events.push('missed');
  } else if (!hasFuel && f.phase === 'water' && f.speedKt < 2 && f.dist < stripStart) {
    f.phase = 'ditched';
    events.push('ditched');
  }
  return events;
}

// Which guidance line the HUD shows for the current state of the flight.
export function guideFor(f) {
  if (f.phase === 'water') return f.speedKt >= ROTATE_KT ? 'guidePullUp' : 'guideThrottle';
  if (f.phase !== 'air') return 'guideCruise';
  const stripStart = f.job.distance - STRIP_LEN_M;
  if (f.dist > stripStart - 500) return f.speedKt > 74 ? 'guideTooFast' : 'guideDescend';
  if (f.altFt < 200) return 'guideClimb';
  return 'guideCruise';
}

// The money for a finished flight. outcome: delivered | taxied | missed | ditched.
export function settle(job, f, outcome) {
  if (outcome === 'delivered') {
    const grade = f.touchdown ? f.touchdown.grade : 'D';
    const lines = [{ key: 'ticket', amount: job.pay }];
    if (f.ringsHit > 0) lines.push({ key: 'rings', n: f.ringsHit, amount: f.ringsHit * RING_PAY });
    if (f.centres > 0) lines.push({ key: 'centre', n: f.centres, amount: f.centres * CENTRE_PAY });
    if (GRADE_BONUS[grade] > 0) lines.push({ key: 'grade', grade, amount: GRADE_BONUS[grade] });
    return { lines, total: lines.reduce((a, l) => a + l.amount, 0), grade, stamp: true };
  }
  if (outcome === 'taxied') return { lines: [{ key: 'harbour', amount: TAXI_FEE }], total: TAXI_FEE, grade: null, stamp: false };
  if (outcome === 'ditched') return { lines: [{ key: 'salvage', amount: SALVAGE_FEE }], total: SALVAGE_FEE, grade: null, stamp: false };
  return { lines: [], total: 0, grade: null, stamp: false }; // missed
}

export function outcomeOf(f) {
  if (f.phase === 'landed') return 'delivered';
  if (f.phase === 'taxied') return 'taxied';
  if (f.phase === 'missed') return 'missed';
  return 'ditched';
}

export function fmtKt(speedKt) {
  return String(Math.round(speedKt));
}
