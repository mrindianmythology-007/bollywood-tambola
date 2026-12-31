// Studio Bollywood Tambola Narration Renderer (1–90)
// Renders all 90 Suno-structured narrations with Indian Male (Rishi) & Female (Lekha) voices,
// persona vocal FX (husky Gabbar, booming Mogambo, deep Amitabh, fierce Dharmendra, bubbly Geet, etc.),
// synthesized Bollywood intros/SFX (Harmonica, Nagin Been, Dhol, Ghungroo, Sitar, Brass, Gavel, Applause),
// and the exact delayed repeated number callout into crisp clips/01.mp3 .. clips/90.mp3!

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = __dirname;
const SFX_DIR = path.join(ROOT, "sfx_tmp");
const CLIPS_DIR = path.join(ROOT, "clips");
const WORK_DIR = "/tmp/tambola_render_work";
const FFMPEG = "/Users/abhisheksingh/.local/bin/ffmpeg";
const SR = 44100;

fs.mkdirSync(SFX_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(WORK_DIR, { recursive: true });

// Load CALLS & PERSONAS directly from index.html so narration stays 100% synced
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
const script = scriptMatch[1];
const PERSONAS = eval("(" + script.match(/const PERSONAS = (\{[\s\S]*?\});/)[1] + ")");
const CALLS = eval("(" + script.match(/const CALLS = (\{[\s\S]*?\});/)[1] + ")");

const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function numToWords(n) {
  if (n < 10) return DIGIT_WORDS[n];
  if (n < 20) return TEENS[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  return u === 0 ? TENS[t] : `${TENS[t]} ${DIGIT_WORDS[u]}`;
}

// =========================================================================
// 1. BOLLYWOOD STUDIO SFX SYNTHESIZER (44.1kHz PCM WAV)
// =========================================================================
function createBuf(sec) { return new Float32Array(Math.ceil(sec * SR)); }

function writeWav(filePath, samples) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8);
  b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const s = Math.tanh(samples[i] * 1.15);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, b);
}

function addDhol(buf, t0, f0 = 175, f1 = 50, dur = 0.22, amp = 0.85) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  let p = 0;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const f = f1 + (f0 - f1) * Math.exp(-pr * 8.5);
    p += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-pr * 5.2);
    buf[s0 + i] += (Math.sin(p) + 0.32 * Math.sin(p * 2) * Math.exp(-pr * 10)) * env * amp;
  }
}

function addTabla(buf, t0, freq = 580, dur = 0.10, amp = 0.50) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const f = freq * (0.65 + 0.35 * Math.exp(-pr * 7));
    p1 += (2 * Math.PI * f) / SR; p2 += (2 * Math.PI * f * 1.54) / SR;
    const env = Math.min(1, t / 0.002) * Math.exp(-pr * 8.5);
    const slap = t < 0.012 ? (Math.random() * 2 - 1) * (1 - t / 0.012) * 0.4 : 0;
    buf[s0 + i] += (0.65 * Math.sin(p1) + 0.35 * Math.sin(p2) + slap) * env * amp;
  }
}

function addGhungroo(buf, t0, dur = 0.10, amp = 0.22) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  const freqs = [4120, 5640, 6980, 8450];
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, env = Math.min(1, t / 0.003) * Math.exp(-(t / dur) * 6.5);
    let sig = 0;
    for (const f of freqs) sig += Math.sin(2 * Math.PI * f * t);
    buf[s0 + i] += (sig * 0.22 + (Math.random() * 2 - 1) * 0.12) * env * amp;
  }
}

function addReed(buf, t0, f0, f1, dur = 0.20, amp = 0.36, vib = 6.5) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  let p = 0;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const g = Math.min(1, pr / 0.65);
    const f = (f0 + (f1 - f0) * (g * g * (3 - 2 * g))) * (1 + 0.014 * Math.sin(2 * Math.PI * vib * t));
    p += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t / 0.018) * (pr > 0.78 ? Math.max(0, (1 - pr) / 0.22) : 1);
    const sig = 0.55 * Math.sin(p) + 0.40 * Math.sin(p * 2) + 0.30 * Math.sin(p * 3) + 0.18 * Math.sin(p * 4);
    buf[s0 + i] += sig * env * amp;
  }
}

function addChord(buf, t0, freqs, dur = 0.55, amp = 0.28, bright = true) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const env = Math.min(1, t / 0.04) * Math.exp(-pr * 2.8);
    let sig = 0;
    for (const f of freqs) {
      const p = 2 * Math.PI * f * t;
      sig += bright
        ? (0.55 * Math.sin(p) + 0.30 * Math.sin(p * 2) + 0.18 * Math.sin(p * 3))
        : (0.75 * Math.sin(p) + 0.22 * Math.sin(p * 2));
    }
    buf[s0 + i] += (sig / freqs.length) * env * amp;
  }
}

function addPluck(buf, t0, freq, dur = 0.45, amp = 0.35) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const env = Math.min(1, t / 0.004) * Math.exp(-pr * 5.0);
    const p = 2 * Math.PI * freq * t;
    // Sitar/Mandolin resonant pluck
    const sig = 0.5 * Math.sin(p) + 0.35 * Math.sin(p * 2) + 0.25 * Math.sin(p * 3) * Math.exp(-pr * 3) + 0.15 * Math.sin(p * 4);
    buf[s0 + i] += sig * env * amp;
  }
}

function addBell(buf, t0, freq = 520, dur = 0.75, amp = 0.38) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR, pr = t / dur;
    const env = Math.min(1, t / 0.004) * Math.exp(-pr * 4.2);
    const sig = 0.6 * Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(2 * Math.PI * freq * 2.01 * t) + 0.2 * Math.sin(2 * Math.PI * freq * 2.76 * t);
    buf[s0 + i] += sig * env * amp;
  }
}

function addApplause(buf, t0, dur = 0.75, amp = 0.24) {
  const s0 = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  // Layered micro-claps + warm shimmer
  for (let c = 0; c < 14; c++) {
    const ct = t0 + Math.random() * (dur * 0.65);
    const cs = Math.floor(ct * SR), clen = Math.floor(0.055 * SR);
    let prev = 0;
    for (let i = 0; i < clen && cs + i < buf.length; i++) {
      const t = i / SR, env = Math.exp(-t * 45);
      const w = Math.random() * 2 - 1;
      const bp = w - 0.65 * prev; prev = w;
      buf[cs + i] += bp * env * (amp * 0.45);
    }
  }
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const pr = i / len;
    const env = Math.sin(Math.PI * pr);
    buf[s0 + i] += (Math.random() * 2 - 1) * env * (amp * 0.12);
  }
}

function generateSfxLibrary() {
  // 1. Gabbar Western Harmonica + Tense Tabla
  {
    const b = createBuf(0.95);
    addReed(b, 0.02, 293.66, 293.66, 0.38, 0.30, 5.0);
    addReed(b, 0.02, 349.23, 349.23, 0.38, 0.24, 5.0);
    addReed(b, 0.40, 261.63, 246.94, 0.45, 0.30, 4.5);
    addDhol(b, 0.00, 130, 46, 0.24, 0.65);
    addTabla(b, 0.30, 480, 0.10, 0.42);
    addDhol(b, 0.56, 135, 45, 0.26, 0.72);
    writeWav(path.join(SFX_DIR, "intro_western.wav"), b);
  }
  // 2. Dharmendra Dramatic 70s Brass + Dholak
  {
    const b = createBuf(0.90);
    addTabla(b, 0.00, 500, 0.08, 0.42);
    addTabla(b, 0.10, 580, 0.08, 0.46);
    addTabla(b, 0.20, 660, 0.08, 0.50);
    addDhol(b, 0.30, 165, 44, 0.28, 0.85);
    addChord(b, 0.30, [220, 277.18, 329.63, 440], 0.52, 0.46, true);
    writeWav(path.join(SFX_DIR, "intro_brass.wav"), b);
  }
  // 3. Amitabh Deep Orchestral Swell + Tabla
  {
    const b = createBuf(0.95);
    addChord(b, 0.02, [130.81, 196.00, 261.63, 311.13], 0.78, 0.44, false);
    addDhol(b, 0.04, 140, 44, 0.25, 0.70);
    addTabla(b, 0.42, 520, 0.10, 0.42);
    addDhol(b, 0.60, 150, 42, 0.26, 0.75);
    writeWav(path.join(SFX_DIR, "intro_orchestral.wav"), b);
  }
  // 4. Mogambo Supervillain Timpani + Dark Brass
  {
    const b = createBuf(0.95);
    [0.0, 0.12, 0.24, 0.36].forEach((t, i) => addDhol(b, t, 120 + i * 8, 40, 0.18, 0.65 + i * 0.06));
    addChord(b, 0.42, [110, 130.81, 155.56, 220], 0.50, 0.48, true);
    writeWav(path.join(SFX_DIR, "intro_villain.wav"), b);
  }
  // 5. Sunny Deol / Singham Action Dhol Slam
  {
    const b = createBuf(0.85);
    addDhol(b, 0.00, 170, 42, 0.26, 0.90);
    addDhol(b, 0.22, 185, 45, 0.26, 0.90);
    addChord(b, 0.22, [196, 246.94, 293.66, 392], 0.52, 0.42, true);
    addTabla(b, 0.46, 680, 0.09, 0.55);
    writeWav(path.join(SFX_DIR, "intro_action.wav"), b);
  }
  // 6. SRK / Kajol Romantic Mandolin + Strings
  {
    const b = createBuf(0.95);
    [523.25, 659.25, 783.99, 659.25, 1046.5].forEach((f, i) => addPluck(b, i * 0.12, f, 0.35, 0.32));
    addChord(b, 0.15, [261.63, 329.63, 392.00], 0.72, 0.24, false);
    writeWav(path.join(SFX_DIR, "intro_romance.wav"), b);
  }
  // 7. Baburao / Gogo Comedy Boing + Tabla
  {
    const b = createBuf(0.85);
    addReed(b, 0.00, 280, 740, 0.18, 0.32, 6.0);
    addTabla(b, 0.22, 560, 0.08, 0.48);
    addTabla(b, 0.34, 680, 0.08, 0.52);
    addDhol(b, 0.48, 170, 52, 0.18, 0.76);
    addTabla(b, 0.62, 480, 0.10, 0.55);
    writeWav(path.join(SFX_DIR, "intro_comedy.wav"), b);
  }
  // 8. Govinda / Hero / Diva Bhangra Dhol + Shehnai
  {
    const b = createBuf(0.90);
    addDhol(b, 0.00, 175, 52, 0.20, 0.85);
    addGhungroo(b, 0.00, 0.08, 0.20);
    addTabla(b, 0.14, 580, 0.09, 0.52);
    addDhol(b, 0.28, 190, 62, 0.18, 0.75);
    addTabla(b, 0.40, 700, 0.09, 0.55);
    addDhol(b, 0.52, 170, 48, 0.22, 0.85);
    addReed(b, 0.10, 523.25, 659.25, 0.18, 0.28);
    addReed(b, 0.32, 659.25, 783.99, 0.24, 0.30);
    writeWav(path.join(SFX_DIR, "intro_dance.wav"), b);
  }
  // 9. Madhuri / Basanti Ghungroo + Tabla
  {
    const b = createBuf(0.90);
    [0.0, 0.15, 0.30, 0.45, 0.60].forEach((t, i) => {
      addGhungroo(b, t, 0.09, 0.28);
      if (i % 2 === 0) addDhol(b, t, 165, 56, 0.16, 0.68);
      else addTabla(b, t, 640, 0.08, 0.48);
    });
    addPluck(b, 0.12, 659.25, 0.35, 0.28);
    addPluck(b, 0.42, 783.99, 0.35, 0.30);
    writeWav(path.join(SFX_DIR, "intro_ghungroo.wav"), b);
  }
  // 10. Deepika / Rekha Lush Sitar + Strings
  {
    const b = createBuf(0.95);
    addPluck(b, 0.02, 293.66, 0.50, 0.34);
    addPluck(b, 0.24, 369.99, 0.48, 0.32);
    addPluck(b, 0.46, 440.00, 0.45, 0.34);
    addChord(b, 0.10, [293.66, 369.99, 440.00], 0.78, 0.24, false);
    writeWav(path.join(SFX_DIR, "intro_sitar.wav"), b);
  }
  // 11. Spooky Bhoot Bangla / Bhool Bhulaiyaa Bell + Tabla
  {
    const b = createBuf(0.95);
    addBell(b, 0.02, 415.30, 0.80, 0.42);
    addGhungroo(b, 0.28, 0.12, 0.26);
    addTabla(b, 0.46, 520, 0.10, 0.45);
    addGhungroo(b, 0.60, 0.12, 0.26);
    writeWav(path.join(SFX_DIR, "intro_spooky.wav"), b);
  }
  // 12. Iconic Nagin Dance Been Synth + Dholak
  {
    const b = createBuf(1.05);
    addDhol(b, 0.00, 160, 54, 0.16, 0.76);
    addTabla(b, 0.16, 620, 0.08, 0.48);
    addDhol(b, 0.32, 165, 54, 0.16, 0.76);
    addTabla(b, 0.48, 660, 0.08, 0.50);
    addDhol(b, 0.64, 175, 50, 0.20, 0.82);
    addReed(b, 0.02, 587.33, 622.25, 0.15, 0.42, 7.5);
    addReed(b, 0.17, 622.25, 739.99, 0.16, 0.44, 7.5);
    addReed(b, 0.33, 739.99, 783.99, 0.16, 0.46, 8.0);
    addReed(b, 0.49, 783.99, 739.99, 0.15, 0.42, 7.5);
    addReed(b, 0.64, 739.99, 587.33, 0.34, 0.44, 7.0);
    writeWav(path.join(SFX_DIR, "intro_nagin.wav"), b);
  }
  // 13. Transition Dhol Accent Hit (right before repeated number)
  {
    const b = createBuf(0.42);
    addDhol(b, 0.00, 175, 48, 0.22, 0.88);
    addTabla(b, 0.10, 680, 0.09, 0.56);
    addGhungroo(b, 0.10, 0.10, 0.22);
    writeWav(path.join(SFX_DIR, "sfx_dhol_hit.wav"), b);
  }
  // 14. Outro Celebratory Applause + Sparkle
  {
    const b = createBuf(0.75);
    addApplause(b, 0.00, 0.72, 0.34);
    addPluck(b, 0.05, 880, 0.30, 0.18);
    writeWav(path.join(SFX_DIR, "sfx_outro.wav"), b);
  }
}

// =========================================================================
// 2. PERSONA VOCAL FX PROFILES (Matching Suno Square-Bracket Tone Tags!)
// =========================================================================
const VOICE_FX = {
  gabbar:     { voice: "Rishi", rate: 158, pitch: 0.83, echo: true,  eq: "equalizer=f=220:width_type=o:width=1.5:g=4,equalizer=f=1800:width_type=o:width=1.2:g=3", intro: "intro_western.wav" },
  mogambo:    { voice: "Rishi", rate: 152, pitch: 0.76, echo: true,  eq: "equalizer=f=160:width_type=o:width=1.5:g=6", intro: "intro_villain.wav" },
  amitabh:    { voice: "Rishi", rate: 162, pitch: 0.80, echo: true,  eq: "equalizer=f=180:width_type=o:width=1.5:g=5", intro: "intro_orchestral.wav" },
  dharmendra: { voice: "Rishi", rate: 164, pitch: 0.86, echo: false, eq: "equalizer=f=240:width_type=o:width=1.5:g=4,equalizer=f=2200:width_type=o:width=1.2:g=2", intro: "intro_brass.wav" },
  sunny:      { voice: "Rishi", rate: 184, pitch: 0.90, echo: false, eq: "equalizer=f=260:width_type=o:width=1.5:g=4,equalizer=f=2400:width_type=o:width=1.2:g=3", intro: "intro_action.wav" },
  srk:        { voice: "Rishi", rate: 174, pitch: 0.97, echo: false, eq: "equalizer=f=280:width_type=o:width=1.5:g=2", intro: "intro_romance.wav" },
  salman:     { voice: "Rishi", rate: 170, pitch: 0.90, echo: false, eq: "equalizer=f=200:width_type=o:width=1.5:g=3", intro: "intro_brass.wav" },
  baburao:    { voice: "Rishi", rate: 206, pitch: 1.13, echo: false, eq: "equalizer=f=1600:width_type=o:width=1.2:g=3", intro: "intro_comedy.wav" },
  gogo:       { voice: "Rishi", rate: 192, pitch: 1.09, echo: false, eq: "equalizer=f=1400:width_type=o:width=1.2:g=3", intro: "intro_comedy.wav" },
  govinda:    { voice: "Rishi", rate: 198, pitch: 1.03, echo: false, eq: "equalizer=f=1200:width_type=o:width=1.5:g=2", intro: "intro_dance.wav" },
  hero:       { voice: "Rishi", rate: 184, pitch: 0.98, echo: false, eq: "equalizer=f=300:width_type=o:width=1.5:g=2", intro: "intro_dance.wav" },
  deepika:    { voice: "Lekha", rate: 164, pitch: 0.97, echo: true,  eq: "equalizer=f=350:width_type=o:width=1.5:g=2", intro: "intro_sitar.wav" },
  rekha:      { voice: "Lekha", rate: 160, pitch: 0.94, echo: true,  eq: "equalizer=f=320:width_type=o:width=1.5:g=3", intro: "intro_sitar.wav" },
  vidya:      { voice: "Lekha", rate: 170, pitch: 0.90, echo: true,  eq: "equalizer=f=280:width_type=o:width=1.5:g=3", intro: "intro_spooky.wav" },
  geet:       { voice: "Lekha", rate: 204, pitch: 1.07, echo: false, eq: "equalizer=f=1800:width_type=o:width=1.2:g=2", intro: "intro_dance.wav" },
  basanti:    { voice: "Lekha", rate: 208, pitch: 1.08, echo: false, eq: "equalizer=f=1800:width_type=o:width=1.2:g=2", intro: "intro_ghungroo.wav" },
  kajol:      { voice: "Lekha", rate: 192, pitch: 1.03, echo: false, eq: "equalizer=f=1200:width_type=o:width=1.5:g=2", intro: "intro_romance.wav" },
  madhuri:    { voice: "Lekha", rate: 188, pitch: 1.03, echo: false, eq: "equalizer=f=1500:width_type=o:width=1.5:g=2", intro: "intro_ghungroo.wav" },
  heroine:    { voice: "Lekha", rate: 188, pitch: 1.02, echo: false, eq: "equalizer=f=1200:width_type=o:width=1.5:g=2", intro: "intro_dance.wav" }
};

function renderSpeechSegment(text, opts, outWav) {
  const rawAiff = outWav.replace(/\.wav$/, ".aiff");
  execFileSync("/usr/bin/say", ["-v", opts.voice, "-r", String(opts.rate), "-o", rawAiff, text]);

  const filters = [];
  if (Math.abs(opts.pitch - 1.0) > 0.01) {
    // True pitch shift without altering tempo using asetrate + aresample + atempo
    const newRate = Math.round(SR * opts.pitch);
    const invTempo = Math.max(0.5, Math.min(2.0, 1 / opts.pitch));
    filters.push(`aresample=${SR},asetrate=${newRate},aresample=${SR},atempo=${invTempo.toFixed(4)}`);
  } else {
    filters.push(`aresample=${SR}`);
  }
  if (opts.eq) filters.push(opts.eq);
  if (opts.echo) filters.push("aecho=0.8:0.75:55:0.22");
  // Trim trailing dead silence so our exact dramatic pauses feel razor-sharp
  filters.push("silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB:stop_periods=-1:stop_silence=0.08:stop_threshold=-45dB");
  filters.push("acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.35");

  execFileSync(FFMPEG, [
    "-y", "-loglevel", "error",
    "-i", rawAiff,
    "-ar", String(SR), "-ac", "1",
    "-af", filters.join(","),
    outWav
  ]);
  try { fs.unlinkSync(rawAiff); } catch (_) {}
}

function makeSilenceWav(ms, outWav) {
  const dur = (ms / 1000).toFixed(3);
  execFileSync(FFMPEG, [
    "-y", "-loglevel", "error",
    "-f", "lavfi", "-i", `anullsrc=r=${SR}:cl=mono`,
    "-t", dur, outWav
  ]);
}

function renderOneNumber(num) {
  const pad = String(num).padStart(2, "0");
  const c = CALLS[num];
  const fx = VOICE_FX[c.persona] || VOICE_FX.hero;
  const introFile = num === 88 ? "intro_nagin.wav" : (num === 12 || num === 86 ? "intro_spooky.wav" : fx.intro);

  const parts = [];
  let segIdx = 0;
  const nextWav = () => path.join(WORK_DIR, `n${pad}_s${segIdx++}.wav`);

  // 1. Intro Bollywood SFX
  parts.push(path.join(SFX_DIR, introFile));

  // 2. Spoken narration beats (matching our Suno prompts!)
  if (num === 3) {
    // Special 2-voice Gabbar (husky low) + Sambha (nervous high) scene!
    const w1 = nextWav();
    renderSpeechSegment("Arrey oh Sambha...", fx, w1);
    parts.push(w1);
    const p1 = nextWav(); makeSilenceWav(420, p1); parts.push(p1);

    const w2 = nextWav();
    renderSpeechSegment("Kitne aadmi the?", { ...fx, rate: 150, pitch: 0.80 }, w2);
    parts.push(w2);
    const p2 = nextWav(); makeSilenceWav(460, p2); parts.push(p2);

    const w3 = nextWav();
    renderSpeechSegment("Teen sardar!", { voice: "Rishi", rate: 205, pitch: 1.15, echo: true, eq: "" }, w3);
    parts.push(w3);
    const p3 = nextWav(); makeSilenceWav(360, p3); parts.push(p3);

    const w4 = nextWav();
    renderSpeechSegment("Number three!", { ...fx, rate: 175, pitch: 0.88, echo: false }, w4);
    parts.push(w4);
  } else {
    const beats = Array.isArray(c.lines) && c.lines.length > 0 ? c.lines : [c.rhyme];
    const pauseMs = Math.min(440, Math.max(200, (PERSONAS[c.persona]?.pause || 320) - 60));
    beats.forEach((line, i) => {
      const cleanLine = line.replace(/—/g, ", ");
      const w = nextWav();
      // Slight heroic emphasis on punchline beat
      const isPunch = beats.length > 2 && i === beats.length - 2;
      renderSpeechSegment(cleanLine, {
        ...fx,
        rate: isPunch ? Math.max(145, fx.rate - 10) : fx.rate,
        pitch: isPunch ? Math.min(1.22, fx.pitch + 0.03) : fx.pitch
      }, w);
      parts.push(w);
      if (i < beats.length - 1) {
        const pw = nextWav(); makeSilenceWav(pauseMs, pw); parts.push(pw);
      }
    });
  }

  // 3. Dhol accent hit + Deliberate 0.85s delay before repeating final number!
  parts.push(path.join(SFX_DIR, "sfx_dhol_hit.wav"));
  const preDelay = nextWav(); makeSilenceWav(620, preDelay); parts.push(preDelay);

  // 4. Clear repeated number callout (in matching Male/Female Indian announcer voice)
  const annVoice = c.gender === "female" ? "Lekha" : "Rishi";
  const annFx = { voice: annVoice, rate: 178, pitch: c.gender === "female" ? 1.02 : 0.96, echo: false, eq: "" };

  if (num < 10) {
    const wPre = nextWav();
    renderSpeechSegment("Single number", annFx, wPre);
    parts.push(wPre);
    const wGap = nextWav(); makeSilenceWav(480, wGap); parts.push(wGap);
    const wFin = nextWav();
    renderSpeechSegment(`${numToWords(num)}!`, { ...annFx, rate: 168 }, wFin);
    parts.push(wFin);
  } else {
    const d1 = Math.floor(num / 10), d2 = num % 10;
    const wPre = nextWav();
    renderSpeechSegment(`${DIGIT_WORDS[d1]}, ${DIGIT_WORDS[d2]}`, annFx, wPre);
    parts.push(wPre);
    const wGap = nextWav(); makeSilenceWav(560, wGap); parts.push(wGap);
    const wFin = nextWav();
    renderSpeechSegment(`Number ${numToWords(num)}!`, { ...annFx, rate: 168 }, wFin);
    parts.push(wFin);
  }

  // 5. Outro celebratory applause/sparkle
  parts.push(path.join(SFX_DIR, "sfx_outro.wav"));

  // Concat all parts and encode to crisp normalized 48kbps mono MP3
  const listFile = path.join(WORK_DIR, `concat_${pad}.txt`);
  fs.writeFileSync(listFile, parts.map(p => `file '${p}'`).join("\n"));

  const outMp3 = path.join(CLIPS_DIR, `${pad}.mp3`);
  execFileSync(FFMPEG, [
    "-y", "-loglevel", "error",
    "-f", "concat", "-safe", "0", "-i", listFile,
    "-af", "dynaudnorm=f=150:g=11:p=0.92,alimiter=limit=0.95",
    "-c:a", "libmp3lame", "-b:a", "48k", "-ac", "1", "-ar", "44100",
    outMp3
  ]);

  // Cleanup temp speech segments for this number
  for (const p of parts) {
    if (p.startsWith(WORK_DIR)) {
      try { fs.unlinkSync(p); } catch (_) {}
    }
  }
  try { fs.unlinkSync(listFile); } catch (_) {}
  return outMp3;
}

// Main
generateSfxLibrary();
const onlyArg = process.argv[2];
if (onlyArg) {
  const nums = onlyArg.split(",").map(Number).filter(n => n >= 1 && n <= 90);
  for (const n of nums) {
    const out = renderOneNumber(n);
    console.log(`Rendered #${String(n).padStart(2, "0")} -> ${path.basename(out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
  }
} else {
  let totalBytes = 0;
  for (let n = 1; n <= 90; n++) {
    const out = renderOneNumber(n);
    totalBytes += fs.statSync(out).size;
    if (n % 15 === 0 || n === 1 || n === 90) {
      console.log(`Progress: ${n}/90 clips rendered (${(totalBytes / 1024 / 1024).toFixed(2)} MB so far)`);
    }
  }
  // Cleanup sfx_tmp
  fs.rmSync(SFX_DIR, { recursive: true, force: true });
  console.log(`DONE! Rendered all 90 Bollywood studio MP3 clips (${(totalBytes / 1024 / 1024).toFixed(2)} MB total).`);
}
