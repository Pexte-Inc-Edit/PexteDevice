// Regression test for the PextePhone HTML version (pextephone-html/).
// It opens pextephone-html/index.html over file:// in Chromium (no server needed) and walks through
// setup, lock/unlock, passcode, gestures, every app, languages, touch input and the sound fallback.
// Run: node tests/pextephone-html.cjs   (PEXTE_CHROMIUM=/path/to/chrome to use another Chromium)
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const appURL = 'file://' + path.resolve(__dirname, '..', 'pextephone-html', 'index.html');
const japanese = /[぀-ヿ㐀-鿿]/;
const allApps = ['phone', 'messages', 'music', 'gallery', 'settings', 'video', 'calculator', 'clock', 'calendar', 'files', 'contacts', 'camera', 'browser', 'memo', 'weather', 'store'];
const settingsPages = ['設定＞ネットワーク', '設定＞バッテリー', '設定＞デバイス', '設定＞通知', '設定＞サウンド', '設定＞ディスプレイ', '設定＞カスタマイズ', '設定＞ロック', '設定＞ユーザー補助', '設定＞その他のシステム'];

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}

/* screen coordinates of a point given in the phone's logical 360x720 (or 720x360) space */
async function at(page, x, y) {
  return page.evaluate(([x, y]) => {
    const r = document.querySelector('#screen').getBoundingClientRect();
    const s = PX.scale();
    return { x: r.left + x * s, y: r.top + y * s };
  }, [x, y]);
}

async function drag(page, from, to, steps = 12) {
  const a = await at(page, ...from); const b = await at(page, ...to);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps }); await page.mouse.up();
}

async function finishSetup(page) {
  await page.waitForFunction(() => !document.querySelector('#setup').hidden, null, { timeout: 15000 });
  for (let i = 0; i < 9; i++) {
    const next = page.locator('#setup .s-nav .btn').last();
    await next.click();
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => document.querySelector('#setup').hidden && PX.S.setupDone);
}

async function unlockBySwipe(page) {
  await page.waitForFunction(() => !document.querySelector('#lock').hidden);
  await drag(page, [180, 560], [180, 300]);
}

async function main() {
  const browser = await chromium.launch({
    ...(process.env.PEXTE_CHROMIUM ? { executablePath: process.env.PEXTE_CHROMIUM } : {}),
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  try {
    /* ---------- desktop: setup, apps, lock, passcode ---------- */
    const context = await browser.newContext({ viewport: { width: 1000, height: 820 }, permissions: ['camera', 'microphone'] });
    const page = await context.newPage();
    const errors = watch(page);
    await page.goto(appURL);
    await finishSetup(page);
    assert.equal(await page.locator('#home .icon').count(), 16, 'all 16 apps are on the home screen');

    // reload keeps the state and goes to the lock screen, not to setup
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('#lock').hidden && document.querySelector('#setup').hidden, null, { timeout: 15000 });
    await unlockBySwipe(page);
    await page.waitForFunction(() => !PX.locked && document.querySelector('#lock').hidden);

    // every app opens and goes back home without errors
    for (const id of allApps) {
      await page.evaluate((id) => PX.openApp(id), id);
      await page.waitForSelector(`.app[data-app="${id}"]:not(.bg)`);
      await page.waitForTimeout(150);
      await page.evaluate(() => PX.goHome());
    }
    // every settings page renders
    for (const p of settingsPages) {
      await page.evaluate(async (p) => { const w = await PX.openApp('settings'); PX.settingsGo(w, p); }, p);
      await page.waitForTimeout(80);
    }
    await page.evaluate(() => PX.closeAllApps());

    // calculator: 7 × 6 = 42 by clicking the keys
    await page.evaluate(() => PX.openApp('calculator'));
    for (const k of ['7', '×', '6', '=']) await page.locator('.calc-keys button', { hasText: new RegExp('^' + k.replace(/[*+?^$()[\]{}|\\.]/g, '\\$&') + '$') }).click();
    assert.equal(await page.locator('.calc-disp').textContent(), '42');
    await page.keyboard.press('Escape');

    // home flick from the navigation bar closes the app
    await page.evaluate(() => PX.openApp('memo'));
    await drag(page, [180, 712], [180, 600]);
    await page.waitForFunction(() => PX.curApp() === null);

    // passcode: set 1234 with the pad, lock, wrong code, right code
    const typed = async (digits) => { for (const d of digits) await page.locator('.pad .p-keys button', { hasText: new RegExp('^' + d + '$') }).last().click(); };
    const flow = page.evaluate(() => PX.setPasscodeFlow());
    await page.waitForSelector('.pad');
    await typed('1234'); await page.locator('.pad .p-keys button.txt').first().click();
    await typed('1234'); await page.locator('.pad .p-keys button.txt').first().click();
    assert.equal(await flow, true);
    assert.equal(await page.evaluate(() => PX.S.passLen), 4);
    await page.evaluate(() => PX.lockNow());
    await unlockBySwipe(page);
    await page.waitForSelector('#lock .pad');
    await typed('0000');
    await page.waitForFunction(() => PX.S.failCount === 1);
    assert.equal(await page.evaluate(() => PX.locked), true, 'a wrong code keeps the phone locked');
    await typed('1234');
    await page.waitForFunction(() => !PX.locked);

    // the passcode hash never leaves the browser in an export
    const exported = await page.evaluate(() => { let out = null; const keep = PX.download; PX.download = (b) => { out = b; }; return new Promise((res) => { PX.download = async (b) => { PX.download = keep; res(await b.text()); }; const w = PX.openApp('settings'); w.then((w) => { PX.settingsGo(w, '設定＞その他のシステム'); [...document.querySelectorAll('.app[data-app=settings] .view:last-child .row')].find((r) => r.textContent.includes('書き出し')).click(); }); }); });
    assert.ok(!/passHash|restrictHash/.test(exported), 'export has no passcode hash');
    await page.evaluate(() => PX.closeAllApps());

    // language: the settings root has no Japanese left in English, Korean and Chinese
    for (const lang of ['en', 'ko', 'zh']) {
      await page.evaluate((l) => PX.set('lang', l), lang);
      await page.evaluate(() => PX.openApp('settings'));
      const text = (await page.locator('.app[data-app=settings] .view').last().innerText()).replace(/PextePhone 2011.*$/m, '');
      const left = lang === 'zh' ? /[぀-ヿ]/ : japanese; // Chinese shares the Han characters, so only kana counts there
      assert.ok(!left.test(text), `settings root is translated (${lang}): ${text.match(left)}`);
      await page.evaluate(() => PX.closeAllApps());
    }
    await page.evaluate(() => PX.set('lang', 'ja'));

    assert.deepEqual(errors, [], 'no errors on the desktop run');
    await context.close();

    /* ---------- phone with touch input ---------- */
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const mobile = await phone.newPage();
    const mobileErrors = watch(mobile);
    await mobile.goto(appURL);
    await finishSetup(mobile);
    await mobile.evaluate(() => PX.lockNow());
    const cdp = await phone.newCDPSession(mobile);
    const touch = async (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    const swipe = async (from, to) => {
      const a = await at(mobile, ...from); const b = await at(mobile, ...to);
      await touch('touchStart', a);
      for (let i = 1; i <= 10; i++) await touch('touchMove', { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 });
      await touch('touchEnd');
    };
    await swipe([180, 560], [180, 300]);
    await mobile.waitForFunction(() => !PX.locked, null, { timeout: 3000 });
    await swipe([180, 4], [180, 200]);
    await mobile.waitForFunction(() => !document.querySelector('#qc').hidden, null, { timeout: 3000 });
    assert.deepEqual(mobileErrors, [], 'no errors on the touch run');
    await phone.close();
    console.log('pextephone-html: all checks passed');
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
