# 🎬 Bollywood Masala Tambola Caller (1–90)

An automated, random, non-repetitive **1–90 Tambola / Housie caller** with funny rhythmic Bollywood dialogue & song calls, synthesized Bollywood beats (**Bhangra Dhol + Shehnai**, **Shaadi Nagin Dance**, **Filmi Hero Brass**, **Comedy Masala Rimshot**, and **Shabaash!** fanfare), and voice announcements.

## Features
- **Guaranteed Random & Non-Repetitive (1–90):** Uses `crypto.getRandomValues` Fisher–Yates shuffling.
- **90 Bollywood Rhythmic Calls:** Original Bollywood dialogue & song rhymes for every single number 1–90.
- **iPhone & Mobile Ready:** Unlocks iOS Safari Web Audio & Speech Synthesis on tap, preloads 44.1 kHz `.wav` Bollywood rhythm beats, keeps the screen awake with Wake Lock during Auto-Call, and fits all 90 numbers cleanly on mobile screens.
- **Interactive Master Board & Ticket Verifier:** Tap any called number for an audio encore, or verify Early Five / Lines / Full House claims with automatic Shabaash! fanfare.

## Local Mac Server (Optional)
```bash
node generate_sounds.js
node server.js
# Open http://127.0.0.1:8765
```
