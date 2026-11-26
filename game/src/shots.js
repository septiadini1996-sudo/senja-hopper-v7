// shots.js — deterministic staging for the maker's screenshots. Loading
// the game with ?shot=<name> freezes one composed scene (the sim does not
// step) so the captures are real renders of the game's own code, identical
// on every run. The cover is composed to the F5 rule: the ring line passes
// beside the plane, the destination label is fully clear, and the storm
// masses stay at the frame edges.

import { createFlight, specsFor } from './flight.js';
import { genJobs } from './world.js';

function coverJob() {
  return {
    from: 0, to: 1, distance: 2400, pay: 10500, weather: 'breezy',
    customer: 'Ibu Ratna',
    cargo: { en: 'medicine for the clinic — the nurse is counting the hours', id: 'obat untuk klinik — perawatnya menghitung jam' },
    stormCells: [],
    rings: [
      { dist: 528, alt: 175, lat: -28, done: true },
      { dist: 912, alt: 240, lat: 24, done: true },
      { dist: 1340, alt: 240, lat: 30, done: false },
      { dist: 1632, alt: 330, lat: 32, done: false },
      { dist: 1920, alt: 295, lat: -18, done: false },
    ],
  };
}

export function stageShot(S, name) {
  if (name === 'cover') {
    const job = coverJob();
    const f = createFlight(job, specsFor({ engine: 0, tank: 0, hull: 0 }));
    f.phase = 'air';
    f.everAirborne = true;
    f.t = 96; // the timer reads 1:36
    f.dist = 840;
    f.lat = -170; // the next ring hangs up-right of the plane, never on it
    f.altFt = 230;
    f.speedKt = 72;
    f.throttle = 0.85;
    f.bankDeg = 6;
    f.fuel = 78;
    f.ringsHit = 2;
    f.centres = 1;
    S.flight = f;
    S.guideKey = 'guideCruise';
    S.screen = 'flight';
  } else if (name === 'receipt') {
    S.save.day = 4;
    S.save.island = 3;
    S.save.cash = 39773;
    S.save.stamps = ['nusa', 'lombok', 'sumbawa'];
    const job = {
      from: 2, to: 3, distance: 2500, pay: 9273, weather: 'calm',
      customer: 'Ibu Yosepha',
      cargo: { en: 'nutmeg seedlings for the growers\u2019 cooperative', id: 'bibit pala untuk koperasi petani' },
      stormCells: [], rings: [],
    };
    S.receipt = {
      outcome: 'delivered',
      job,
      settlement: {
        grade: 'S', stamp: true,
        lines: [
          { key: 'ticket', amount: 9273 },
          { key: 'rings', n: 5, amount: 7500 },
          { key: 'centre', n: 2, amount: 3000 },
          { key: 'grade', grade: 'S', amount: 15000 },
        ],
        total: 34773,
      },
      rewards: [{ id: 'rings3', amount: 8000 }],
      flightTime: 214,
      touchdown: { softness: 92, centreline: 84, approach: 88, score: 89, grade: 'S' },
      newStamp: true,
      grandTotal: 42773,
      balanceAfter: 39773,
    };
    S.screen = 'receipt';
  } else if (name === 'board') {
    S.save.day = 5;
    S.save.island = 3;
    S.save.cash = 21450;
    S.save.stamps = ['nusa', 'lombok', 'sumbawa'];
    S.jobs = genJobs(5 * 1000 + 3 * 77 + 13 + 5, 3, S.save.season);
    S.screen = 'board';
  } else if (name === 'controls') {
    S.save.scheme = 'keyboard';
    S.gyroStatus = 'active';
    S.screen = 'controls';
  }
}
