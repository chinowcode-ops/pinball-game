// Synthesised sound: every effect is a small WebAudio oscillator, so the game
// ships no audio files and makes no network request. The context is created
// lazily on the first user gesture; until then every call is a silent no-op,
// which is also what keeps the screenshot scenes quiet.

export function createSound() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freqFrom, freqTo, seconds, type, volume) {
    if (!ensure() || context.state === 'suspended') return;
    try {
      void context.resume();
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freqFrom, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(now);
      oscillator.stop(now + seconds + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Unlock audio from a user gesture (a key press or click). */
    unlock() {
      ensure();
    },
    flip() {
      tone(320, 180, 0.07, 'square', 0.25);
    },
    bumper() {
      tone(520, 240, 0.12, 'triangle', 0.5);
      tone(1040, 900, 0.08, 'sine', 0.25);
    },
    sling() {
      tone(200, 120, 0.09, 'sawtooth', 0.3);
    },
    rollover() {
      tone(880, 1320, 0.1, 'sine', 0.35);
    },
    target() {
      tone(660, 990, 0.12, 'triangle', 0.4);
    },
    ramp() {
      tone(440, 1760, 0.35, 'sine', 0.35);
    },
    launch() {
      tone(180, 900, 0.3, 'sawtooth', 0.25);
    },
    drain() {
      tone(420, 90, 0.5, 'sawtooth', 0.3);
    },
    save() {
      tone(523, 523, 0.1, 'sine', 0.35);
      setTimeout(() => tone(784, 784, 0.14, 'sine', 0.35), 90);
    },
    multiball() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, index) => {
        setTimeout(() => tone(note, note, 0.16, 'triangle', 0.4), index * 110);
      });
    },
    skill() {
      tone(1047, 2093, 0.25, 'sine', 0.35);
    },
    over() {
      const notes = [392, 330, 262];
      notes.forEach((note, index) => {
        setTimeout(() => tone(note, note * 0.9, 0.22, 'triangle', 0.35), index * 160);
      });
    },
  };
}
