// Bollywood Masala Tambola — Local Web + Native macOS Sound Server
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const PORT = parseInt(process.env.PORT || "8765", 10);
const ROOT = __dirname;
const SOUNDS_DIR = path.join(ROOT, "sounds");

const ALLOWED_VOICES = new Set(["Rishi", "Lekha", "Samantha", "Daniel", "Karen", "Fred"]);
const ALLOWED_BEATS = new Set(["dhol", "nagin", "hero", "masala", "shabaash"]);

let activeSayProc = null;
let activeAfplayProc = null;

function stopActiveAudio() {
  if (activeSayProc) {
    try { activeSayProc.kill("SIGKILL"); } catch (_) {}
    activeSayProc = null;
  }
  if (activeAfplayProc) {
    try { activeAfplayProc.kill("SIGKILL"); } catch (_) {}
    activeAfplayProc = null;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 65536) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store"
  });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  // Serve UI
  if (req.method === "GET" && (urlPath === "/" || urlPath === "/index.html")) {
    const file = path.join(ROOT, "index.html");
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(500);
        res.end("Failed to load index.html");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(data);
    });
    return;
  }

  // Serve pre-rendered studio narration MP3 clips
  if (req.method === "GET" && urlPath.startsWith("/clips/") && urlPath.endsWith(".mp3")) {
    const base = path.basename(urlPath, ".mp3");
    if (!/^(0[1-9]|[1-8][0-9]|90)$/.test(base)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const mp3Path = path.join(ROOT, "clips", `${base}.mp3`);
    fs.readFile(mp3Path, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("Clip not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": data.length });
      res.end(data);
    });
    return;
  }

  // Serve WAV sound files for Browser Audio fallback too
  if (req.method === "GET" && urlPath.startsWith("/sounds/") && urlPath.endsWith(".wav")) {
    const base = path.basename(urlPath, ".wav");
    if (!ALLOWED_BEATS.has(base)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const wavPath = path.join(SOUNDS_DIR, `${base}.wav`);
    fs.readFile(wavPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("Sound not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": data.length });
      res.end(data);
    });
    return;
  }

  // Health & available macOS sound capability
  if (req.method === "GET" && urlPath === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      nativeMacAudio: process.platform === "darwin",
      voices: Array.from(ALLOWED_VOICES)
    });
    return;
  }

  // Play Bollywood beat natively on Mac speakers via afplay
  if (req.method === "POST" && urlPath === "/api/beat") {
    try {
      const { style = "dhol", volume = 0.85 } = await readJsonBody(req);
      let beat = String(style);
      if (beat === "random") {
        const list = ["dhol", "nagin", "hero", "masala"];
        beat = list[Math.floor(Math.random() * list.length)];
      }
      if (!ALLOWED_BEATS.has(beat)) beat = "dhol";
      const vol = Math.max(0, Math.min(1.5, Number(volume) || 0.85));
      const wavPath = path.join(SOUNDS_DIR, `${beat}.wav`);

      if (activeAfplayProc) {
        try { activeAfplayProc.kill("SIGKILL"); } catch (_) {}
      }

      const proc = spawn("/usr/bin/afplay", ["-v", vol.toFixed(2), wavPath]);
      activeAfplayProc = proc;
      proc.on("close", () => {
        if (activeAfplayProc === proc) activeAfplayProc = null;
      });
      proc.on("error", () => {});

      sendJson(res, 200, { ok: true, beat });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // Speak Bollywood rhyme & digits natively via macOS `say` (waits until speech finishes!)
  if (req.method === "POST" && urlPath === "/api/speak") {
    try {
      const { text = "", voice = "Rishi", rate = 190 } = await readJsonBody(req);
      const cleanText = String(text).slice(0, 400).trim();
      if (!cleanText) {
        sendJson(res, 200, { ok: true });
        return;
      }
      const chosenVoice = ALLOWED_VOICES.has(voice) ? voice : "Rishi";
      const clampedRate = Math.max(120, Math.min(260, parseInt(rate, 10) || 190));

      if (activeSayProc) {
        try { activeSayProc.kill("SIGKILL"); } catch (_) {}
      }

      const proc = spawn("/usr/bin/say", ["-v", chosenVoice, "-r", String(clampedRate), cleanText]);
      activeSayProc = proc;

      let responded = false;
      const done = (ok, code) => {
        if (responded) return;
        responded = true;
        if (activeSayProc === proc) activeSayProc = null;
        sendJson(res, 200, { ok, code });
      };

      proc.on("close", (code) => done(code === 0, code));
      proc.on("error", () => done(false, -1));
      req.on("close", () => {
        // Client aborted or closed
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // Stop any playing audio immediately
  if (req.method === "POST" && urlPath === "/api/stop") {
    stopActiveAudio();
    sendJson(res, 200, { ok: true });
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
});

process.on("SIGINT", () => { stopActiveAudio(); process.exit(0); });
process.on("SIGTERM", () => { stopActiveAudio(); process.exit(0); });

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Bollywood Tambola Caller running at http://127.0.0.1:${PORT}`);
});
