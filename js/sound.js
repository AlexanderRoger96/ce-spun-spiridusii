// Sunete sintetizate cu Web Audio (fără fișiere externe)
window.SFX = (() => {
  let ctx = null, master = null;
  function ac() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    }
    return ctx;
  }
  const unlock = () => { const c = ac(); if (c.state === 'suspended') c.resume(); return c.state; };
  const ready = () => ctx && ctx.state === 'running';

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
  function noise({ t = 0, dur = 0.08, vol = 0.2, hp = 6000 }) {
    const c = ac(), now = c.currentTime + t;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = hp;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(master); s.start(now);
  }
  const sleigh = (t, n = 8, gap = 0.12) => { for (let i = 0; i < n; i++) noise({ t: t + i * gap, dur: 0.07, vol: 0.12 + (i % 2) * 0.06 }); };

  return {
    unlock, ready,
    ding() { if (!ready()) return; bell(1318.5, 0, 0.3); bell(1975.5, 0.11, 0.22); },
    strike() {
      if (!ready()) return;
      const c = ac(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(master);
      [98, 103.5, 196.5].forEach(f => tone({ f, type: 'sawtooth', dur: 0.85, vol: 0.22, attack: 0.01, dest: lp }));
    },
    buzz() { if (!ready()) return; tone({ f: 660, type: 'square', dur: 0.12, vol: 0.15 }); tone({ f: 990, type: 'square', t: 0.1, dur: 0.25, vol: 0.15 }); },
    open() { if (!ready()) return; tone({ f: 523, type: 'triangle', dur: 0.12, vol: 0.2 }); tone({ f: 784, type: 'triangle', t: 0.09, dur: 0.2, vol: 0.2 }); },
    intro() {
      if (!ready()) return;
      const notes = [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5];
      notes.forEach((f, i) => bell(f, i * 0.13, 0.2, 0.9));
      sleigh(0, 12, 0.1);
    },
    award() {
      if (!ready()) return;
      [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.08, dur: 0.5, vol: 0.18 }));
      for (let i = 0; i < 10; i++) tone({ f: 2200 + i * 60, type: 'square', t: 0.35 + i * 0.05, dur: 0.03, vol: 0.04 });
      bell(2093, 0.9, 0.2);
    },
    steal() { if (!ready()) return; [392, 370, 349.2, 466.2].forEach((f, i) => tone({ f, type: 'sawtooth', t: i * 0.18, dur: 0.3, vol: 0.09 })); },
    fanfare() {
      if (!ready()) return;
      const seq = [[523.3, 0], [523.3, .15], [523.3, .3], [659.3, .45], [784, .75], [659.3, 1.0], [784, 1.15], [1046.5, 1.4]];
      seq.forEach(([f, t]) => { tone({ f, type: 'sawtooth', t, dur: 0.35, vol: 0.08 }); tone({ f: f * 2, type: 'triangle', t, dur: 0.35, vol: 0.08 }); });
      sleigh(0, 20, 0.09); bell(2093, 1.4, 0.25, 2);
    },
    tick() { if (!ready()) return; tone({ f: 2400, type: 'square', dur: 0.02, vol: 0.03 }); },
  };
})();
