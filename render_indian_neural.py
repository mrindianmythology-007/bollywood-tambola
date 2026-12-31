#!/usr/bin/env python3
"""
Natural Indian Voiceover Renderer (1–90) for Bollywood Masala Tambola
Uses Microsoft Edge Neural Indian voices:
  - Male:   en-IN-PrabhatNeural (clean, natural Indian male voice — no fake accent, no pitch warping)
  - Female: en-IN-NeerjaNeural  (clean, natural Indian female voice — no fake accent, no pitch warping)
Mixes with clean short Bollywood dhol/tabla beats & exact delayed number repeat into clips/01.mp3..90.mp3.
"""

import asyncio
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
import edge_tts

ROOT = Path("/Users/abhisheksingh/.gemini/antigravity/scratch/bollywood-tambola")
CLIPS_DIR = ROOT / "clips"
SOUNDS_DIR = ROOT / "sounds"
FFMPEG = "/Users/abhisheksingh/.local/bin/ffmpeg"
SR = 44100

MALE_VOICE = "en-IN-PrabhatNeural"
FEMALE_VOICE = "en-IN-NeerjaNeural"

DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

def num_to_words(n: int) -> str:
    if n < 10:
        return DIGIT_WORDS[n]
    if n < 20:
        return TEENS[n - 10]
    t, u = divmod(n, 10)
    return TENS[t] if u == 0 else f"{TENS[t]} {DIGIT_WORDS[u]}"

def load_calls():
    """Load exact CALLS dictionary from index.html via node -> JSON so it's 100% synced."""
    code = """
    const fs = require("fs");
    const html = fs.readFileSync(process.argv[1], "utf8");
    const script = html.match(/<script>([\\s\\S]*?)<\\/script>/)[1];
    const CALLS = eval("(" + script.match(/const CALLS = (\\{[\\s\\S]*?\\});/)[1] + ")");
    console.log(JSON.stringify(CALLS));
    """
    out = subprocess.check_output(["node", "-e", code, str(ROOT / "index.html")], text=True)
    return {int(k): v for k, v in json.loads(out).items()}

# Clean, natural Indian spoken text cleanup so English/Hindi words flow smoothly with zero awkward syllables
SPEECH_REPLACEMENTS = [
    ("Athaarah", "Eighteen"),
    ("Unnees bees", "Nineteen twenty"),
    ("Baais baar", "Twenty-two times"),
    ("Teis saal", "Twenty-three years"),
    ("Chaubees ghante", "Twenty-four hours"),
    ("Pachchees hafte", "Twenty-five weeks"),
    ("Sattais nakshatra", "Twenty-seven stars"),
    ("Athaais retakes", "Twenty-eight retakes"),
    ("Untees pe", "At twenty-nine"),
    ("Ikattees December", "Thirty-first December"),
    ("Battees daant", "Thirty-two teeth"),
    ("Taintees tak", "Up to thirty-three"),
    ("Chautees baar", "Thirty-four times"),
    ("Paintees MM", "Thirty-five MM"),
    ("Chhattees gun", "Thirty-six gun"),
    ("Saintees saal", "Thirty-seven years"),
    ("adtees second", "thirty-eight seconds"),
    ("Adtees second", "Thirty-eight seconds"),
    ("Untaalees thumke", "Thirty-nine thumkas"),
    ("untaalees thumke", "thirty-nine thumkas"),
    ("Iktaalees crore", "Forty-one crore"),
    ("Chawaalees degrees", "Forty-four degrees"),
    ("Paintaalees minute", "Forty-five minute"),
    ("Chhiyaalees dancers", "Forty-six dancers"),
    ("Saintaalees ki", "Forty-seven ki"),
    ("Adtaalees ghante", "Forty-eight hours"),
    ("Ikyaavan rupaye", "Fifty-one rupees"),
    ("Baavan patton", "Fifty-two cards"),
    ("Chauvan gaadiyan", "Fifty-four cars"),
    ("Pachpan mein", "At fifty-five"),
    ("Chhappan bhog", "Fifty-six dishes"),
    ("chhappan bhog", "fifty-six dishes"),
    ("Athaavan minute", "Fifty-eight minute"),
    ("Saath saal", "Sixty years"),
    ("Chausath kalaaon", "Sixty-four arts"),
    ("Bahattar ghante", "Seventy-two hours"),
    ("Sattar-saat", "Seventy-seven"),
    ("Assi hazaar", "Eighty thousand"),
    ("Tiraasi World Cup", "Eighty-three World Cup"),
    ("Chhiyaasi baar", "Eighty-six times"),
    ("Navaasi pe", "At eighty-nine"),
    ("Nabbe pe", "At ninety"),
    ("Khaaa...", "Khaamosh!"),
    ("moosh!", ""),
    ("—", ","),
]

def clean_for_indian_tts(text: str) -> str:
    s = text.strip()
    for old, new in SPEECH_REPLACEMENTS:
        s = s.replace(old, new)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def pick_beat_file(num: int, persona: str) -> Path:
    if num == 88:
        return SOUNDS_DIR / "nagin.wav"
    if persona in ("baburao", "gogo"):
        return SOUNDS_DIR / "masala.wav"
    if persona in ("dharmendra", "amitabh", "gabbar", "mogambo", "sunny", "salman"):
        return SOUNDS_DIR / "hero.wav"
    return SOUNDS_DIR / "dhol.wav"

async def synth_tts(text: str, voice: str, out_mp3: Path, rate: str = "+0%", pitch: str = "+0Hz"):
    for attempt in range(3):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
            await comm.save(str(out_mp3))
            if out_mp3.exists() and out_mp3.stat().st_size > 200:
                return
        except Exception:
            if attempt == 2:
                raise
            await asyncio.sleep(0.6 * (attempt + 1))

def to_clean_wav(in_file: Path, out_wav: Path, trim_silence: bool = True, vol: float = 1.0):
    af = [f"aresample={SR}"]
    if trim_silence:
        af.append("silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB:stop_periods=-1:stop_silence=0.07:stop_threshold=-45dB")
    if abs(vol - 1.0) > 0.01:
        af.append(f"volume={vol:.2f}")
    subprocess.run(
        [FFMPEG, "-y", "-loglevel", "error", "-i", str(in_file), "-ar", str(SR), "-ac", "1", "-af", ",".join(af), str(out_wav)],
        check=True
    )

def make_silence(ms: int, out_wav: Path):
    subprocess.run(
        [FFMPEG, "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=mono", "-t", f"{ms/1000:.3f}", str(out_wav)],
        check=True
    )

def make_short_beat(src_wav: Path, out_wav: Path, max_sec: float = 0.65, vol: float = 0.48):
    subprocess.run(
        [
            FFMPEG, "-y", "-loglevel", "error", "-i", str(src_wav),
            "-t", f"{max_sec:.2f}", "-ar", str(SR), "-ac", "1",
            "-af", f"volume={vol:.2f},afade=t=out:st={max_sec-0.12:.2f}:d=0.12",
            str(out_wav)
        ],
        check=True
    )

async def render_number(num: int, info: dict, work_dir: Path, sem: asyncio.Semaphore):
    pad = f"{num:02d}"
    gender = info.get("gender", "male")
    persona = info.get("persona", "hero")
    voice = FEMALE_VOICE if gender == "female" else MALE_VOICE

    # Subtle natural delivery pacing — NO heavy pitch warping, pure simple Indian voice!
    if persona in ("gabbar", "mogambo", "amitabh", "deepika", "rekha"):
        dlg_rate = "-6%"
    elif persona in ("geet", "basanti", "baburao", "govinda"):
        dlg_rate = "+6%"
    else:
        dlg_rate = "+0%"

    # Build spoken parts
    if num == 3:
        spoken_segments = [
            ("Arrey oh Sambha, kitne aadmi the?", MALE_VOICE, "-6%", 420),
            ("Teen sardar!", MALE_VOICE, "+4%", 360),
            ("Number three!", MALE_VOICE, "+0%", 0),
        ]
    elif num == 76:
        spoken_segments = [
            ("Khaamosh!", MALE_VOICE, "-8%", 360),
            ("Shatrughan Sinha stops all tricks, seventy-six!", MALE_VOICE, "+0%", 0),
        ]
    else:
        raw_lines = info.get("lines") or [info["rhyme"]]
        cleaned = [clean_for_indian_tts(x) for x in raw_lines]
        cleaned = [x for x in cleaned if x]
        spoken_segments = []
        for idx, line in enumerate(cleaned):
            pause = 280 if idx < len(cleaned) - 1 else 0
            spoken_segments.append((line, voice, dlg_rate, pause))

    # Repeated final number segments (with clean delay before final number!)
    if num < 10:
        repeat_prefix = "Single number"
        repeat_final = f"{num_to_words(num)}!"
        repeat_gap = 500
    else:
        d1, d2 = divmod(num, 10)
        repeat_prefix = f"{DIGIT_WORDS[d1]}, {DIGIT_WORDS[d2]}"
        repeat_final = f"Number {num_to_words(num)}!"
        repeat_gap = 600

    async with sem:
        seg_files = []
        idx = 0

        # 1. Clean subtle Bollywood beat intro (~0.62s)
        intro_wav = work_dir / f"n{pad}_intro.wav"
        make_short_beat(pick_beat_file(num, persona), intro_wav, max_sec=0.62, vol=0.45)
        seg_files.append(intro_wav)

        # 2. Natural Indian voice dialogue
        for text, v, rate, pause_ms in spoken_segments:
            mp3_f = work_dir / f"n{pad}_t{idx}.mp3"
            wav_f = work_dir / f"n{pad}_t{idx}.wav"
            idx += 1
            await synth_tts(text, v, mp3_f, rate=rate)
            to_clean_wav(mp3_f, wav_f, trim_silence=True, vol=1.08)
            seg_files.append(wav_f)
            if pause_ms > 0:
                p_wav = work_dir / f"n{pad}_p{idx}.wav"
                idx += 1
                make_silence(pause_ms, p_wav)
                seg_files.append(p_wav)

        # 3. Deliberate 0.85s pause before repeating the final number
        gap_before = work_dir / f"n{pad}_pre.wav"
        make_silence(850, gap_before)
        seg_files.append(gap_before)

        # 4. Crisp repeated number callout (with pause between digits & final number)
        mp3_pre = work_dir / f"n{pad}_r1.mp3"
        wav_pre = work_dir / f"n{pad}_r1.wav"
        await synth_tts(repeat_prefix, voice, mp3_pre, rate="-2%")
        to_clean_wav(mp3_pre, wav_pre, trim_silence=True, vol=1.10)
        seg_files.append(wav_pre)

        gap_mid = work_dir / f"n{pad}_mid.wav"
        make_silence(repeat_gap, gap_mid)
        seg_files.append(gap_mid)

        mp3_fin = work_dir / f"n{pad}_r2.mp3"
        wav_fin = work_dir / f"n{pad}_r2.wav"
        await synth_tts(repeat_final, voice, mp3_fin, rate="-4%")
        to_clean_wav(mp3_fin, wav_fin, trim_silence=True, vol=1.12)
        seg_files.append(wav_fin)

        # Trailing soft breath
        tail = work_dir / f"n{pad}_tail.wav"
        make_silence(220, tail)
        seg_files.append(tail)

        # Stitch & normalize into clips/XX.mp3
        concat_txt = work_dir / f"n{pad}_list.txt"
        concat_txt.write_text("\n".join(f"file '{f}'" for f in seg_files))
        out_mp3 = CLIPS_DIR / f"{pad}.mp3"
        subprocess.run(
            [
                FFMPEG, "-y", "-loglevel", "error",
                "-f", "concat", "-safe", "0", "-i", str(concat_txt),
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-c:a", "libmp3lame", "-b:a", "48k", "-ac", "1", "-ar", str(SR),
                str(out_mp3)
            ],
            check=True
        )
        return pad, out_mp3.stat().st_size

async def main():
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    calls = load_calls()
    if len(sys.argv) > 1:
        nums = [int(x) for x in sys.argv[1].split(",") if x.strip()]
    else:
        nums = list(range(1, 91))

    sem = asyncio.Semaphore(6)
    with tempfile.TemporaryDirectory(prefix="tambola_neural_") as tmp:
        work_dir = Path(tmp)
        tasks = [render_number(n, calls[n], work_dir, sem) for n in nums]
        done_count = 0
        total_bytes = 0
        for coro in asyncio.as_completed(tasks):
            pad, sz = await coro
            done_count += 1
            total_bytes += sz
            if len(nums) <= 10 or done_count % 15 == 0 or done_count == len(nums):
                print(f"Rendered {done_count}/{len(nums)} (last: #{pad}, {total_bytes/1024/1024:.2f} MB total)", flush=True)

if __name__ == "__main__":
    asyncio.run(main())
