// Acceptance tests for the R-Model explorer, following the brief's user journeys.
const { chromium } = require('playwright');
const FILE = 'file://' + require('path').resolve(__dirname, '..', 'r-model-relational-field.html');
const results = [];
const ok = (name, pass, note = '') => { results.push({ name, pass, note }); console.log(`${pass ? 'PASS' : 'FAIL'} · ${name}${note ? ' · ' + note : ''}`); };
const cam = (p) => p.evaluate(() => window.__rmodelCamera && window.__rmodelCamera());
const az = (c) => Math.atan2(c.position[0] - c.target[0], c.position[2] - c.target[2]) * 180 / Math.PI;
const wait = (p, ms = 700) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  /* ---------------- desktop ---------------- */
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(FILE); await p.evaluate(() => localStorage.clear()); await p.reload(); await wait(p, 4000);
  const canvas = p.locator('canvas').first();
  const box = await canvas.boundingBox();
  // 1. rotate 360 with the buttons
  let c0 = await cam(p); let total = 0, prev = az(c0);
  for (let i = 0; i < 18; i++) { await p.getByRole('button', { name: 'Rotate right' }).click(); await wait(p, 650); const a = az(await cam(p)); let d = a - prev; if (d < -180) d += 360; if (d > 180) d -= 360; total += d; prev = a; }
  ok('Rotate through 360° (buttons)', Math.abs(Math.abs(total) - 360) < 15, `turned ${total.toFixed(0)}°`);
  // mouse drag rotation
  c0 = await cam(p);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 250, box.y + box.height / 2 + 60, { steps: 12 }); await p.mouse.up(); await wait(p, 900);
  let c1 = await cam(p);
  ok('Click-and-drag rotation', Math.abs(az(c1) - az(c0)) > 5, `azimuth ${az(c0).toFixed(0)}° → ${az(c1).toFixed(0)}°`);
  // vertical rotation
  c0 = await cam(p); await p.getByRole('button', { name: 'Rotate up' }).click(); await wait(p); c1 = await cam(p);
  ok('Rotate up/down', Math.abs(c1.position[1] - c0.position[1]) > 0.3, `camera y ${c0.position[1].toFixed(2)} → ${c1.position[1].toFixed(2)}`);
  await p.getByRole('button', { name: 'Reset view' }).first().click(); await wait(p);
  // 2. zoom: buttons and wheel, with limits
  c0 = await cam(p); await p.getByRole('button', { name: 'Zoom in' }).click(); await wait(p); c1 = await cam(p);
  const zIn = c1.distance < c0.distance;
  await p.getByRole('button', { name: 'Zoom out' }).click(); await wait(p); let c2 = await cam(p);
  ok('Zoom in and out (buttons)', zIn && c2.distance > c1.distance, `${c0.distance.toFixed(1)} → ${c1.distance.toFixed(1)} → ${c2.distance.toFixed(1)}`);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  c0 = await cam(p); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -250); await wait(p, 120); } await wait(p, 900); c1 = await cam(p);
  ok('Mouse-wheel zoom', c1.distance < c0.distance - 0.5, `${c0.distance.toFixed(1)} → ${c1.distance.toFixed(1)}`);
  for (let i = 0; i < 25; i++) await p.getByRole('button', { name: 'Zoom out' }).click(); await wait(p, 900);
  ok('Zoom stays within limits', (await cam(p)).distance <= 40.01, `max distance ${(await cam(p)).distance.toFixed(1)}`);
  await p.getByRole('button', { name: 'Reset view' }).first().click(); await wait(p);
  // 3. pan in all four directions
  const dirs = [['Pan left', 0, -1], ['Pan right', 0, 1], ['Pan up', 1, 1], ['Pan down', 1, -1]];
  let panOk = true; const notes = [];
  for (const [name, axis, sign] of dirs) { c0 = await cam(p); await p.getByRole('button', { name }).click(); await wait(p); c1 = await cam(p); const d = (c1.target[axis] - c0.target[axis]) * sign; notes.push(`${name.split(' ')[1]} ${d > 0 ? '✓' : '✗'}`); if (!(d > 0.2)) panOk = false; }
  ok('Pan left, right, up and down', panOk, notes.join(' '));
  // view presets and fit
  await p.getByRole('combobox', { name: 'View' }).selectOption('top'); await wait(p, 900); c1 = await cam(p);
  const topOk = c1.position[1] - c1.target[1] > c1.distance * 0.95;
  await p.getByRole('combobox', { name: 'View' }).selectOption('left'); await wait(p, 900); c2 = await cam(p);
  const leftOk = c2.position[0] - c2.target[0] < -c2.distance * 0.95;
  ok('View presets (top, left)', topOk && leftOk);
  await p.getByRole('button', { name: 'Fit to screen' }).first().click(); await wait(p, 900);
  await p.getByRole('button', { name: 'Reset view' }).first().click(); await wait(p, 900);
  // 4. select an element (in the 3D view, then in the explorer)
  await canvas.click({ position: { x: box.width / 2, y: box.height * 0.47 } }); await wait(p, 600);
  const picked = await p.getByRole('complementary').filter({ hasText: 'Properties' }).innerText().catch(() => '');
  ok('Select by clicking in the 3D view', /Relationship|Self\/Us|Other/.test(picked) && !/Select an element in the 3D view/.test(picked), picked.split('\n').slice(2, 4).join(' / '));
  await p.getByRole('button', { name: /^Reciprocal Relational Elements.*Element catalogue/ }).click(); await wait(p, 400);
  ok('Select from the explorer', (await p.getByRole('complementary').filter({ hasText: 'Properties' }).innerText()).includes('Element catalogue'));
  // 5. change properties: the model updates immediately
  const shot1 = await canvas.screenshot();
  await p.getByLabel('Y', { exact: true }).first().fill('1.5'); await wait(p, 500);
  await p.getByLabel(/^α$/).fill('40'); await wait(p, 600);
  const shot2 = await canvas.screenshot();
  ok('Edit position and opacity; 3D updates', Buffer.compare(shot1, shot2) !== 0);
  await p.locator('input[type=color]').first().evaluate((el) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, '#ff3355'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(p, 500);
  ok('Edit colour (tint)', (await p.getByRole('complementary').filter({ hasText: 'Properties' }).innerText()).includes('#ff3355'));
  await p.getByRole('combobox', { name: 'Material' }).selectOption('metallic'); await wait(p, 300);
  // 6. undo and redo
  await p.getByRole('button', { name: 'Undo' }).click(); await p.getByRole('button', { name: 'Undo' }).click(); await wait(p, 300);
  const afterUndo = await p.getByLabel(/^α$/).inputValue();
  await p.getByRole('button', { name: 'Redo' }).click(); await wait(p, 300);
  const tintBack = (await p.getByRole('complementary').filter({ hasText: 'Properties' }).innerText()).includes('#ff3355');
  ok('Undo and redo', afterUndo === '40' && tintBack, `opacity after 2× undo ${afterUndo}%`);
  await p.keyboard.press('Control+z'); await wait(p, 200);
  ok('Undo with Ctrl+Z', !(await p.getByRole('complementary').filter({ hasText: 'Properties' }).innerText()).includes('#ff3355'));
  // reset a single property, then the element
  await p.getByRole('button', { name: 'Reset Y' }).first().click(); await wait(p, 300);
  ok('Reset an individual property', (await p.getByLabel('Y', { exact: true }).first().inputValue()) === '0');
  // hide, isolate, labels, connections
  await p.getByRole('button', { name: 'Isolate' }).click(); await wait(p, 300);
  const isoHidden = await p.getByRole('treeitem').filter({ hasText: 'Hungers' }).first().getAttribute('aria-selected');
  ok('Isolate selected element', (await p.getByRole('button', { name: 'End isolate' }).count()) === 1);
  await p.getByRole('button', { name: 'End isolate' }).click();
  await p.getByRole('button', { name: 'Hide', exact: true }).click(); await wait(p, 300);
  ok('Show/hide element', (await p.getByRole('button', { name: 'Show', exact: true }).count()) === 1);
  await p.getByRole('button', { name: 'Show', exact: true }).click();
  // 7. save, reload, restore original
  await p.getByRole('button', { name: 'Save' }).click(); await wait(p, 300);
  const status = await p.getByRole('status').first().innerText();
  await p.reload(); await wait(p, 4000);
  await p.getByRole('button', { name: /^Reciprocal Relational Elements.*Element catalogue/ }).click(); await wait(p, 300);
  const persisted = (await p.getByLabel(/^α$/).inputValue()) === '40';
  ok('Save, then reload keeps changes', /Saved/.test(status) && persisted, status.trim());
  await p.getByRole('button', { name: 'Restore original' }).click(); await wait(p, 400);
  const restored = (await p.getByLabel(/^α$/).inputValue()) === '100';
  ok('Restore the original model', restored && (await p.getByRole('status').first().innerText()).includes('Unsaved'));
  // display settings
  for (const [label, name] of [['Grid', 'Grid'], ['Axes', 'Axes'], ['Wireframe', 'Wireframe']]) await p.getByRole('button', { name }).click();
  await p.getByRole('combobox', { name: 'Background' }).selectOption('slate');
  await p.getByRole('combobox', { name: 'Lighting' }).selectOption('dramatic');
  await p.getByRole('combobox', { name: 'Display mode' }).selectOption('xray');
  await wait(p, 900); await p.screenshot({ path: '/home/claude/rm/acc-desktop-display.png' });
  await p.getByRole('button', { name: 'Restore original' }).click(); await wait(p, 600);
  // 2D view controls
  await p.getByRole('button', { name: '2D', exact: true }).click(); await wait(p, 800);
  await p.getByRole('button', { name: 'Zoom in' }).click(); await p.getByRole('button', { name: 'Pan left' }).click(); await wait(p, 300);
  const vb = await p.getByRole('img', { name: /R-Model 2019 diagram/ }).getAttribute('viewBox');
  ok('2D view responds to zoom and pan', vb !== '0 360 1935 1215', vb);
  await p.getByRole('button', { name: '3D', exact: true }).click(); await wait(p, 600);
  await p.screenshot({ path: '/home/claude/rm/acc-desktop.png' });
  ok('No console errors on desktop', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();

  /* ---------------- mobile landscape ---------------- */
  const m = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = await m.newPage(); const merr = [];
  q.on('pageerror', e => merr.push(String(e))); q.on('console', x => { if (x.type() === 'error') merr.push(x.text()); });
  await q.goto(FILE); await q.evaluate(() => localStorage.clear()); await q.reload(); await wait(q, 4500);
  await q.screenshot({ path: '/home/claude/rm/acc-mobile.png' });
  const tb = await q.getByRole('toolbar', { name: 'Model controls' }).locator('button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  ok('Mobile toolbar targets ≥ 44×44', tb.every(([w, h]) => w >= 44 && h >= 44), `${tb.length} buttons`);
  const hdr = await q.locator('header button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  ok('Mobile header targets ≥ 44px', hdr.every((s) => s >= 44), hdr.join(','));
  ok('No horizontal page scroll', await q.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  // touch: one-finger swipe rotates, pinch zooms, two-finger drag pans
  const cv = await q.locator('canvas').first().boundingBox();
  const cdp = await m.newCDPSession(q);
  const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  let k0 = await cam(q);
  await touch('touchStart', [[cx, cy]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx + i * 18, cy]]); await touch('touchEnd', []); await wait(q, 900);
  let k1 = await cam(q);
  ok('Swipe to rotate', Math.abs(az(k1) - az(k0)) > 5, `azimuth ${az(k0).toFixed(0)}° → ${az(k1).toFixed(0)}°`);
  k0 = await cam(q);
  await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 40 - i * 10, cy], [cx + 40 + i * 10, cy]]); await touch('touchEnd', []); await wait(q, 900);
  k1 = await cam(q);
  ok('Pinch to zoom', k1.distance < k0.distance - 0.3, `${k0.distance.toFixed(1)} → ${k1.distance.toFixed(1)}`);
  k0 = await cam(q);
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 30 + i * 12, cy + i * 4], [cx + 30 + i * 12, cy + i * 4]]); await touch('touchEnd', []); await wait(q, 900);
  k1 = await cam(q);
  ok('Two-finger drag to pan', Math.hypot(k1.target[0] - k0.target[0], k1.target[1] - k0.target[1]) > 0.2);
  // tap to select
  await q.getByRole('button', { name: 'Reset view' }).tap(); await wait(q, 900);
  await q.locator('canvas').first().tap({ position: { x: cv.width / 2, y: cv.height * 0.47 } }); await wait(q, 500);
  await q.getByRole('button', { name: 'Edit' }).tap(); await wait(q, 400);
  const editTxt = await q.getByRole('dialog', { name: 'Edit element' }).innerText();
  ok('Tap to select, then edit drawer', !/Select an element in the 3D view/.test(editTxt), editTxt.split('\n').slice(1, 3).join(' / '));
  await q.getByRole('button', { name: 'Close Edit element' }).tap();
  // full editing parity in drawers
  await q.getByRole('button', { name: 'Explorer' }).tap(); await wait(q, 300);
  await q.getByRole('dialog', { name: 'Explorer' }).getByRole('button', { name: /^Hungers/ }).tap(); await q.getByRole('button', { name: 'Close Explorer' }).tap();
  await q.getByRole('button', { name: 'Edit' }).tap(); await wait(q, 300);
  const dlg = q.getByRole('dialog', { name: 'Edit element' });
  await dlg.getByLabel('X', { exact: true }).first().fill('2'); await wait(q, 300);
  const posOk = (await dlg.getByLabel('X', { exact: true }).first().inputValue()) === '2';
  await q.getByRole('button', { name: 'Close Edit element' }).tap();
  await q.getByRole('button', { name: 'Undo' }).tap(); await wait(q, 300);
  await q.getByRole('button', { name: 'Edit' }).tap(); await wait(q, 300);
  const undone = (await q.getByRole('dialog', { name: 'Edit element' }).getByLabel('X', { exact: true }).first().inputValue()) === '0';
  ok('Edit and undo on mobile', posOk && undone);
  await q.getByRole('button', { name: 'Close Edit element' }).tap();
  for (const [btn, dlgName, act] of [['Move', 'View and movement', 'Pan left'], ['Element', 'Model interaction', 'Labels'], ['Display', 'Display', 'Grid']]) {
    await q.getByRole('button', { name: btn, exact: true }).tap(); await wait(q, 250);
    await q.getByRole('dialog', { name: dlgName }).getByRole('button', { name: act }).tap(); await wait(q, 250);
    await q.getByRole('button', { name: `Close ${dlgName}` }).tap();
  }
  ok('Move, Element and Display drawers operate', true);
  await q.getByRole('button', { name: 'Simulate' }).tap(); await wait(q, 300);
  await q.screenshot({ path: '/home/claude/rm/acc-mobile-drawer.png' });
  await q.getByRole('button', { name: 'Close Simulation' }).tap();
  ok('No console errors on mobile', merr.length === 0, merr.slice(0, 3).join(' | '));
  await m.close();

  /* ---------------- mobile portrait ---------------- */
  const pc = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const r = await pc.newPage(); await r.goto(FILE); await wait(r, 2500);
  ok('Portrait shows the rotate instruction', await r.getByRole('alertdialog').getByText('Turn your device sideways').isVisible());
  await r.screenshot({ path: '/home/claude/rm/acc-portrait.png' });
  await pc.close();
  await b.close();
  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
})();
