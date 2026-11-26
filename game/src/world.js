// world.js — the archipelago, its people, the morning board's tickets, the
// campaign save and the challenges. Pure logic: the browser keeps the save
// in localStorage, the tests keep it in memory, both use these functions.

import { makeRng, randRange, pick, clamp } from './rng.js';

export const ISLANDS = [
  { id: 'bali', name: 'Bali', short: 'BA' },
  { id: 'nusa', name: 'Nusa Penida', short: 'NU' },
  { id: 'lombok', name: 'Lombok', short: 'LO' },
  { id: 'sumbawa', name: 'Sumbawa', short: 'SU' },
  { id: 'flores', name: 'Flores', short: 'FL' },
  { id: 'sulawesi', name: 'Sulawesi', short: 'SL' },
  { id: 'maluku', name: 'Maluku', short: 'MA' },
  { id: 'papua', name: 'Papua', short: 'PA' },
];

// Metres of sea between one island and the next — at a 75 kt cruise these
// legs run 60 to 85 seconds, takeoff run included.
export const LEG_M = [2400, 2650, 2500, 2750, 2900, 2800, 3000];
export const LOCAL_HOP_M = 1500;

const CUSTOMERS = [
  { name: 'Ibu Ratna', cargo: { en: 'medicine for the clinic — the nurse is counting the hours', id: 'obat untuk klinik — perawatnya menghitung jam' } },
  { name: 'Pak Bram', cargo: { en: 'film reels for the harbour cinema night', id: 'rol film untuk malam bioskop pelabuhan' } },
  { name: 'Bli Wayan', cargo: { en: 'propeller bolts for the harbour ferry — her crew waits on the dock', id: 'baut baling-baling untuk feri pelabuhan — krunya menunggu di dermaga' } },
  { name: 'Pak Dominggus', cargo: { en: 'radio batteries for the lighthouse keeper', id: 'baterai radio untuk penjaga mercusuar' } },
  { name: 'Ibu Yosepha', cargo: { en: 'nutmeg seedlings for the growers\u2019 cooperative', id: 'bibit pala untuk koperasi petani' } },
  { name: 'Pak Haji Umar', cargo: { en: 'prayer books for the island school', id: 'buku doa untuk sekolah pulau' } },
  { name: 'Ibu Sari', cargo: { en: 'wedding cloth with gold thread — the ceremony is Sunday', id: 'kain pernikahan benang emas — resepsinya hari Minggu' } },
  { name: 'Pak Leo', cargo: { en: 'a spare anchor chain for the fishing fleet', id: 'rantai jangkar cadangan untuk armada nelayan' } },
  { name: 'Ibu Nona', cargo: { en: 'letters home, a whole sack of them', id: 'surat untuk keluarga, satu karung penuh' } },
  { name: 'Pak Frans', cargo: { en: 'violin strings for the church band', id: 'senar biola untuk band gereja' } },
];

export const UPGRADES = [
  { id: 'engine', prices: [9000, 20000, 38000] },
  { id: 'tank', prices: [7000, 16000, 30000] },
  { id: 'hull', prices: [8000, 18000, 34000] },
];

export const CHALLENGES = [
  { id: 'rings3', reward: 8000 },
  { id: 'gradeS', reward: 12000 },
  { id: 'islands3', reward: 10000 },
  { id: 'rings25', reward: 15000 },
  { id: 'earn50', reward: 10000 },
];

const WEATHER_ODDS = {
  calm: ['calm', 'calm', 'calm', 'breezy'],
  breezy: ['calm', 'breezy', 'breezy', 'stormy'],
  stormy: ['breezy', 'stormy', 'stormy', 'stormy'],
};

// The ring line hangs on the climb path: out of the water, up to a cruise
// height, then a gentle settle toward the strip. Lat offsets stay small so
// a keyboard pilot holding a steady bank can thread them.
const RING_FRACS = [0.22, 0.38, 0.52, 0.66, 0.78];
const RING_ALTS = [170, 235, 300, 320, 240];
const RING_LATS = [-28, 24, -14, 32, -18];

function makeJob(rng, fromIdx, toIdx, distance, season) {
  const weather = pick(rng, WEATHER_ODDS[season] || WEATHER_ODDS.breezy);
  const rings = RING_FRACS.map((frac, i) => {
    const dist = Math.round(distance * frac);
    // Never hang a ring above the climb envelope: what a plane that lifts
    // off at ~140 m and climbs flat-out can actually have reached by then.
    const cap = 30 + Math.max(0, dist - 140) * 0.36;
    return {
      dist,
      alt: Math.round(Math.min(RING_ALTS[i] + randRange(rng, -22, 22), cap)),
      lat: Math.round(RING_LATS[i] + randRange(rng, -10, 10)),
      done: false,
    };
  });
  const stormCells = [];
  if (weather === 'stormy') {
    const from = Math.round(distance * randRange(rng, 0.42, 0.5));
    stormCells.push({ from, to: from + Math.round(distance * 0.18) });
  }
  const customer = pick(rng, CUSTOMERS);
  return {
    from: fromIdx, to: toIdx, distance,
    pay: Math.round(5200 + distance * 2.2 + randRange(rng, -600, 900)),
    weather, rings, stormCells,
    customer: customer.name, cargo: customer.cargo,
  };
}

// Three tickets for the morning board at the island the pilot wakes on.
export function genJobs(seed, islandIdx, season) {
  const rng = makeRng(seed);
  const jobs = [];
  // At the end of the chain the morning run flies back the way she came.
  const next = islandIdx >= ISLANDS.length - 1 ? islandIdx - 1 : islandIdx + 1;
  const legTo = (i) => {
    let d = 0;
    for (let k = Math.min(islandIdx, i); k < Math.max(islandIdx, i); k++) d += LEG_M[k];
    return d;
  };
  jobs.push(makeJob(rng, islandIdx, next, legTo(next), season));
  // A second ticket on the same crossing — different customer, weather and
  // ring line — so every leg stays inside the 60–85 second design.
  jobs.push(makeJob(rng, islandIdx, next, legTo(next), season));
  jobs.push(makeJob(rng, islandIdx, islandIdx, LOCAL_HOP_M, season));
  return jobs;
}

export function defaultSave() {
  return {
    cash: 500, day: 1, island: 0, stamps: [],
    upgrades: { engine: 0, tank: 0, hull: 0 },
    scheme: null, lang: 'en', music: 3, sfx: 4, sound: true,
    season: 'breezy', gyroSens: 1,
    stats: { flights: 0, deliveries: 0, rings: 0, bestGrade: null, earned: 0 },
    challengesDone: [],
  };
}

export function serializeSave(save) {
  return JSON.stringify(save);
}

export function parseSave(text) {
  try {
    const raw = JSON.parse(text);
    const base = defaultSave();
    if (!raw || typeof raw !== 'object') return base;
    const out = { ...base, ...raw };
    out.upgrades = { ...base.upgrades, ...(raw.upgrades || {}) };
    out.stats = { ...base.stats, ...(raw.stats || {}) };
    out.stamps = Array.isArray(raw.stamps) ? raw.stamps.filter((s) => ISLANDS.some((i) => i.id === s)) : [];
    out.challengesDone = Array.isArray(raw.challengesDone) ? raw.challengesDone.filter((c) => CHALLENGES.some((x) => x.id === c)) : [];
    out.island = clamp(Math.floor(raw.island || 0), 0, ISLANDS.length - 1);
    out.cash = Math.max(0, Math.floor(raw.cash || 0));
    out.day = Math.max(1, Math.floor(raw.day || 1));
    return out;
  } catch {
    return defaultSave();
  }
}

const GRADE_RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };

// Fold a finished flight into the save. Quitting mid-flight never calls
// this, which is exactly why quitting can never erase progress.
export function applyResult(save, job, outcome, settlement, flight) {
  const next = parseSave(serializeSave(save));
  next.cash += settlement.total;
  next.day += 1;
  next.stats.flights += 1;
  next.stats.rings += flight.ringsHit;
  if (outcome === 'delivered') {
    next.stats.deliveries += 1;
    next.stats.earned += settlement.total;
    if (settlement.grade && (!next.stats.bestGrade || GRADE_RANK[settlement.grade] > GRADE_RANK[next.stats.bestGrade])) {
      next.stats.bestGrade = settlement.grade;
    }
    const dest = ISLANDS[job.to].id;
    if (!next.stamps.includes(dest)) next.stamps.push(dest);
    next.island = job.to;
  }
  const rewards = [];
  for (const ch of CHALLENGES) {
    if (next.challengesDone.includes(ch.id)) continue;
    let met = false;
    if (ch.id === 'rings3') met = outcome === 'delivered' && flight.ringsHit >= 3;
    if (ch.id === 'gradeS') met = outcome === 'delivered' && settlement.grade === 'S';
    if (ch.id === 'islands3') met = next.stamps.length >= 3;
    if (ch.id === 'rings25') met = next.stats.rings >= 25;
    if (ch.id === 'earn50') met = next.stats.earned >= 50000;
    if (met) {
      next.challengesDone.push(ch.id);
      next.cash += ch.reward;
      rewards.push({ id: ch.id, amount: ch.reward });
    }
  }
  return { save: next, rewards };
}
