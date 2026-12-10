// Sunete: dacă există sounds/<nume>.mp3 se folosește fișierul, altfel sunetul sintetizat (Web Audio)
window.SFX = (() => {
  let ctx = null, master = null;
  const files = {};    // nume -> AudioBuffer încărcat din sounds/
  const NAMES = ['ding', 'strike', 'buzz', 'open', 'intro', 'award', 'steal', 'fanfare', 'applause', 'drumroll', 'suspense', 'aww', 'wrong', 'timeup', 'dup', 'fmIntro', 'zero', 'light'];

  function ac() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.75; master.connect(ctx.destination);
      loadFiles();
    }
    return ctx;
  }
  async function loadFiles() {
    for (const n of NAMES) {
      try {
        const r = await fetch(`sounds/${n}.mp3`, { cache: 'force-cache' });
        if (!r.ok) continue;
        files[n] = await ctx.decodeAudioData(await r.arrayBuffer());
      } catch { }
    }
  }
  const unlock = () => { const c = ac(); if (c.state === 'suspended') c.resume(); return c.state; };
  const ready = () => ctx && ctx.state === 'running';
  function playFile(n) {
    if (!files[n]) return false;
    const s = ctx.createBufferSource(); s.buffer = files[n]; s.connect(master); s.start();
    return true;
  }

  function tone({ f = 440, type = 'sine', t = 0, dur = 0.3, vol = 0.3, attack = 0.005, f2 = null, dest = null }) {
    const c = ac(), now = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(dest || master); o.start(now); o.stop(now + dur + 0.05);
  }
  function bell(f, t = 0, vol = 0.25, dur = 1.2) {
    [1, 2.01, 3.02, 4.17].forEach((h, i) => tone({ f: f * h, t, dur: dur / (1 + i * 0.6), vol: vol / (1 + i * 1.5), attack: 0.002 }));
  }
  function noise({ t = 0, dur = 0.08, vol = 0.2, type = 'highpass', freq = 6000, q = 0.7, attack = 0.002, decay = true }) {
    const c = ac(), now = c.currentTime + t;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (decay ? (1 - i / d.length) : 1);
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; fl.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + attack);
    s.connect(fl); fl.connect(g); g.connect(master); s.start(now);
    return g;
  }
  const sleigh = (t, n = 8, gap = 0.12) => { for (let i = 0; i < n; i++) noise({ t: t + i * gap, dur: 0.07, vol: 0.1 + (i % 2) * 0.05 }); };

  const synth = {
    ding() { bell(1318.5, 0, 0.3); bell(1975.5, 0.11, 0.22); },
    strike() {
      const c = ac(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(master);
      [98, 103.5, 147, 196.5].forEach(f => tone({ f, type: 'sawtooth', dur: 0.9, vol: 0.2, attack: 0.01, dest: lp }));
    },
    wrong() { synth.strike(); },
    buzz() { tone({ f: 660, type: 'square', dur: 0.12, vol: 0.15 }); tone({ f: 990, type: 'square', t: 0.1, dur: 0.25, vol: 0.15 }); },
    open() { tone({ f: 523, type: 'triangle', dur: 0.12, vol: 0.2 }); tone({ f: 784, type: 'triangle', t: 0.09, dur: 0.2, vol: 0.2 }); },
    light() { tone({ f: 880, type: 'triangle', dur: 0.08, vol: 0.08 }); },
    intro() {
      [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5].forEach((f, i) => bell(f, i * 0.13, 0.2, 0.9));
      sleigh(0, 12, 0.1);
    },
    award() {
      [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.08, dur: 0.5, vol: 0.18 }));
      for (let i = 0; i < 10; i++) tone({ f: 2200 + i * 60, type: 'square', t: 0.35 + i * 0.05, dur: 0.03, vol: 0.04 });
      bell(2093, 0.9, 0.2);
    },
    steal() { [392, 370, 349.2, 466.2].forEach((f, i) => tone({ f, type: 'sawtooth', t: i * 0.18, dur: 0.3, vol: 0.09 })); },
    fanfare() {
      const seq = [[523.3, 0], [523.3, .15], [523.3, .3], [659.3, .45], [784, .75], [659.3, 1.0], [784, 1.15], [1046.5, 1.4]];
      seq.forEach(([f, t]) => { tone({ f, type: 'sawtooth', t, dur: 0.35, vol: 0.08 }); tone({ f: f * 2, type: 'triangle', t, dur: 0.35, vol: 0.08 }); });
      sleigh(0, 20, 0.09); bell(2093, 1.4, 0.25, 2);
    },
    applause() { // sute de „palme” scurte, cu creștere și stingere
      const dur = 3.6;
      for (let i = 0; i < 420; i++) {
        const t = Math.random() * dur, env = Math.min(1, t / 0.5) * Math.min(1, (dur - t) / 1.2);
        noise({ t, dur: 0.03 + Math.random() * 0.03, vol: 0.02 + 0.09 * env * Math.random(), type: 'bandpass', freq: 900 + Math.random() * 2200, q: 1.2 });
      }
      for (let i = 0; i < 6; i++) tone({ f: 1800 + Math.random() * 600, type: 'sine', t: 0.6 + Math.random() * 2, dur: 0.25, vol: 0.02, f2: 2600 }); // fluierături
    },
    drumroll() { // tobă tot mai tare, apoi cinel
      const dur = 2.6;
      for (let t = 0; t < dur; t += 0.045) noise({ t, dur: 0.06, vol: 0.04 + 0.18 * (t / dur), type: 'bandpass', freq: 1800, q: 0.6 });
      noise({ t: dur, dur: 1.6, vol: 0.35, type: 'highpass', freq: 5000 });
      tone({ f: 70, type: 'sine', t: dur, dur: 0.5, vol: 0.5 });
    },
    suspense() { // dronă joasă care urcă, cu tremolo
      const c = ac(), now = c.currentTime, dur = 4;
      [55, 82.4, 110].forEach((f, k) => {
        const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 1.5, now + dur);
        lfo.frequency.value = 6 + k; lg.gain.value = 0.04; lfo.connect(lg); lg.connect(g.gain);
        g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.07, now + 0.8); g.gain.setValueAtTime(0.07, now + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        o.connect(lp); lp.connect(g); g.connect(master); o.start(now); lfo.start(now); o.stop(now + dur + 0.1); lfo.stop(now + dur + 0.1);
      });
    },
    aww() { // „ooo” dezamăgit al publicului
      const c = ac(), now = c.currentTime;
      for (let v = 0; v < 7; v++) {
        const o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
        const f0 = 260 + Math.random() * 120;
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f0 * 0.62, now + 1.6);
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(700, now); bp.frequency.exponentialRampToValueAtTime(450, now + 1.6); bp.Q.value = 4;
        g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.05, now + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
        o.connect(bp); bp.connect(g); g.connect(master); o.start(now + Math.random() * 0.1); o.stop(now + 1.8);
      }
    },
    timeup() { [0, 0.25, 0.5].forEach(t => tone({ f: 440, type: 'square', t, dur: 0.18, vol: 0.14 })); tone({ f: 220, type: 'sawtooth', t: 0.75, dur: 0.8, vol: 0.14 }); },
    dup() { tone({ f: 200, type: 'square', dur: 0.2, vol: 0.15 }); tone({ f: 200, type: 'square', t: 0.28, dur: 0.2, vol: 0.15 }); },
    zero() { tone({ f: 330, type: 'sawtooth', dur: 0.15, vol: 0.12, f2: 180 }); },
    fmIntro() { synth.fanfare(); },
  };

  const api = { unlock, ready, NAMES };
  for (const n of NAMES) api[n] = () => { if (!ready()) return; if (!playFile(n)) synth[n](); };
  api.tick = () => { if (!ready()) return; tone({ f: 2400, type: 'square', dur: 0.02, vol: 0.03 }); };
  api.clock = () => { if (!ready()) return; tone({ f: 1500, type: 'square', dur: 0.03, vol: 0.05 }); };
  return api;
})();
