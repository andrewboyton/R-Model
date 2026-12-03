// Voice tests: every speech path the model can meet in a real browser.
// Browser profiles are simulated with a scripted speechSynthesis so the run is deterministic.
const pw = require('playwright');
const ENGINE = process.env.BROWSER || 'chromium'; // chromium | firefox | webkit
const FILE = 'file://' + require('path').resolve(__dirname, '..', 'r-model-relational-field.html');
const results = [];
const ok = (name, pass, note = '') => { results.push({ name, pass, note }); console.log(`${pass ? 'PASS' : 'FAIL'} · ${name}${note ? ' · ' + note : ''}`); };
const wait = (p, ms = 700) => p.waitForTimeout(ms);

// profile: { synth: 'chrome'|'firefox'|'safari'|'none', voices: n, claude: null|'ok'|'refuse'|'hang' }
const stub = (profile) => {
  window.__spoken = []; window.__claudeSpoken = []; window.__cancels = 0;
  if (profile.claude) {
    const subsS = new Set(), subsL = new Set();
    const tts = {
      speak(lines) {
        if (profile.claude === 'refuse') return Promise.reject({ code: 'not_granted' });
        window.__claudeSpoken.push(lines);
        subsS.forEach(f => f({ state: 'speaking' }));
        return new Promise(r => { let i = 0; const step = () => { if (i < lines.length) { subsL.forEach(f => f({ id: lines[i].id, line: i })); i++; setTimeout(step, 40); } else { subsS.forEach(f => f({ state: 'idle', reason: 'completed' })); r(); } }; step(); });
      },
      stop() { subsS.forEach(f => f({ state: 'idle', reason: 'viewer_stopped' })); },
      onState(f) { subsS.add(f); return () => subsS.delete(f); },
      onLine(f) { subsL.add(f); return () => subsL.delete(f); },
    };
    window.claude = { use: (n) => profile.claude === 'hang' ? new Promise(() => {}) : Promise.resolve(n === 'tts' ? tts : null) };
  }
  if (profile.synth === 'none') { try { delete window.speechSynthesis; } catch (e) {} Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true }); return; }
  const mk = (name, lang) => ({ name, lang, voiceURI: name, localService: true, default: false });
  const all = [mk('Google UK English Female', 'en-GB'), mk('Google UK English Male', 'en-GB'), mk('Daniel', 'en-GB'), mk('Samantha', 'en-US'), mk('Thomas', 'fr-FR'), mk('Zarvox', 'en-US')].slice(0, profile.voices ?? 6);
  let loaded = profile.synth !== 'firefox' && profile.synth !== 'chrome' ? all : [];
  const listeners = [];
  let queue = [], busy = false, unlocked = profile.synth !== 'safari';
  class U { constructor(t) { this.text = t; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.lang = ''; } }
  const run = () => {
    if (busy || !queue.length) return; busy = true;
    const u = queue.shift();
    setTimeout(() => { if (u.__dead) { busy = false; return run(); } u.onstart && u.onstart({}); if (u.text.trim()) window.__spoken.push({ text: u.text, voice: u.voice && u.voice.name, pitch: u.pitch, rate: u.rate, volume: u.volume }); setTimeout(() => { busy = false; if (!u.__dead) u.onend && u.onend({}); run(); }, window.__uttMs || 25); }, 10);
  };
  const synth = {
    get speaking() { return busy; }, get pending() { return queue.length > 0; }, paused: false,
    getVoices: () => loaded,
    speak(u) {
      if (!unlocked) { if (!navigator.userActivation || navigator.userActivation.isActive) unlocked = true; else { setTimeout(() => u.onerror && u.onerror({ error: 'not-allowed' }), 5); return; } }
      queue.push(u); run();
    },
    cancel() { window.__cancels++; queue.forEach(u => { u.__dead = true; u.onerror && u.onerror({ error: 'canceled' }); }); queue = []; },
    pause() { this.paused = true; }, resume() { this.paused = false; },
    addEventListener(t, f) { if (t === 'voiceschanged') listeners.push(f); },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U, configurable: true });
  if (profile.synth === 'chrome') setTimeout(() => { loaded = all; listeners.forEach(f => f()); }, 300); // async + event
  if (profile.synth === 'firefox') setTimeout(() => { loaded = all; }, 600); // async, no event
};

async function open(b, profile, viewport = { width: 1600, height: 1000 }, extra = {}) {
  const ctx = await b.newContext({ viewport, ...extra });
  await ctx.addInitScript(stub, profile);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(FILE); await wait(p, 3500);
  return { p, ctx, errs };
}
const voiceOn = async (p) => { await p.getByRole('switch', { name: /Inner voice/ }).click(); await wait(p, 1500); };
const shown = (p) => p.locator('[aria-live=polite]').last().locator(':scope > div').count();
const spokeAll = async (p) => { const n = await shown(p); let k = 0; for (let i = 0; i < 40; i++) { k = await p.evaluate(() => window.__spoken.length); if (n >= 1 && k >= n) break; await p.waitForTimeout(250); } return { pass: n >= 1 && k >= n, note: `${k} utterances for ${n} lines` }; };
const footer = (p) => p.locator('text=/words: /').first().textContent();

(async () => {
  const b = await pw[ENGINE].launch(ENGINE === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } : {});
  console.log(`Voice tests in ${ENGINE}`);

  // 1. Self-hosted site in Chrome/Edge (no window.claude): browser voice
  {
    const { p, ctx, errs } = await open(b, { synth: 'chrome', claude: null });
    await voiceOn(p);
    let s = await p.evaluate(() => window.__spoken);
    let r = await spokeAll(p);
    ok('Chrome, self-hosted: inner voice speaks with browser voice', r.pass, r.note);
    ok('Chrome: picks an English (en-GB first) voice, never a novelty one', s.every(u => u.voice && !/Zarvox|Thomas/.test(u.voice)), [...new Set(s.map(u => u.voice))].join(', '));
    ok('Chrome: footer names the browser voice', /Browser voice: /.test(await footer(p)), await footer(p));
    ok('Chrome: voice picker shown', await p.getByRole('combobox', { name: 'Voice', exact: true }).isVisible());
    // every voice option produces audibly different settings
    const sig = {};
    for (const v of ['buttery', 'airy', 'glassy', 'rounded']) {
      await p.getByRole('combobox', { name: 'Voice', exact: true }).selectOption(v);
      await p.evaluate(() => { window.__spoken = []; });
      await p.getByRole('button', { name: 'Speak now' }).click(); await wait(p, 1500);
      const u = (await p.evaluate(() => window.__spoken))[0] || {};
      sig[v] = `${u.voice}|${u.pitch}`;
    }
    ok('All four voice options speak and sound different', Object.values(sig).every(x => !x.startsWith('undefined')) && new Set(Object.values(sig)).size === 4, JSON.stringify(sig));
    // channels: untick everything except Body
    for (const c of ['Said aloud', 'Thoughts', 'Emotions']) await p.getByRole('checkbox', { name: c }).uncheck();
    await p.evaluate(() => { window.__spoken = []; });
    await p.getByRole('button', { name: 'Speak now' }).click(); await wait(p, 1200);
    s = await p.evaluate(() => window.__spoken);
    ok('Channel checkboxes limit what is spoken', s.length >= 1 && s.every(u => u.rate < 0.95), `${s.length} utterance(s), rates ${s.map(u => u.rate.toFixed(2)).join(',')}`);
    for (const c of ['Said aloud', 'Thoughts', 'Emotions']) await p.getByRole('checkbox', { name: c }).check();
    // whose voice
    await p.getByRole('combobox', { name: 'Whose inner voice' }).selectOption('other');
    await p.evaluate(() => { window.__spoken = []; });
    await p.getByRole('button', { name: 'Speak now' }).click(); await wait(p, 1500);
    r = await spokeAll(p);
    ok('Switching to Other(s) speaks their voice', r.pass && /Other/.test(await footer(p)), r.note);
    // stop
    await p.evaluate(() => { window.__spoken = []; window.__uttMs = 1500; window.__cancels = 0; });
    await p.getByRole('button', { name: 'Speak now' }).click(); await wait(p, 300);
    const stopBtn = p.getByRole('button', { name: 'Stop', exact: true });
    const sawStop = await stopBtn.isVisible().catch(() => false);
    if (sawStop) await stopBtn.click({ timeout: 3000 });
    await wait(p, 300);
    const gone = !(await stopBtn.isVisible().catch(() => false));
    await p.evaluate(() => { window.__uttMs = 25; });
    const c0 = await p.evaluate(() => window.__cancels);
    ok('Stop button appears while speaking and cancels speech', sawStop && c0 > 0 && gone, `cancel calls ${c0}, button gone ${gone}`);
    // Voices tab Hear
    await p.getByRole('tab', { name: 'Simulation', exact: true }).first().click(); await wait(p, 400);
    await p.getByRole('tab', { name: 'Voices', exact: true }).first().click(); await wait(p, 500);
    const hear = p.getByRole('button', { name: /^Hear / });
    const nHear = await hear.count();
    await p.evaluate(() => { window.__spoken = []; });
    if (nHear) { await hear.first().click(); await wait(p, 1500); }
    ok('Voices tab: Hear buttons shown and speak', nHear > 0 && (await p.evaluate(() => window.__spoken.length)) > 0, `${nHear} Hear buttons`);
    ok('Chrome: no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // 2. Safari / iOS: speech only after a gesture; voices ready at once
  {
    const { p, ctx, errs } = await open(b, { synth: 'safari', claude: null }, { width: 844, height: 390 }, ENGINE === 'firefox' ? { hasTouch: true } : { isMobile: true, hasTouch: true });
    await voiceOn(p);
    const r = await spokeAll(p);
    ok('Safari/iOS: speaks after the tap (gesture unlock)', r.pass, r.note);
    ok('Safari/iOS: no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // 3. Firefox: voices arrive late with no voiceschanged event
  {
    const { p, ctx } = await open(b, { synth: 'firefox', claude: null });
    await voiceOn(p);
    const s = await p.evaluate(() => window.__spoken);
    ok('Firefox: late voices are found by polling', (await spokeAll(p)).pass && !!s[0].voice, `voice ${s[0] && s[0].voice}`);
    await ctx.close();
  }

  // 4. claude.ai with a working Claude voice: Claude voice preferred
  {
    const { p, ctx } = await open(b, { synth: 'chrome', claude: 'ok' });
    await voiceOn(p);
    const cs = await p.evaluate(() => window.__claudeSpoken);
    const bs = await p.evaluate(() => window.__spoken);
    ok('claude.ai: Claude voice used when available', cs.length === 1 && bs.length === 0 && cs[0][0].voice === 'buttery', `claude lines ${cs[0] && cs[0].length}`);
    ok('claude.ai: footer names the Claude voice', /Claude voice: buttery/.test(await footer(p)), await footer(p));
    await p.getByRole('combobox', { name: 'Voice source' }).selectOption('browser');
    await p.evaluate(() => { window.__spoken = []; });
    await p.getByRole('button', { name: 'Speak now' }).click(); await wait(p, 1500);
    ok('claude.ai: Voice source switch moves to browser voice', (await spokeAll(p)).pass && /Browser voice/.test(await footer(p)), await footer(p));
    await p.evaluate(() => localStorage.removeItem('rmodel.voice.engine'));
    await ctx.close();
  }

  // 5. claude.ai where the Claude voice is refused (Safari tab, switched off): automatic fallback
  {
    const { p, ctx } = await open(b, { synth: 'chrome', claude: 'refuse' });
    await voiceOn(p);
    const bs = await p.evaluate(() => window.__spoken);
    ok('Claude voice refused → same words spoken by browser voice', (await spokeAll(p)).pass, (await spokeAll(p)).note);
    ok('After refusal the footer shows the browser voice', /Browser voice/.test(await footer(p)), await footer(p));
    await ctx.close();
  }

  // 6. claude.use never answers: controls still work straight away
  {
    const { p, ctx } = await open(b, { synth: 'chrome', claude: 'hang' });
    await voiceOn(p);
    ok('Claude voice lookup hanging does not block speech', (await spokeAll(p)).pass, (await spokeAll(p)).note);
    await ctx.close();
  }

  // 7. No speech engine at all: words still shown, honest message, no crash
  {
    const { p, ctx, errs } = await open(b, { synth: 'none', claude: null });
    await voiceOn(p);
    ok('No speech engine: words still appear on screen', (await shown(p)) >= 1, `${await shown(p)} lines`);
    ok('No speech engine: footer says reading aloud is unavailable', /not available/.test(await footer(p)), await footer(p));
    ok('No speech engine: no voice controls and no page errors', !(await p.getByRole('combobox', { name: 'Voice', exact: true }).count()) && errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // 8. The browser's own speech API (unstubbed): adapter must not throw
  {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(FILE); await wait(p, 3500); await voiceOn(p); await wait(p, 4500);
    const st = await p.evaluate(() => window.__rmodelSpeech && window.__rmodelSpeech.status());
    ok(`Real ${ENGINE} speech API: runs without errors`, errs.length === 0 && !!st, JSON.stringify(st));
    await ctx.close();
  }

  await b.close();
  const f = results.filter(r => !r.pass).length;
  console.log(`\n${results.length - f}/${results.length} voice tests passed`);
  process.exit(f ? 1 : 0);
})();
