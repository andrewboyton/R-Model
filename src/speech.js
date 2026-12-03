/* ------------------------------------------------------------------ */
/* Speech: one voice adapter for every browser                         */
/*                                                                     */
/* 1. Claude voice (claude.ai `tts` capability) when the page has it.   */
/* 2. Otherwise the browser's own Web Speech voices (speechSynthesis), */
/*    which ship in Chrome, Edge, Safari (macOS + iOS), Firefox,        */
/*    Samsung Internet and the Android browsers.                        */
/* 3. If a Claude call is refused mid-session, the same lines are       */
/*    re-spoken by the browser voice and the session stays on it.       */
/* Words always stay on screen; nothing here ever blocks the model.     */
/* ------------------------------------------------------------------ */
import { useEffect, useState } from "react";

export const VOICE_PRESETS = {
  buttery: { rank: 0, pitch: 1.0, rateMul: 1.0, label: "warm" },
  airy: { rank: 1, pitch: 1.18, rateMul: 1.02, label: "light" },
  glassy: { rank: 2, pitch: 1.06, rateMul: 1.06, label: "clear" },
  rounded: { rank: 3, pitch: 0.86, rateMul: 0.95, label: "deep" },
};
const DEAD = new Set(["not_granted", "unavailable", "not_supported"]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function emitter() {
  const subs = new Set();
  return { on(fn) { subs.add(fn); return () => subs.delete(fn); }, emit(v) { subs.forEach((f) => { try { f(v); } catch (e) { /* listener error must not stop speech */ } }); } };
}

/* Break text into pieces Chrome will not cut off (~15 s limit) */
export function chunkText(text, max = 180) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?;:…]+[.!?;:…]*["”’)]?\s*/g) || [clean];
  const out = [];
  let buf = "";
  for (const s of sentences) {
    if ((buf + s).length <= max) { buf += s; continue; }
    if (buf) out.push(buf.trim());
    if (s.length <= max) { buf = s; continue; }
    const words = s.split(" ");
    buf = "";
    for (const w of words) {
      if ((buf + " " + w).length > max && buf) { out.push(buf.trim()); buf = w; } else buf = buf ? buf + " " + w : w;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/* ---------------- Browser engine (Web Speech API) ---------------- */
function createBrowserEngine() {
  const w = typeof window !== "undefined" ? window : null;
  const synth = w && w.speechSynthesis;
  const Utter = w && w.SpeechSynthesisUtterance;
  const supported = !!(synth && Utter && typeof synth.speak === "function");
  const state = emitter();
  const line = emitter();
  const ready = emitter();
  let voices = [];
  let ranked = [];
  let job = 0;
  let keep = [];
  let keepAlive = null;
  let unlocked = false;
  let current = null; // { id, resolve, reject }
  const ua = (w && w.navigator && w.navigator.userAgent) || "";
  const isAndroid = /Android/i.test(ua);
  const isChromeDesktop = /Chrome|Chromium|Edg\//.test(ua) && !isAndroid && !/OPR\//.test(ua);

  const score = (v) => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase();
    const l = (v.lang || "").toLowerCase().replace("_", "-");
    let s = 0;
    if (l.startsWith("en-gb")) s += 40; else if (l.startsWith("en-ie") || l.startsWith("en-au") || l.startsWith("en-nz")) s += 30; else if (l.startsWith("en")) s += 25; else s -= 100;
    if (/natural|neural|premium|enhanced|online/.test(n)) s += 20;
    if (/google/.test(n)) s += 12;
    if (/microsoft (sonia|libby|ryan|maisie|aria|jenny|guy)|daniel|serena|kate|stephanie|arthur|martha/.test(n)) s += 10;
    if (/compact|espeak|robot|whisper|zarvox|bad news|bells|boing|bubbles|cellos|trinoids|organ|jester|superstar|wobble|albert|fred|junior|ralph|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/.test(n)) s -= 60;
    if (v.localService) s += 3;
    return s;
  };
  const load = () => {
    if (!supported) return;
    let vs = [];
    try { vs = synth.getVoices() || []; } catch (e) { vs = []; }
    if (vs.length === voices.length && vs.length) return;
    voices = vs;
    ranked = vs.filter((v) => score(v) > -50).sort((a, b) => score(b) - score(a));
    ready.emit(voices.length);
  };
  if (supported) {
    load();
    try { if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", load); else synth.onvoiceschanged = load; } catch (e) { /* ignore */ }
    // Some engines never fire voiceschanged: poll briefly
    let tries = 0;
    const poll = setInterval(() => { load(); if (voices.length || ++tries > 20) clearInterval(poll); }, 250);
  }

  const pick = (preset) => {
    const p = VOICE_PRESETS[preset] || VOICE_PRESETS.buttery;
    if (!ranked.length) return null;
    // distinct voices where the browser offers them, else pitch carries the difference
    const pool = ranked.slice(0, Math.max(1, Math.min(4, ranked.length)));
    return pool[p.rank % pool.length];
  };

  const stopKeepAlive = () => { if (keepAlive) { clearInterval(keepAlive); keepAlive = null; } };
  const startKeepAlive = () => {
    stopKeepAlive();
    if (!isChromeDesktop) return; // pause/resume breaks Android and Safari
    keepAlive = setInterval(() => {
      try { if (synth.speaking && !synth.paused) { synth.pause(); synth.resume(); } } catch (e) { /* ignore */ }
    }, 10000);
  };

  // iOS/Safari only speak after a gesture: prime once with a silent utterance
  const unlock = () => {
    if (!supported || unlocked) return;
    unlocked = true;
    try { const u = new Utter(" "); u.volume = 0; u.rate = 2; synth.speak(u); } catch (e) { /* ignore */ }
  };
  if (supported && w) {
    const once = () => { unlock(); w.removeEventListener("pointerdown", once, true); w.removeEventListener("keydown", once, true); w.removeEventListener("touchend", once, true); };
    w.addEventListener("pointerdown", once, true);
    w.addEventListener("keydown", once, true);
    w.addEventListener("touchend", once, true);
  }

  const finish = (my, reason) => {
    if (my !== job) return;
    stopKeepAlive();
    keep = [];
    const c = current;
    current = null;
    state.emit({ state: "idle", reason });
    if (c) { if (reason === "completed") c.resolve(); else c.reject({ code: reason }); }
  };

  const stop = () => {
    if (!supported) return;
    const had = !!current;
    const my = job;
    job++;
    try { synth.cancel(); } catch (e) { /* ignore */ }
    stopKeepAlive();
    keep = [];
    const c = current;
    current = null;
    if (had) { state.emit({ state: "idle", reason: "viewer_stopped" }); if (c) c.reject({ code: "viewer_stopped" }); }
    return my;
  };

  const speak = (lines, opts = {}) => {
    if (!supported) return Promise.reject({ code: "not_supported" });
    load();
    const items = (Array.isArray(lines) ? lines : [{ text: String(lines) }]).map((l) => (typeof l === "string" ? { text: l } : l));
    // cancel anything queued (also clears Chrome's stuck queue after a reload)
    if (current) { const c = current; current = null; c.reject({ code: "replaced" }); }
    job++;
    const my = job;
    try { synth.cancel(); } catch (e) { /* ignore */ }
    if (synth.paused) { try { synth.resume(); } catch (e) { /* ignore */ } }
    unlocked = true;

    const queue = [];
    items.forEach((l, li) => {
      const preset = l.voice || opts.voice || "buttery";
      const p = VOICE_PRESETS[preset] || VOICE_PRESETS.buttery;
      const v = pick(preset);
      chunkText(l.text).forEach((t, ci) => queue.push({ t, first: ci === 0, id: l.id, li, v, pitch: p.pitch, rate: clamp((l.rate || opts.rate || 1) * p.rateMul, 0.5, 2) }));
    });
    if (!queue.length) return Promise.resolve();

    return new Promise((resolve, reject) => {
      current = { resolve, reject };
      let started = false;
      state.emit({ state: "speaking" });
      startKeepAlive();
      queue.forEach((q, i) => {
        const u = new Utter(q.t);
        if (q.v) { u.voice = q.v; u.lang = q.v.lang; } else u.lang = "en-GB";
        u.pitch = q.pitch;
        u.rate = q.rate;
        u.volume = 1;
        u.onstart = () => { if (my !== job) return; started = true; if (q.first) line.emit({ id: q.id, line: q.li }); };
        u.onend = () => { if (i === queue.length - 1) finish(my, "completed"); };
        u.onerror = (e) => {
          const err = (e && e.error) || "error";
          if (err === "interrupted" || err === "canceled") return; // our own cancel()
          if (err === "not-allowed") { unlocked = false; finish(my, "no_gesture"); return; }
          if (i === queue.length - 1) finish(my, "completed"); // skip a bad chunk, keep reading
        };
        keep.push(u); // hold references: Chrome drops onend for collected utterances
        try { synth.speak(u); } catch (e) { finish(my, "unavailable"); }
      });
      // Watchdog: some engines silently refuse (no voices, blocked autoplay)
      setTimeout(() => {
        if (my !== job || started) return;
        if (synth.speaking || synth.pending) return; // queued behind a slow start: keep waiting
        finish(my, ranked.length || voices.length ? "no_gesture" : "unavailable");
      }, 4000);
    });
  };

  return {
    kind: "browser",
    supported,
    speak,
    stop,
    onState: state.on,
    onLine: line.on,
    onReady: ready.on,
    voiceName: (preset) => { const v = pick(preset); return v ? v.name : "system default"; },
    voiceCount: () => voices.length,
  };
}

/* ---------------- Unified engine ---------------- */
let ENGINE = null;
export function getSpeech() {
  if (ENGINE) return ENGINE;
  const browser = createBrowserEngine();
  const state = emitter();
  const line = emitter();
  const change = emitter();
  let claude = null; // claude.ai tts namespace
  let claudeDead = false;
  let active = null; // which engine is speaking
  let lastReason = "";

  const pref = () => { try { return localStorage.getItem("rmodel.voice.engine") || "auto"; } catch (e) { return "auto"; } };
  const engineFor = () => {
    const p = pref();
    if (p === "browser" && browser.supported) return "browser";
    if (claude && !claudeDead) return "claude";
    if (browser.supported) return "browser";
    return null;
  };

  browser.onState((s) => { if (active === "browser") { if (s.state === "idle") lastReason = s.reason || ""; state.emit(s); } });
  browser.onLine((l) => { if (active === "browser") line.emit(l); });
  browser.onReady(() => change.emit());

  // Ask claude.ai for its voice; never wait on it to show controls
  if (typeof window !== "undefined" && window.claude && typeof window.claude.use === "function") {
    Promise.resolve()
      .then(() => window.claude.use("tts"))
      .then((t) => {
        if (!t || typeof t.speak !== "function") return;
        claude = t;
        try { t.onState((s) => { if (active === "claude") { if (s.state === "idle") lastReason = s.reason || ""; if (s.state === "idle" && DEAD.has(s.reason)) { claudeDead = true; change.emit(); } state.emit(s); } }); } catch (e) { /* ignore */ }
        try { t.onLine((l) => { if (active === "claude") line.emit(l); }); } catch (e) { /* ignore */ }
        change.emit();
      })
      .catch(() => { /* stay on browser voice */ });
  }

  const api = {
    get engine() { return engineFor(); },
    get available() { return !!engineFor(); },
    get lastReason() { return lastReason; },
    get hasClaude() { return !!claude && !claudeDead; },
    get hasBrowser() { return browser.supported; },
    preference: pref,
    setPreference(p) { try { localStorage.setItem("rmodel.voice.engine", p); } catch (e) { /* ignore */ } change.emit(); },
    label(preset) {
      const e = engineFor();
      if (e === "claude") return `Claude voice: ${preset}`;
      if (e === "browser") return `Browser voice: ${browser.voiceName(preset)}`;
      return "reading aloud not available in this browser";
    },
    speak(lines, opts = {}) {
      const e = engineFor();
      if (!e) return Promise.reject({ code: "not_supported" });
      const norm = (Array.isArray(lines) ? lines : [{ text: String(lines) }]).map((l) => (typeof l === "string" ? { text: l } : l));
      if (e === "claude") {
        active = "claude";
        if (browser.supported) browser.stop();
        return claude.speak(norm.map((l) => { const o = { text: l.text, voice: l.voice || opts.voice || "buttery" }; if (l.rate) o.rate = clamp(l.rate, 0.7, 1.5); if (l.id) o.id = l.id; return o; })).catch((err) => {
          const code = err && err.code;
          // Claude voice refused (Safari, signed out, switched off, failed): fall back once and stay there
          if (browser.supported && (DEAD.has(code) || code === "busy" || code === "error" || !code)) {
            if (DEAD.has(code) || !code) { claudeDead = true; change.emit(); }
            active = "browser";
            return browser.speak(norm, opts);
          }
          throw err;
        });
      }
      active = "browser";
      return browser.speak(norm, opts);
    },
    stop() {
      if (active === "claude" && claude) { try { claude.stop(); } catch (e) { /* ignore */ } }
      browser.stop();
    },
    onState: state.on,
    onLine: line.on,
    onChange: change.on,
    status() {
      return { engine: engineFor(), claude: !!claude, claudeDead, browser: browser.supported, browserVoices: browser.voiceCount(), preference: pref(), lastReason };
    },
  };
  ENGINE = api;
  if (typeof window !== "undefined") window.__rmodelSpeech = api;
  return api;
}

/* React hook: the shared engine, re-rendering when its availability changes */
export function useSpeech() {
  const sp = getSpeech();
  const [, setN] = useState(0);
  useEffect(() => sp.onChange(() => setN((n) => n + 1)), [sp]);
  return sp;
}
