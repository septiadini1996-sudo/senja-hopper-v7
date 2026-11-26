// screens.js — every menu and paper screen: title, morning board, hangar,
// controls, challenges, pilot stats, settings, how to play, the pause
// overlay and the delivery receipt. Buttons are drawn and registered
// through the same ui object, so what you see is exactly what is tappable.

import { W, H, PAL, rr, text, wrapLines, drawSky, drawPlane } from './render.js';
import { ISLANDS, UPGRADES, CHALLENGES } from './world.js';
import { fmtRp, fmtTime } from './strings.js';

function btn(g, ui, id, x, y, w, h, label, opts = {}) {
  ui.button(id, x, y, w, h, (b) => {
    const primary = opts.primary;
    const disabled = opts.disabled;
    g.fillStyle = disabled ? 'rgba(90,70,50,0.75)' : primary ? '#c93a2e' : 'rgba(42,26,12,0.9)';
    rr(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.strokeStyle = disabled ? 'rgba(255,255,255,0.25)' : PAL.cardEdge; g.lineWidth = 2; g.stroke();
    text(g, label, b.x + b.w / 2, b.y + b.h / 2 + 1, opts.size || 20, disabled ? '#cbb79a' : '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
  }, opts);
}

function backBtn(g, ui, S) {
  btn(g, ui, 'back', 24, 18, 128, 52, S.t('back'));
}

function screenTitle(g, S, title) {
  text(g, title, W / 2, 52, 42, PAL.dark, 'center', 800);
}

export function drawTitle(g, S, ui) {
  drawSky(g, S.time * 0.25);
  text(g, S.t('gameTitle'), W / 2, 56, 56, PAL.dark, 'center', 800);
  text(g, S.t('gameSub'), W / 2, 102, 19, '#5a3a16', 'center', 700, 'system-ui, sans-serif');
  // the animated plane keeps to its own band: below the words, above the
  // buttons, always inside the frame
  const px = W / 2 + Math.sin(S.time * 0.35) * 320;
  const py = 208 + Math.sin(S.time * 0.9) * 20;
  drawPlane(g, px, py, 0.95, Math.sin(S.time * 0.35 + 0.6) * 22, S.time * 9);
  const t = S.t;
  const rows = [330, 402, 474, 546, 618];
  btn(g, ui, 'newGame', 170, rows[0], 420, 58, t('newGame'), { primary: true, size: 23 });
  if (S.hasProgress) btn(g, ui, 'continue', 170, rows[1], 420, 58, t('continueBtn'), { size: 21 });
  btn(g, ui, 'gotoBoard', 170, rows[2], 420, 58, t('morningBoard'));
  btn(g, ui, 'gotoHangar', 170, rows[3], 420, 58, t('hangar'));
  btn(g, ui, 'gotoControls', 170, rows[4], 420, 58, t('controls'));
  btn(g, ui, 'gotoChallenges', 690, rows[0], 420, 58, t('challenges'));
  btn(g, ui, 'gotoStats', 690, rows[1], 420, 58, t('pilotStats'));
  btn(g, ui, 'gotoSettings', 690, rows[2], 420, 58, t('settings'));
  btn(g, ui, 'gotoHow', 690, rows[3], 420, 58, t('howToPlay'));
  // bottom strip: scheme chip left, objective centre, day and cash right
  g.fillStyle = 'rgba(42,26,12,0.88)';
  rr(g, 16, 664, 300, 42, 10); g.fill();
  text(g, t('controlsChip', { scheme: t('scheme' + cap(S.save.scheme)) }), 30, 686, 16, '#ffd98a', 'left', 700, 'system-ui, sans-serif');
  const nextIsland = ISLANDS[Math.min(S.save.island + 1, ISLANDS.length - 1)];
  text(g, t('nextObjective', { island: nextIsland.name }), W / 2, 686, 18, PAL.dark, 'center', 800, 'system-ui, sans-serif');
  text(g, t('dayAt', { day: S.save.day, island: ISLANDS[S.save.island].name }) + ' · ' + fmtRp(S.save.cash), W - 30, 686, 17, PAL.dark, 'right', 700, 'system-ui, sans-serif');
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

export function drawBoard(g, S, ui) {
  drawSky(g, 3);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('boardTitle'));
  text(g, S.t('boardSub'), W / 2, 94, 18, '#5a3a16', 'center', 400);
  const t = S.t;
  S.jobs.forEach((job, i) => {
    const x = 40 + i * 413, y = 128, w = 374, h = 396;
    g.fillStyle = 'rgba(255,246,227,0.96)';
    rr(g, x, y, w, h, 16); g.fill();
    g.strokeStyle = '#b3543f'; g.lineWidth = 2.5; g.stroke();
    text(g, ISLANDS[job.from].name + ' → ' + ISLANDS[job.to].name, x + 24, y + 38, 26, PAL.ink, 'left', 800);
    const cargo = wrapLines(g, job.customer + ' · ' + job.cargo[S.save.lang], 16, w - 48);
    cargo.slice(0, 3).forEach((line, k) => text(g, line, x + 24, y + 76 + k * 22, 16, '#6a4a22', 'left', 400));
    const rows = [
      [t('pay'), fmtRp(job.pay)],
      [t('distance'), (job.distance / 1000).toFixed(1) + ' KM'],
      [t('ringsLabel'), String(job.rings.length)],
      [t('weatherLabel'), t(job.weather)],
    ];
    rows.forEach(([k, v], r) => {
      const ry = y + 168 + r * 42;
      text(g, k, x + 24, ry, 15, '#8a6a34', 'left', 700, 'system-ui, sans-serif');
      text(g, v, x + w - 24, ry, 19, PAL.ink, 'right', 800, 'system-ui, sans-serif');
    });
    if (S.save.stamps.includes(ISLANDS[job.to].id)) {
      text(g, t('flyAgainNote'), x + w / 2, y + 344, 14, '#8a6a34', 'center', 400);
    }
    btn(g, ui, 'fly:' + i, x + 22, y + h - 66, w - 44, 52, t('flyTicket'), { primary: true, size: 19 });
  });
  // route stamps strip
  const sy = 552;
  g.fillStyle = 'rgba(255,246,227,0.92)';
  rr(g, 40, sy, 1200, 128, 16); g.fill();
  text(g, S.t('routeStamps'), 64, sy + 26, 15, '#8a6a34', 'left', 800, 'system-ui, sans-serif');
  ISLANDS.forEach((isl, i) => {
    const cx = 120 + i * 146, cy = sy + 68;
    const earned = S.save.stamps.includes(isl.id);
    g.fillStyle = earned ? '#ffc53d' : 'rgba(120,110,95,0.25)';
    g.beginPath(); g.arc(cx, cy, 27, 0, Math.PI * 2); g.fill();
    g.strokeStyle = earned ? '#b3543f' : 'rgba(90,80,70,0.5)'; g.lineWidth = 2.5; g.stroke();
    text(g, isl.short, cx, cy + 1, 17, earned ? '#7a2d12' : 'rgba(70,60,50,0.6)', 'center', 800, 'system-ui, sans-serif');
    text(g, isl.name, cx, cy + 44, 13, '#6a4a22', 'center', 600, 'system-ui, sans-serif');
  });
}

export function drawHangar(g, S, ui) {
  drawSky(g, 7);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('hangarTitle'));
  const t = S.t;
  g.fillStyle = 'rgba(42,26,12,0.9)';
  rr(g, W - 330, 18, 306, 52, 12); g.fill();
  text(g, t('balance') + '  ' + fmtRp(S.save.cash), W - 177, 45, 21, '#ffd98a', 'center', 800, 'system-ui, sans-serif');
  const names = { engine: t('engine'), tank: t('fuelTank'), hull: t('hull') };
  const descs = { engine: t('engineDesc'), tank: t('fuelTankDesc'), hull: t('hullDesc') };
  UPGRADES.forEach((up, i) => {
    const x = 40 + i * 413, y = 150, w = 374, h = 330;
    const lvl = S.save.upgrades[up.id];
    g.fillStyle = 'rgba(255,246,227,0.96)';
    rr(g, x, y, w, h, 16); g.fill();
    g.strokeStyle = '#b3543f'; g.lineWidth = 2.5; g.stroke();
    text(g, names[up.id], x + 24, y + 40, 25, PAL.ink, 'left', 800);
    wrapLines(g, descs[up.id], 16, w - 48).slice(0, 3).forEach((line, k) =>
      text(g, line, x + 24, y + 78 + k * 22, 16, '#6a4a22', 'left', 400));
    for (let p = 0; p < 3; p++) {
      g.fillStyle = p < lvl ? '#ffc53d' : 'rgba(120,110,95,0.3)';
      g.beginPath(); g.arc(x + 40 + p * 36, y + 168, 13, 0, Math.PI * 2); g.fill();
    }
    text(g, t('level', { n: lvl }), x + 160, y + 169, 17, PAL.ink, 'left', 700, 'system-ui, sans-serif');
    if (lvl >= 3) {
      text(g, t('maxed'), x + w / 2, y + 262, 20, '#8a6a34', 'center', 800, 'system-ui, sans-serif');
    } else {
      const price = up.prices[lvl];
      const afford = S.save.cash >= price;
      text(g, fmtRp(price), x + w / 2, y + 226, 22, PAL.ink, 'center', 800, 'system-ui, sans-serif');
      btn(g, ui, 'buy:' + up.id, x + 22, y + h - 66, w - 44, 52,
        afford ? t('upgrade') : t('notEnough'), { primary: afford, disabled: !afford, size: 19 });
    }
  });
}

const SCHEME_KEYS = ['keyboard', 'joystick', 'touch', 'gyro'];

export function drawControls(g, S, ui) {
  drawSky(g, 11);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('controlsTitle'));
  text(g, S.t('controlsSub'), W / 2, 94, 18, '#5a3a16', 'center', 400);
  const t = S.t;
  SCHEME_KEYS.forEach((scheme, i) => {
    const x = 24 + i * 314, y = 126, w = 290, h = 500;
    const active = S.save.scheme === scheme;
    g.fillStyle = active ? 'rgba(122,45,18,0.96)' : 'rgba(74,44,20,0.94)';
    rr(g, x, y, w, h, 16); g.fill();
    g.strokeStyle = PAL.cardEdge; g.lineWidth = 2; g.stroke();
    text(g, t('scheme' + cap(scheme)), x + w / 2, y + 36, 24, '#ffc53d', 'center', 800, 'system-ui, sans-serif');
    const desc = wrapLines(g, t(scheme + 'Desc'), 15, w - 36);
    desc.slice(0, 6).forEach((line, k) => text(g, line, x + 18, y + 74 + k * 20, 15, '#ffe9c4', 'left', 400));
    drawSchemeIcon(g, scheme, x + w / 2, y + 218);
    let by = y + 292;
    if (scheme === 'gyro') {
      by = y + 280;
      text(g, gyroStatusText(S), x + w / 2, by + 8, 13.5, '#ffd98a', 'center', 700, 'system-ui, sans-serif');
      btn(g, ui, 'gyroEnable', x + 18, by + 20, w - 36, 38, t('gyroTapEnable'), { size: 14 });
      const sensLabels = [t('calm'), 'STD', 'HOT'];
      sensLabels.forEach((lab, k) => {
        btn(g, ui, 'gyroSens:' + k, x + 18 + k * 86, by + 64, 80, 34, lab,
          { primary: S.gyroSensIdx === k, size: 13 });
      });
      btn(g, ui, 'gyroCal', x + 18, by + 104, w - 36, 38, t('calibrate'), { size: 14 });
      by += 150;
    }
    if (scheme === 'keyboard' && S.touchDevice) {
      wrapLines(g, t('keyboardNoteTouch'), 13, w - 36).forEach((line, k) =>
        text(g, line, x + 18, by + 10 + k * 17, 13, '#ffd98a', 'left', 700, 'system-ui, sans-serif'));
    }
    btn(g, ui, 'scheme:' + scheme, x + 18, y + h - 62, w - 36, 48,
      active ? t('inUse') : t('useThis'), { primary: active, disabled: active, size: 17 });
  });
}

function gyroStatusText(S) {
  const t = S.t;
  switch (S.gyroStatus) {
    case 'active': return t('gyroActive');
    case 'denied': return t('gyroDenied');
    case 'unsupported': return t('gyroUnsupported');
    case 'calibrated': return t('gyroCalibrated');
    default: return '';
  }
}

function drawSchemeIcon(g, scheme, cx, cy) {
  g.strokeStyle = '#ffe9c4'; g.lineWidth = 3;
  g.fillStyle = 'rgba(255,233,196,0.15)';
  if (scheme === 'keyboard') {
    for (const [dx, dy] of [[-38, -16], [0, -16], [38, -16], [0, 20]]) { rr(g, cx + dx - 16, cy + dy - 14, 32, 28, 6); g.fill(); g.stroke(); }
    text(g, '▲', cx, cy - 15, 14, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
    text(g, '▼', cx, cy + 21, 14, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
  } else if (scheme === 'joystick') {
    g.beginPath(); g.ellipse(cx, cy + 22, 52, 14, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx, cy + 20); g.lineTo(cx + 16, cy - 22); g.stroke();
    g.fillStyle = '#ffc53d';
    g.beginPath(); g.arc(cx + 18, cy - 26, 13, 0, Math.PI * 2); g.fill();
  } else if (scheme === 'touch') {
    rr(g, cx - 44, cy - 30, 88, 60, 10); g.fill(); g.stroke();
    text(g, '◀ ▶', cx, cy - 6, 16, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
    text(g, '▲ ▼', cx, cy + 16, 13, '#ffe9c4', 'center', 800, 'system-ui, sans-serif');
  } else {
    g.beginPath(); g.arc(cx, cy, 30, 0.5, 2.4); g.stroke();
    g.beginPath(); g.arc(cx, cy, 30, Math.PI + 0.5, Math.PI + 2.4); g.stroke();
    rr(g, cx - 13, cy - 22, 26, 44, 6); g.fill(); g.stroke();
  }
}

export function drawChallenges(g, S, ui) {
  drawSky(g, 15);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('challengesTitle'));
  const t = S.t;
  const nameKeys = { rings3: 'chRings3', gradeS: 'chGradeS', islands3: 'chIslands3', rings25: 'chRings25', earn50: 'chEarn50' };
  CHALLENGES.forEach((ch, i) => {
    const y = 128 + i * 106, done = S.save.challengesDone.includes(ch.id);
    g.fillStyle = 'rgba(255,246,227,0.95)';
    rr(g, 140, y, 1000, 88, 14); g.fill();
    text(g, t(nameKeys[ch.id] + 'Name'), 170, y + 30, 21, PAL.ink, 'left', 800);
    text(g, t(nameKeys[ch.id] + 'Desc'), 170, y + 62, 16, '#6a4a22', 'left', 400);
    if (done) {
      g.fillStyle = '#3f7d23';
      rr(g, 950, y + 22, 150, 44, 10); g.fill();
      text(g, t('challengeDone'), 1025, y + 45, 17, '#fff6e3', 'center', 800, 'system-ui, sans-serif');
    } else {
      text(g, t('challengeReward', { n: ch.reward.toLocaleString('id-ID') }), 1100, y + 45, 20, '#b3543f', 'right', 800, 'system-ui, sans-serif');
    }
  });
}

export function drawStats(g, S, ui) {
  drawSky(g, 19);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('statsTitle'));
  const t = S.t, st = S.save.stats;
  const rows = [
    [t('statFlights'), String(st.flights)],
    [t('statDeliveries'), String(st.deliveries)],
    [t('statRings'), String(st.rings)],
    [t('statBestGrade'), st.bestGrade || t('statNone')],
    [t('statEarned'), fmtRp(st.earned)],
    [t('statStamps'), S.save.stamps.length + ' / ' + ISLANDS.length],
  ];
  g.fillStyle = 'rgba(255,246,227,0.95)';
  rr(g, 290, 130, 700, 440, 16); g.fill();
  rows.forEach(([k, v], i) => {
    const y = 180 + i * 68;
    text(g, k, 330, y, 20, '#6a4a22', 'left', 600);
    text(g, v, 950, y, 24, PAL.ink, 'right', 800, 'system-ui, sans-serif');
    if (i < rows.length - 1) { g.strokeStyle = 'rgba(140,110,60,0.3)'; g.beginPath(); g.moveTo(330, y + 32); g.lineTo(950, y + 32); g.stroke(); }
  });
}

export function drawSettings(g, S, ui) {
  drawSky(g, 23);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('settingsTitle'));
  const t = S.t;
  g.fillStyle = 'rgba(255,246,227,0.95)';
  rr(g, 240, 118, 800, 520, 16); g.fill();
  const label = (str, y) => text(g, str, 280, y, 19, PAL.ink, 'left', 800, 'system-ui, sans-serif');
  // season
  label(t('season'), 168);
  [['calm', 'calm'], ['breezy', 'breezy'], ['stormy', 'stormy']].forEach(([id, key], i) => {
    btn(g, ui, 'season:' + id, 560 + i * 148, 146, 138, 44, t(key), { primary: S.save.season === id, size: 16 });
  });
  // music + sfx levels: segments plus an explicit n / 5
  const levelRow = (key, y, lvl) => {
    label(t(key), y);
    btn(g, ui, key + 'Minus', 560, y - 22, 48, 44, '−', { size: 22 });
    for (let s = 0; s < 5; s++) {
      g.fillStyle = s < lvl ? '#ffc53d' : 'rgba(120,110,95,0.3)';
      rr(g, 622 + s * 52, y - 16, 42, 32, 7); g.fill();
    }
    btn(g, ui, key + 'Plus', 890, y - 22, 48, 44, '+', { size: 22 });
    text(g, lvl + ' / 5', 972, y, 18, PAL.ink, 'center', 800, 'system-ui, sans-serif');
  };
  levelRow('music', 246, S.save.music);
  levelRow('sfx', 324, S.save.sfx);
  // sound on/off
  label(t('sound'), 402);
  btn(g, ui, 'sound:on', 560, 380, 138, 44, t('on'), { primary: S.save.sound, size: 16 });
  btn(g, ui, 'sound:off', 712, 380, 138, 44, t('off'), { primary: !S.save.sound, size: 16 });
  // language
  label(t('language'), 480);
  btn(g, ui, 'lang:en', 560, 458, 180, 44, 'ENGLISH', { primary: S.save.lang === 'en', size: 16 });
  btn(g, ui, 'lang:id', 754, 458, 220, 44, 'BAHASA INDONESIA', { primary: S.save.lang === 'id', size: 15 });
  // reset
  btn(g, ui, 'resetSave', 560, 540, 240, 48, t('resetSave'), { size: 16 });
  if (S.flash) text(g, t('resetDone'), 280, 564, 16, '#b3543f', 'left', 700, 'system-ui, sans-serif');
}

export function drawHow(g, S, ui) {
  drawSky(g, 29);
  backBtn(g, ui, S);
  screenTitle(g, S, S.t('howTitle'));
  g.fillStyle = 'rgba(255,246,227,0.95)';
  rr(g, 190, 130, 900, 470, 16); g.fill();
  const t = S.t;
  let y = 176;
  for (const key of ['how1', 'how2', 'how3', 'how4', 'how5']) {
    const lines = wrapLines(g, t(key), 19, 820);
    lines.forEach((line) => { text(g, line, 230, y, 19, PAL.ink, 'left', 400); y += 27; });
    y += 22;
  }
}

export function drawPause(g, S, ui) {
  g.fillStyle = 'rgba(20,12,6,0.62)';
  g.fillRect(0, 0, W, H);
  const t = S.t;
  g.fillStyle = 'rgba(255,246,227,0.97)';
  rr(g, 430, 180, 420, 360, 18); g.fill();
  text(g, t('paused'), W / 2, 232, 38, PAL.ink, 'center', 800);
  btn(g, ui, 'resume', 480, 282, 320, 58, t('resume'), { primary: true, size: 21 });
  btn(g, ui, 'pauseControls', 480, 356, 320, 58, t('controls'), { size: 20 });
  btn(g, ui, 'quit', 480, 430, 320, 58, t('quitToTitle'), { size: 20 });
}

// The receipt. The TERKIRIM stamp sits mid-card, clear of the amounts
// column on the right; the grade bars show how the landing was flown.
export function drawReceipt(g, S, ui) {
  drawSky(g, 31);
  const R = S.receipt;
  const t = S.t;
  const x = 330, y = 46, w = 620, h = 628;
  g.fillStyle = '#fffaf0';
  rr(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = '#b3543f'; g.lineWidth = 2.5; g.stroke();
  const job = R.job;
  const titleKey = { delivered: 'receiptTitle', taxied: 'taxiedTitle', missed: 'missedTitle', ditched: 'ditchedTitle' }[R.outcome];
  text(g, t(titleKey), x + w / 2, y + 44, 31, '#7a2d12', 'center', 800);
  text(g, ISLANDS[job.from].name + ' → ' + ISLANDS[job.to].name, x + w / 2, y + 84, 21, PAL.ink, 'center', 700);
  const sub = R.outcome === 'delivered'
    ? job.customer + ' · ' + job.cargo[S.save.lang]
    : t({ taxied: 'taxiedLine', missed: 'missedLine', ditched: 'ditchedLine' }[R.outcome], { island: ISLANDS[job.to].name });
  wrapLines(g, sub, 15, w - 90).slice(0, 2).forEach((line, k) =>
    text(g, line, x + w / 2, y + 116 + k * 20, 15, '#6a4a22', 'center', 400));

  let ly = y + 168;
  const line = (label, amount) => {
    text(g, label, x + 36, ly, 18, PAL.ink, 'left', 600);
    text(g, fmtRp(amount), x + w - 36, ly, 19, PAL.ink, 'right', 800, 'system-ui, sans-serif');
    ly += 30;
  };
  for (const l of R.settlement.lines) {
    if (l.key === 'ticket') line(t('ticketPay'), l.amount);
    if (l.key === 'rings') line(t('ringsPay', { n: l.n }), l.amount);
    if (l.key === 'centre') line(t('centrePay', { n: l.n }), l.amount);
    if (l.key === 'grade') line(t('gradeBonus', { g: l.grade }), l.amount);
    if (l.key === 'harbour') line(t('harbourFee'), l.amount);
    if (l.key === 'salvage') line(t('salvageFee'), l.amount);
  }
  for (const rw of R.rewards) line(t('challengePay', { name: t(challengeNameKey(rw.id)) }), rw.amount);
  if (R.outcome === 'missed') { text(g, t('payZero'), x + 36, ly, 18, PAL.ink, 'left', 600); ly += 30; }

  if (R.outcome === 'delivered' && R.touchdown) {
    // TERKIRIM stamp, mid-card, never over the money
    g.save();
    g.translate(x + 168, ly + 44);
    g.rotate(-0.24);
    g.strokeStyle = '#c0392b'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(0, 0, 48, 0, Math.PI * 2); g.stroke();
    text(g, 'TERKIRIM', 0, -12, 21, '#c0392b', 'center', 800, 'system-ui, sans-serif');
    text(g, ISLANDS[job.to].name.toUpperCase(), 0, 12, 13, '#c0392b', 'center', 700, 'system-ui, sans-serif');
    text(g, 'DAY ' + S.save.day, 0, 30, 12, '#c0392b', 'center', 700, 'system-ui, sans-serif');
    g.restore();
    // grade bars on the right of the stamp
    const bx = x + 268, bw = w - 268 - 36;
    const bars = [[t('softness'), R.touchdown.softness], [t('centreline'), R.touchdown.centreline], [t('approach'), R.touchdown.approach]];
    bars.forEach(([label, v], i) => {
      const by = ly + 12 + i * 32;
      text(g, label, bx, by, 15, '#6a4a22', 'left', 600);
      g.fillStyle = 'rgba(120,110,95,0.25)';
      rr(g, bx, by + 12, bw, 11, 5); g.fill();
      g.fillStyle = '#3f7d23';
      if (v > 1) { rr(g, bx, by + 12, bw * (v / 100), 11, 5); g.fill(); }
      text(g, Math.round(v) + '', bx + bw + 4, by + 17, 13, PAL.ink, 'left', 700, 'system-ui, sans-serif');
    });
    ly += 118;
    text(g, t('gradeLine', { g: R.settlement.grade }), x + 36, ly, 24, '#7a2d12', 'left', 800);
    text(g, t('flightTime', { t: fmtTime(R.flightTime) }), x + w - 36, ly, 16, '#6a4a22', 'right', 600, 'system-ui, sans-serif');
    ly += 32;
    if (R.newStamp) { text(g, t('stampEarned', { island: ISLANDS[job.to].name }), x + w / 2, ly, 17, '#c0392b', 'center', 800, 'system-ui, sans-serif'); ly += 28; }
  }
  g.strokeStyle = 'rgba(140,110,60,0.4)';
  g.beginPath(); g.moveTo(x + 36, ly + 6); g.lineTo(x + w - 36, ly + 6); g.stroke();
  ly += 28;
  text(g, t('total'), x + 36, ly, 21, PAL.ink, 'left', 800);
  text(g, fmtRp(R.grandTotal), x + w - 36, ly, 24, '#7a2d12', 'right', 800, 'system-ui, sans-serif');
  ly += 28;
  text(g, t('newBalance') + ': ' + fmtRp(R.balanceAfter), x + 36, ly, 16, '#6a4a22', 'left', 600, 'system-ui, sans-serif');

  const bw2 = 190;
  btn(g, ui, 'rcBoard', x + 14, y + h - 64, bw2, 50, t('morningBoard'), { size: 15 });
  btn(g, ui, 'rcHangar', x + 14 + bw2 + 11, y + h - 64, bw2, 50, t('hangar'), { size: 15 });
  btn(g, ui, 'rcTitle', x + 14 + (bw2 + 11) * 2, y + h - 64, bw2, 50, 'TITLE', { size: 15 });
}

function challengeNameKey(id) {
  return { rings3: 'chRings3Name', gradeS: 'chGradeSName', islands3: 'chIslands3Name', rings25: 'chRings25Name', earn50: 'chEarn50Name' }[id];
}
