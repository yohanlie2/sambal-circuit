// Synthesised market-GP sound: engine hum, item chimes, drift sizzle.
// No audio files ship; everything is WebAudio oscillators and noise.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx || typeof AudioContext === "undefined") return ctx;
    ctx = new AudioContext();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return ctx;
  }
  function tone(freq, dur, type = "sine", gain = 0.12, slide = 0) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }
  return {
    unlock() { ensure(); if (ctx && ctx.state === "suspended") ctx.resume(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speedRatio, boosting) {
      if (!ctx || !engine) return;
      engine.frequency.value = 52 + speedRatio * 165 + (boosting ? 38 : 0);
      engineGain.gain.value = muted ? 0 : 0.018 + speedRatio * 0.045;
    },
    pickup() { tone(880, 0.12, "triangle", 0.14); setTimeout(() => tone(1318, 0.16, "triangle", 0.14), 70); },
    item() { tone(523, 0.18, "square", 0.07, 420); },
    boost() { tone(220, 0.45, "sawtooth", 0.1, 660); },
    spin() { tone(620, 0.5, "triangle", 0.13, -460); },
    lap() { tone(784, 0.14, "triangle", 0.13); setTimeout(() => tone(1046, 0.2, "triangle", 0.13), 110); },
    go() { tone(1046, 0.42, "square", 0.1); },
    count() { tone(440, 0.16, "square", 0.09); },
    finish(win) {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(win ? f : f * 0.84, 0.3, "triangle", 0.14), i * 140));
    },
  };
}
