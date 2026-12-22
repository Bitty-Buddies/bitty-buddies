// Ambient sounds for Bitty Focus, made in the browser (no recordings): rain, forest birds, a stream, wind,
// a campfire and night crickets. Each has its own volume (0-100).
window.BBSounds = (() => {
  let ac = null, master = null;
  const ch = {};           // id -> { gain, stop() }
  const want = {};          // id -> volume 0-100
  let playing = false;

  function noise(kind) {
    const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18; }
      else d[i] = w * 0.5;
    }
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  }
  const filt = (type, f, q = 0.7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const lfo = (rate, depth, target) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; };

  const MAKE = {
    rain(out) { const n = noise('pink'), hp = filt('highpass', 500), lp = filt('lowpass', 7000); n.connect(hp); hp.connect(lp); lp.connect(out); n.start(); return () => n.stop(); },
    wind(out) { const n = noise('brown'), lp = filt('lowpass', 450), g = ac.createGain(); g.gain.value = 0.6; n.connect(lp); lp.connect(g); g.connect(out); const o = lfo(0.08, 0.4, g.gain), o2 = lfo(0.13, 200, lp.frequency); n.start(); return () => { n.stop(); o.stop(); o2.stop(); }; },
    stream(out) { const n = noise('white'), bp = filt('bandpass', 1100, 0.6), g = ac.createGain(); g.gain.value = 0.7; n.connect(bp); bp.connect(g); g.connect(out); const o = lfo(0.3, 300, bp.frequency); n.start(); return () => { n.stop(); o.stop(); }; },
    fire(out) {
      const n = noise('brown'), lp = filt('lowpass', 260), g = ac.createGain(); g.gain.value = 0.9; n.connect(lp); lp.connect(g); g.connect(out); n.start();
      let t = null; const crackle = () => {
        const s = noise('white'), hp = filt('highpass', 2500), e = ac.createGain(), now = ac.currentTime;
        e.gain.setValueAtTime(0.0001, now); e.gain.exponentialRampToValueAtTime(0.5 + Math.random() * 0.5, now + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, now + 0.03 + Math.random() * 0.05);
        s.connect(hp); hp.connect(e); e.connect(out); s.start(now, Math.random() * 3); s.stop(now + 0.12);
        t = setTimeout(crackle, 60 + Math.random() * 500);
      };
      crackle(); return () => { n.stop(); clearTimeout(t); };
    },
    forest(out) {
      const n = noise('pink'), bp = filt('bandpass', 600, 0.4), g = ac.createGain(); g.gain.value = 0.15; n.connect(bp); bp.connect(g); g.connect(out); n.start();   // leaves
      let t = null; const song = () => {
        const base = 1800 + Math.random() * 2200, notes = 2 + Math.floor(Math.random() * 5); let at = ac.currentTime;
        for (let i = 0; i < notes; i++) {
          const o = ac.createOscillator(), e = ac.createGain(), len = 0.05 + Math.random() * 0.09;
          o.type = 'sine'; o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.3), at); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.5), at + len);
          e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(0.25, at + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, at + len);
          o.connect(e); e.connect(out); o.start(at); o.stop(at + len + 0.02); at += len + 0.03 + Math.random() * 0.08;
        }
        t = setTimeout(song, 900 + Math.random() * 3800);
      };
      song(); return () => { n.stop(); clearTimeout(t); };
    },
    night(out) {
      let t = null; const chirp = () => {
        let at = ac.currentTime; const f = 4200 + Math.random() * 600;
        for (let i = 0; i < 3; i++) {
          const o = ac.createOscillator(), e = ac.createGain(); o.type = 'triangle'; o.frequency.value = f;
          e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(0.12, at + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
          o.connect(e); e.connect(out); o.start(at); o.stop(at + 0.05); at += 0.06;
        }
        t = setTimeout(chirp, 350 + Math.random() * 700);
      };
      chirp(); return () => clearTimeout(t);
    }
  };

  function sync() {
    for (const id of Object.keys(MAKE)) {
      const v = playing ? (want[id] || 0) : 0;
      if (v > 0 && !ch[id]) {
        if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination); }
        const g = ac.createGain(); g.gain.value = 0; g.connect(master);
        ch[id] = { gain: g, stop: MAKE[id](g) };
      }
      if (ch[id]) {
        const target = Math.pow(v / 100, 1.6) * 0.9;
        ch[id].gain.gain.setTargetAtTime(target, ac.currentTime, 0.4);
        if (v === 0) { const c = ch[id]; delete ch[id]; setTimeout(() => { try { c.stop(); c.gain.disconnect(); } catch { /* gone */ } }, 1500); }
      }
    }
    if (ac && ac.state === 'suspended' && playing) ac.resume();
  }
  return {
    set(vols, on) { Object.assign(want, vols); playing = !!on; sync(); },
    stopAll() { playing = false; sync(); }
  };
})();
