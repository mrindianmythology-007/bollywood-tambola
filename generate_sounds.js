// Synthesizes crisp 44.1kHz 16-bit PCM Bollywood rhythm WAV files (zero dependencies)
const fs = require("fs");
const path = require("path");

const SR = 44100;
const OUT_DIR = path.join(__dirname, "sounds");
fs.mkdirSync(OUT_DIR, { recursive: true });

function createBuffer(seconds) {
  return new Float32Array(Math.ceil(seconds * SR));
}

function writeWav(filename, samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20);  // PCM format
  buffer.writeUInt16LE(1, 22);  // Mono
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    // Warm soft saturation so drums sound punchy and loud without harsh clipping
    const s = Math.tanh(samples[i] * 1.25);
    const clamped = Math.max(-1, Math.min(1, s));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.writeFileSync(path.join(OUT_DIR, filename), buffer);
}

// Deep Bhangra Dhol Bass ("Dha" / "Dhin")
function addDholBass(buf, startSec, f0 = 175, f1 = 52, dur = 0.24, amp = 0.85) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const progress = t / dur;
    const freq = f1 + (f0 - f1) * Math.exp(-progress * 8.5);
    phase += (2 * Math.PI * freq) / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-progress * 5.2);
    const body = Math.sin(phase) + 0.35 * Math.sin(phase * 2) * Math.exp(-progress * 10);
    const click = t < 0.012 ? (Math.random() * 2 - 1) * (1 - t / 0.012) * 0.28 : 0;
    buf[start + i] += (body + click) * env * amp;
  }
}

// Crisp High Tabla / Dhol Treble ("Ta" / "Tin")
function addTablaSlap(buf, startSec, freq = 580, dur = 0.11, amp = 0.55) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const progress = t / dur;
    const f = freq * (0.62 + 0.38 * Math.exp(-progress * 7));
    p1 += (2 * Math.PI * f) / SR;
    p2 += (2 * Math.PI * f * 1.54) / SR;
    const env = Math.min(1, t / 0.002) * Math.exp(-progress * 8.5);
    const slapNoise = t < 0.015 ? (Math.random() * 2 - 1) * (1 - t / 0.015) * 0.45 : 0;
    buf[start + i] += (0.7 * Math.sin(p1) + 0.35 * Math.sin(p2) + slapNoise) * env * amp;
  }
}

// Shimmering Ghungroo / Ankle Bells
function addGhungroo(buf, startSec, dur = 0.09, amp = 0.22) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  const freqs = [4120, 5640, 6980, 8450];
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.003) * Math.exp(-(t / dur) * 6.5);
    let sig = 0;
    for (let k = 0; k < freqs.length; k++) {
      sig += Math.sin(2 * Math.PI * freqs[k] * t);
    }
    sig = sig * 0.22 + (Math.random() * 2 - 1) * 0.15;
    buf[start + i] += sig * env * amp;
  }
}

// Nasal Shehnai / Nagin Been Reed Synth with Portamento & Vibrato
function addReed(buf, startSec, f0, f1, dur = 0.18, amp = 0.42, vibratoHz = 6.5) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const progress = t / dur;
    const glide = Math.min(1, progress / 0.65);
    const baseFreq = f0 + (f1 - f0) * (glide * glide * (3 - 2 * glide));
    const vib = 1 + 0.014 * Math.sin(2 * Math.PI * vibratoHz * t);
    const freq = baseFreq * vib;
    phase += (2 * Math.PI * freq) / SR;

    const attack = Math.min(1, t / 0.016);
    const release = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
    const env = attack * release;

    // Nasal double-reed timbre (strong 2nd, 3rd, 4th harmonics)
    const sig =
      0.55 * Math.sin(phase) +
      0.42 * Math.sin(phase * 2) +
      0.34 * Math.sin(phase * 3) +
      0.20 * Math.sin(phase * 4) +
      0.10 * Math.sin(phase * 5);

    buf[start + i] += sig * env * amp;
  }
}

// Warm Bollywood Brass Chord Hit
function addBrassChord(buf, startSec, freqs, dur = 0.48, amp = 0.25) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const progress = t / dur;
    const env = Math.min(1, t / 0.025) * Math.exp(-progress * 3.0);
    let sig = 0;
    for (const f of freqs) {
      const p = 2 * Math.PI * f * t;
      sig += 0.6 * Math.sin(p) + 0.35 * Math.sin(p * 2) + 0.2 * Math.sin(p * 3);
    }
    buf[start + i] += (sig / freqs.length) * env * amp;
  }
}

// Crisp Snare / Cymbal Crash
function addSnare(buf, startSec, dur = 0.11, amp = 0.38) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.exp(-(t / dur) * 7.5);
    const tone = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 35);
    const noise = (Math.random() * 2 - 1);
    buf[start + i] += (0.4 * tone + 0.65 * noise) * env * amp;
  }
}

function addCymbal(buf, startSec, dur = 0.42, amp = 0.32) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-(t / dur) * 4.5);
    const white = Math.random() * 2 - 1;
    // Simple 1-pole highpass for bright crash
    const hp = white - 0.72 * prev;
    prev = white;
    buf[start + i] += hp * env * amp;
  }
}

// 1. BHANGRA DHOL + SHEHNAI (dhol.wav)
{
  const buf = createBuffer(1.05);
  addDholBass(buf, 0.00, 175, 52, 0.22, 0.90);
  addGhungroo(buf, 0.00, 0.09, 0.24);
  addTablaSlap(buf, 0.14, 570, 0.10, 0.62);
  addDholBass(buf, 0.26, 195, 68, 0.18, 0.78);
  addTablaSlap(buf, 0.38, 700, 0.10, 0.65);
  addGhungroo(buf, 0.38, 0.10, 0.26);
  addDholBass(buf, 0.50, 170, 48, 0.24, 0.92);
  addTablaSlap(buf, 0.62, 640, 0.09, 0.55);
  addDholBass(buf, 0.72, 185, 50, 0.24, 0.88);
  // Bhupali Raga Festive Shehnai Riff (C5 -> D5 -> E5 -> G5 -> C6)
  addReed(buf, 0.08, 523.25, 587.33, 0.16, 0.36);
  addReed(buf, 0.24, 659.25, 783.99, 0.18, 0.40);
  addReed(buf, 0.44, 783.99, 1046.50, 0.36, 0.44);
  addGhungroo(buf, 0.72, 0.14, 0.28);
  writeWav("dhol.wav", buf);
}

// 2. SHAADI NAGIN DANCE SYNTH (nagin.wav)
{
  const buf = createBuffer(1.15);
  addDholBass(buf, 0.00, 160, 54, 0.18, 0.82);
  addTablaSlap(buf, 0.16, 620, 0.09, 0.56);
  addDholBass(buf, 0.32, 165, 54, 0.18, 0.82);
  addTablaSlap(buf, 0.48, 660, 0.09, 0.58);
  addDholBass(buf, 0.64, 175, 50, 0.22, 0.88);
  addTablaSlap(buf, 0.80, 620, 0.09, 0.55);
  // Iconic Snake-Charmer Been Melody (D5 -> Eb5 -> F#5 -> G5 -> F#5 -> Eb5 -> D5)
  addReed(buf, 0.02, 587.33, 622.25, 0.15, 0.46, 7.5);
  addReed(buf, 0.17, 622.25, 739.99, 0.16, 0.48, 7.5);
  addReed(buf, 0.33, 739.99, 783.99, 0.17, 0.50, 8.0);
  addReed(buf, 0.50, 783.99, 739.99, 0.15, 0.46, 7.5);
  addReed(buf, 0.65, 739.99, 587.33, 0.38, 0.48, 7.0);
  addGhungroo(buf, 0.65, 0.14, 0.24);
  writeWav("nagin.wav", buf);
}

// 3. FILMI HERO ENTRY BRASS (hero.wav)
{
  const buf = createBuffer(1.10);
  for (let i = 0; i < 5; i++) {
    addTablaSlap(buf, i * 0.065, 480 + i * 55, 0.08, 0.45 + i * 0.04);
  }
  addDholBass(buf, 0.34, 155, 42, 0.28, 0.95);
  addBrassChord(buf, 0.34, [261.63, 329.63, 392.00, 523.25], 0.55, 0.58);
  addCymbal(buf, 0.34, 0.48, 0.40);
  addReed(buf, 0.58, 783.99, 1046.50, 0.34, 0.35);
  writeWav("hero.wav", buf);
}

// 4. COMEDY MASALA RIMSHOT (masala.wav)
{
  const buf = createBuffer(1.10);
  addReed(buf, 0.00, 310, 760, 0.18, 0.36, 5.0);
  for (let i = 0; i < 4; i++) {
    addSnare(buf, 0.20 + i * 0.055, 0.07, 0.28 + i * 0.05);
  }
  addDholBass(buf, 0.44, 160, 48, 0.18, 0.85);
  addTablaSlap(buf, 0.58, 450, 0.12, 0.65);
  addCymbal(buf, 0.72, 0.34, 0.44);
  writeWav("masala.wav", buf);
}

// 5. SHABAASH WINNER FANFARE (shabaash.wav)
{
  const buf = createBuffer(1.55);
  [0.00, 0.14, 0.28, 0.42, 0.56, 0.70].forEach((t, idx) => {
    addDholBass(buf, t, 165 + idx * 6, 48, 0.18, 0.85);
    addTablaSlap(buf, t + 0.07, 580 + idx * 35, 0.08, 0.52);
    addGhungroo(buf, t, 0.09, 0.24);
  });
  const notes = [523.25, 659.25, 783.99, 880.00, 1046.50];
  notes.forEach((f, i) => {
    addReed(buf, i * 0.13, f * 0.96, f, 0.20, 0.42);
  });
  addBrassChord(buf, 0.66, [261.63, 329.63, 392.00, 523.25, 659.25], 0.75, 0.62);
  addCymbal(buf, 0.66, 0.65, 0.45);
  writeWav("shabaash.wav", buf);
}

console.log("Generated Bollywood WAV sounds in:", OUT_DIR);
