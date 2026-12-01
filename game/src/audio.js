// Sound, synthesised on the spot with WebAudio oscillators and noise: no audio files. The context is
// only created after the first key or click (browsers require a gesture), and M mutes everything.

export function createSound() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  const VOLUME = 0.32;

  function unlock() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (seed / 0x7fffffff) * 2 - 1;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, { type = 'square', vol = 0.25, slide = null, delay = 0 } = {}) {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function hiss(dur, { vol = 0.3, freq = 1200, q = 1, delay = 0, type = 'bandpass' } = {}) {
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  const recipes = {
    chop: () => {
      hiss(0.09, { vol: 0.5, freq: 700, q: 2 });
      tone(150, 0.1, { type: 'triangle', vol: 0.35, slide: 80 });
    },
    fell: () => tone(110, 0.45, { type: 'triangle', vol: 0.3, slide: 45, delay: 0.05 }),
    mine: () => {
      tone(1400, 0.06, { type: 'square', vol: 0.1, slide: 900 });
      hiss(0.07, { vol: 0.35, freq: 3000, q: 3 });
    },
    pick: () => {
      tone(620, 0.07, { type: 'sine', vol: 0.25 });
      tone(930, 0.09, { type: 'sine', vol: 0.22, delay: 0.06 });
    },
    whoosh: () => hiss(0.12, { vol: 0.18, freq: 1800, q: 0.7 }),
    hit: () => {
      tone(320, 0.1, { type: 'square', vol: 0.18, slide: 120 });
      hiss(0.06, { vol: 0.3, freq: 1500 });
    },
    kill: () => {
      tone(220, 0.25, { type: 'sawtooth', vol: 0.15, slide: 60 });
      tone(660, 0.15, { type: 'sine', vol: 0.15, delay: 0.08, slide: 990 });
    },
    hurt: () => {
      tone(180, 0.22, { type: 'sawtooth', vol: 0.2, slide: 70 });
      hiss(0.12, { vol: 0.25, freq: 500 });
    },
    bite: () => hiss(0.08, { vol: 0.35, freq: 2500, q: 4 }),
    build: () => {
      tone(260, 0.08, { type: 'triangle', vol: 0.3 });
      tone(390, 0.12, { type: 'triangle', vol: 0.3, delay: 0.09 });
    },
    craft: () => {
      tone(520, 0.08, { type: 'triangle', vol: 0.25 });
      tone(780, 0.14, { type: 'triangle', vol: 0.25, delay: 0.08 });
    },
    feed: () => hiss(0.4, { vol: 0.3, freq: 600, q: 0.5, type: 'lowpass' }),
    fizzle: () => hiss(0.6, { vol: 0.25, freq: 4000, q: 0.6 }),
    eat: () => {
      tone(300, 0.06, { type: 'square', vol: 0.12 });
      tone(240, 0.06, { type: 'square', vol: 0.12, delay: 0.09 });
      tone(400, 0.1, { type: 'sine', vol: 0.18, delay: 0.18 });
    },
    deny: () => tone(140, 0.12, { type: 'square', vol: 0.12 }),
    break: () => {
      hiss(0.3, { vol: 0.45, freq: 400, q: 1 });
      tone(90, 0.3, { type: 'triangle', vol: 0.3, slide: 50 });
    },
    dusk: () => {
      tone(392, 0.5, { type: 'sine', vol: 0.12 });
      tone(330, 0.7, { type: 'sine', vol: 0.12, delay: 0.35 });
    },
    howl: () => {
      tone(300, 1.4, { type: 'sine', vol: 0.16, slide: 520 });
      tone(520, 0.9, { type: 'sine', vol: 0.12, delay: 1.2, slide: 260 });
    },
    dawn: () => {
      tone(392, 0.25, { type: 'triangle', vol: 0.18 });
      tone(494, 0.25, { type: 'triangle', vol: 0.18, delay: 0.18 });
      tone(587, 0.5, { type: 'triangle', vol: 0.18, delay: 0.36 });
    },
    start: () => {
      tone(294, 0.18, { type: 'triangle', vol: 0.2 });
      tone(440, 0.3, { type: 'triangle', vol: 0.2, delay: 0.14 });
    },
    death: () => {
      tone(330, 0.5, { type: 'sawtooth', vol: 0.18, slide: 110 });
      tone(220, 0.9, { type: 'sine', vol: 0.18, delay: 0.4, slide: 70 });
    },
  };

  return {
    unlock,
    play(name) {
      if (!ctx || muted || ctx.state !== 'running') return;
      const recipe = recipes[name];
      if (recipe) recipe();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : VOLUME;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
