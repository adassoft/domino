class DominoAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.sfxEnabled = true;
    this.musicEnabled = true;
    this.tension = 'calm'; // 'calm' | 'medium' | 'high'
    this.inMatch = false;
    this._seqTimer = null;
    this._step = 0;
    this._noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.55 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.85 : 0;
      this.sfxGain.connect(this.masterGain);

      this._noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const bufferSize = this.ctx.sampleRate * 0.2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    this.unlock();
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.85 : 0, this.ctx.currentTime, 0.03);
    }
    return this.sfxEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    this.unlock();
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.55 : 0, this.ctx.currentTime, 0.05);
    }
    if (this.musicEnabled && this.inMatch) {
      this.startMusicLoop();
    } else if (!this.musicEnabled) {
      this.stopMusicLoop();
    }
    return this.musicEnabled;
  }

  setMatchActive(active) {
    this.inMatch = active;
    if (active && this.musicEnabled) {
      this.unlock();
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  setTension(level) {
    if (this.tension === level) return;
    const prev = this.tension;
    this.tension = level;
    if (level === 'high' && prev !== 'high') {
      this.playOneTileWarning();
    }
    if (this.inMatch && this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  startMusicLoop() {
    this.stopMusicLoop();
    if (!this.musicEnabled || !this.inMatch) return;

    // Step duration in ms (8th-note groove)
    const stepMs =
      this.tension === 'high' ? 185 : this.tension === 'medium' ? 235 : 290;

    this._seqTimer = setInterval(() => {
      if (!this.musicEnabled || !this.inMatch) return;
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;

      this._runMusicStep(this._step);
      this._step = (this._step + 1) % 32;
    }, stepMs);
  }

  stopMusicLoop() {
    if (this._seqTimer) {
      clearInterval(this._seqTimer);
      this._seqTimer = null;
    }
  }

  _runMusicStep(step) {
    const now = this.ctx.currentTime;

    if (this.tension === 'calm') {
      // Brazilian Bossa-Lounge Groove: Dm9 -> G13 -> Cmaj9 -> A7
      const chords = [
        { bass: 146.83, notes: [261.63, 329.63, 349.23, 440.0] }, // Dm9
        { bass: 98.0, notes: [246.94, 293.66, 329.63, 440.0] },   // G13
        { bass: 130.81, notes: [246.94, 293.66, 329.63, 392.0] }, // Cmaj9
        { bass: 110.0, notes: [220.0, 277.18, 329.63, 392.0] }    // A7
      ];
      const bar = Math.floor(step / 8);
      const beat = step % 8;
      const chord = chords[bar];

      // Bossa syncopated bass: beats 0, 3, 4, 7
      if (beat === 0 || beat === 4) {
        this._playWarmBass(chord.bass, now, 0.35, 0.24);
      } else if (beat === 3 || beat === 7) {
        this._playWarmBass(chord.bass * 1.498, now, 0.2, 0.16);
      }

      // Electric piano (Rhodes) bossa comping: beats 0, 3, 6
      if (beat === 0 || beat === 3 || beat === 6) {
        const dur = beat === 6 ? 0.25 : 0.45;
        this._playRhodesChord(chord.notes, now, dur, 0.085);
      }

      // Gentle melody pluck on select beats
      const melodyOffsets = { 2: 0, 5: 2, 7: 3 };
      if (melodyOffsets[beat] !== undefined) {
        const note = chord.notes[melodyOffsets[beat]] * 2;
        this._playPluck(note, now, 0.28, 0.055);
      }

      // Soft shaker every step, rimshot on 2 & 5
      this._playShaker(now, beat % 2 === 0 ? 0.035 : 0.018);
      if (beat === 2 || beat === 5) {
        this._playRimshot(now, 0.06);
      }
    } else if (this.tension === 'medium') {
      // Rising tension: Cm -> Ab -> Fm -> G7
      const chords = [
        { bass: 130.81, notes: [261.63, 311.13, 392.0] }, // Cm
        { bass: 103.83, notes: [261.63, 311.13, 415.3] }, // Ab
        { bass: 87.31, notes: [261.63, 349.23, 415.3] },  // Fm
        { bass: 98.0, notes: [246.94, 293.66, 349.23] }   // G7
      ];
      const bar = Math.floor(step / 8);
      const beat = step % 8;
      const chord = chords[bar];

      if (beat % 2 === 0) {
        this._playWarmBass(chord.bass, now, 0.22, 0.26);
      }
      if (beat === 0 || beat === 3 || beat === 6) {
        this._playRhodesChord(chord.notes, now, 0.3, 0.09);
      }
      // Tense arpeggio
      const arpNote = chord.notes[beat % chord.notes.length] * 2;
      this._playPluck(arpNote, now, 0.16, 0.06);
      this._playShaker(now, 0.045);
      if (beat === 0 || beat === 4) {
        this._playKick(now, 0.2);
      }
    } else {
      // HIGH SUSPENSE: Driving cinematic minor ostinato + heartbeat kick
      const ostinato = [
        130.81, 155.56, 196.0, 155.56, 207.65, 196.0, 155.56, 146.83
      ]; // C3 Eb3 G3 Eb3 Ab3 G3 Eb3 D3
      const beat = step % 8;
      const root = step < 16 ? 65.41 : step < 24 ? 58.27 : 61.74; // C2 -> Bb1 -> B1

      // Driving sub-bass on every 8th
      this._playWarmBass(root * (beat % 2 === 0 ? 1 : 2), now, 0.15, 0.28);

      // Heartbeat / Action kick on 0, 2, 4, 6
      if (beat % 2 === 0) {
        this._playKick(now, 0.32);
      }
      // Crisp hi-hat
      this._playShaker(now, beat % 2 === 1 ? 0.075 : 0.035);

      // Urgent staccato synth ostinato
      const freq = ostinato[beat] * 2;
      this._playSuspenseStab(freq, now, 0.12, 0.09);

      // Dramatic dark pad swell every 8 steps
      if (beat === 0) {
        this._playSuspensePad([130.81, 155.56, 196.0, 246.94], now, 1.3, 0.07);
      }
    }
  }

  _playWarmBass(freq, time, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter).connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  _playRhodesChord(notes, time, dur, vol) {
    notes.forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain).connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    });
  }

  _playPluck(freq, time, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, time);
    filter.frequency.exponentialRampToValueAtTime(400, time + dur);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter).connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  _playSuspenseStab(freq, time, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(350, time + dur);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter).connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playSuspensePad(notes, time, dur, vol) {
    notes.forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    });
  }

  _playKick(time, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, time);
    osc.frequency.exponentialRampToValueAtTime(36, time + 0.12);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  _playShaker(time, vol) {
    if (!this._noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    src.connect(filter).connect(gain).connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.05);
  }

  _playRimshot(time, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, time);
    osc.frequency.exponentialRampToValueAtTime(320, time + 0.025);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
    osc.connect(gain).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.035);
  }

  // --- SOUND EFFECTS ---
  playTileClack(isDouble = false) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((isDouble ? 520 : 680) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
    gain.gain.setValueAtTime(isDouble ? 0.32 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(isDouble ? 135 : 170, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    thudGain.gain.setValueAtTime(isDouble ? 0.34 : 0.2, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    thud.connect(thudGain).connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.11);
  }

  playDraw() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPass() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.11].forEach((offset) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now + offset);
      osc.frequency.exponentialRampToValueAtTime(85, now + offset + 0.06);
      gain.gain.setValueAtTime(0.16, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.065);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  playShuffle() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    for (let i = 0; i < 6; i++) {
      setTimeout(() => this.playDraw(), i * 55);
    }
  }

  playOneTileWarning() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    osc.frequency.setValueAtTime(196, now);
    osc.frequency.exponentialRampToValueAtTime(311.13, now + 0.35);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.15, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(filter).connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playVictory() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playDefeat() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }
}

export const audioEngine = new DominoAudioEngine();
