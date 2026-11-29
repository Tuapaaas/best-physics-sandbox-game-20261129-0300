// Toppleworks — synthesised sound effects via WebAudio only.
// No audio files, no network: every sound is an oscillator / noise burst.
'use strict';

(function (global) {
  function createAudio() {
    let ctx = null;
    let muted = false;

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function tone(freq, dur, type, vol, slideTo) {
      if (muted) return;
      const ac = ensure();
      if (!ac) return;
      const t = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t + dur);
      g.gain.setValueAtTime(vol || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    function noise(dur, vol, lowpass) {
      if (muted) return;
      const ac = ensure();
      if (!ac) return;
      const t = ac.currentTime;
      const len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 800;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol || 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      src.start(t);
    }

    return {
      unlock: ensure,
      toggleMute: function () { muted = !muted; return muted; },
      isMuted: function () { return muted; },
      thud: function (strength) {
        const v = Math.min(0.35, 0.08 + strength * 0.0004);
        tone(90 + Math.random() * 40, 0.12, 'sine', v, 45);
        noise(0.08, v * 0.6, 400);
      },
      pop: function () { tone(520, 0.09, 'square', 0.15, 180); },
      boing: function () { tone(180, 0.25, 'sine', 0.2, 420); },
      crack: function () { noise(0.18, 0.35, 2400); tone(1400, 0.06, 'triangle', 0.12, 500); },
      boom: function () {
        noise(0.5, 0.5, 300);
        tone(70, 0.5, 'sine', 0.4, 28);
      },
      win: function () {
        const notes = [523, 659, 784, 1047];
        notes.forEach(function (f, i) {
          setTimeout(function () { tone(f, 0.22, 'triangle', 0.22); }, i * 110);
        });
      },
      place: function () { tone(340, 0.07, 'triangle', 0.14, 260); },
      click: function () { tone(700, 0.04, 'square', 0.08); },
    };
  }

  global.ToppleAudio = { createAudio: createAudio };
})(typeof window !== 'undefined' ? window : globalThis);
