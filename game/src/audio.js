// Synthesised sound only — no audio files, no network. A WebAudio engine hum whose
// pitch follows speed, a filtered-noise skid, countdown beeps and a finish jingle.
// Everything is guarded: if the browser refuses audio, the game plays on silently.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 620;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();

      const noiseLen = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when = 0, volume = 0.12) {
    if (!ensure() || muted || !ctx) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + seconds + 0.02);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  return {
    /** Call from any user gesture: browsers only allow audio after one. */
    resume() {
      if (ensure() && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine pitch follows the speed ratio 0..1; skid noise fades in while drifting. */
    setEngine(speedRatio, drifting) {
      if (!ensure() || muted || !ctx) return;
      try {
        const t = ctx.currentTime;
        engineOsc.frequency.setTargetAtTime(52 + speedRatio * 210, t, 0.08);
        engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05, t, 0.1);
        skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.06);
      } catch {
        // Ignore.
      }
    },
    countdownTick(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, final ? 0.16 : 0.1);
    },
    jingle(win) {
      const notes = win ? [523, 659, 784, 1047] : [392, 330, 262];
      notes.forEach((freq, i) => beep(freq, 0.22, i * 0.14, 0.12));
    },
    lapDing() {
      beep(660, 0.12);
      beep(990, 0.18, 0.1);
    },
    setMuted(value) {
      muted = value;
      if (ctx && engineGain) engineGain.gain.value = 0;
      if (ctx && skidGain) skidGain.gain.value = 0;
    },
    get muted() {
      return muted;
    },
  };
}
