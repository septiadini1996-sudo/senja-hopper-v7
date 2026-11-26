// audio.js — every sound in the game is synthesized with WebAudio: no
// files, no network, and every call is safe when there is no audio device
// at all (headless browsers, muted machines). The engine loop tracks the
// throttle, the music is a small tropical loop with a menu and a flight
// arrangement, and each effect is wired to a real game event.

export function createAudio() {
  let ctx = null;
  let master = null, musicGain = null, sfxGain = null, engineNodes = null;
  let musicTimer = null, musicStep = 0, musicMode = 'menu';
  const levels = { music: 3, sfx: 4, sound: true };

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = levels.sound ? 1 : 0; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.connect(master);
      applyLevels();
      return true;
    } catch { return false; }
  }

  function applyLevels() {
    if (!ctx) return;
    musicGain.gain.value = (levels.music / 5) * 0.34;
    sfxGain.gain.value = (levels.sfx / 5) * 0.6;
    if (master) master.gain.value = levels.sound ? 1 : 0;
  }

  function setLevels(patch) {
    Object.assign(levels, patch);
    applyLevels();
  }

  function tone(dest, freq, t0, dur, type, vol, glideTo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // A cheerful island loop: marimba-ish plucks over a soft bass, in C
  // major pentatonic. The flight arrangement adds a high sparkle line.
  const MELODY = [523, 587, 659, 784, 659, 587, 523, 587, 659, 784, 880, 784, 659, 587, 523, 0];
  const BASS = [131, 0, 196, 0, 175, 0, 196, 0];
  function scheduleStep() {
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.06;
    const i = musicStep % 16;
    const m = MELODY[i];
    if (m) tone(musicGain, m, t0, 0.22, 'triangle', 0.5);
    if (musicMode === 'flight' && i % 2 === 0 && m) tone(musicGain, m * 2, t0, 0.12, 'sine', 0.12);
    if (i % 2 === 0) { const b = BASS[(i / 2) % 8]; if (b) tone(musicGain, b, t0, 0.3, 'sine', 0.5); }
    musicStep += 1;
  }

  function musicStart(mode) {
    if (!ensure()) return;
    musicMode = mode;
    if (musicTimer) return;
    musicStep = 0;
    scheduleStep();
    musicTimer = setInterval(scheduleStep, 215);
  }
  function musicStop() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  function engineStart() {
    if (!ensure() || engineNodes) return;
    try {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 28;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 320;
      const g = ctx.createGain(); g.gain.value = 0.0;
      o.connect(flt); o2.connect(flt); flt.connect(g); g.connect(sfxGain);
      o.start(); o2.start();
      engineNodes = { o, o2, flt, g };
    } catch { /* silent */ }
  }
  function engineThrottle(v) {
    if (!engineNodes || !ctx) return;
    const t = ctx.currentTime;
    engineNodes.o.frequency.setTargetAtTime(52 + v * 95, t, 0.08);
    engineNodes.o2.frequency.setTargetAtTime(26 + v * 47, t, 0.08);
    engineNodes.flt.frequency.setTargetAtTime(280 + v * 640, t, 0.1);
    engineNodes.g.gain.setTargetAtTime(0.05 + v * 0.13, t, 0.1);
  }
  function engineStop() {
    if (!engineNodes) return;
    try { engineNodes.o.stop(); engineNodes.o2.stop(); } catch { /* silent */ }
    engineNodes = null;
  }

  const SFX = {
    click: () => tone(sfxGain, 660, ctx.currentTime, 0.07, 'triangle', 0.35),
    ring: () => { const t = ctx.currentTime; tone(sfxGain, 1180, t, 0.16, 'sine', 0.5); tone(sfxGain, 1560, t + 0.07, 0.2, 'sine', 0.4); },
    centre: () => { const t = ctx.currentTime; tone(sfxGain, 1180, t, 0.14, 'sine', 0.5); tone(sfxGain, 1560, t + 0.06, 0.16, 'sine', 0.5); tone(sfxGain, 2090, t + 0.13, 0.26, 'sine', 0.45); },
    liftoff: () => tone(sfxGain, 320, ctx.currentTime, 0.5, 'triangle', 0.4, 660),
    splash: () => tone(sfxGain, 300, ctx.currentTime, 0.35, 'sine', 0.4, 120),
    landed: () => { const t = ctx.currentTime; [523, 659, 784].forEach((f, i) => tone(sfxGain, f, t + i * 0.09, 0.3, 'triangle', 0.4)); },
    stamp: () => { const t = ctx.currentTime; tone(sfxGain, 180, t, 0.1, 'square', 0.5, 90); tone(sfxGain, 1240, t + 0.1, 0.3, 'sine', 0.4); },
    ditched: () => tone(sfxGain, 420, ctx.currentTime, 0.7, 'sawtooth', 0.25, 70),
    lowfuel: () => { const t = ctx.currentTime; tone(sfxGain, 880, t, 0.12, 'square', 0.3); tone(sfxGain, 880, t + 0.18, 0.12, 'square', 0.3); },
    storm: () => tone(sfxGain, 140, ctx.currentTime, 0.5, 'sawtooth', 0.2, 90),
    buy: () => { const t = ctx.currentTime; tone(sfxGain, 990, t, 0.1, 'triangle', 0.4); tone(sfxGain, 1320, t + 0.08, 0.18, 'triangle', 0.4); },
    denied: () => tone(sfxGain, 220, ctx.currentTime, 0.16, 'square', 0.3),
  };

  function sfx(name) {
    if (!levels.sound) return;
    if (!ensure()) return;
    try { if (SFX[name]) SFX[name](); } catch { /* silent */ }
  }

  return { ensure, setLevels, musicStart, musicStop, engineStart, engineStop, engineThrottle, sfx };
}
