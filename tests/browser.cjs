const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.PEXTE_URL || 'http://127.0.0.1:3000/web/';
const dimensions = [[1080, 720], [720, 1080], [360, 720], [720, 360]];
const models = [['A', 'index.html', '4.4.3', '4.5.0'], ['B', 'device-b.html', '5.0.1', '5.1.0'], ['C', 'device-c.html', '5.0.1', '5.1.0']];
const stock = ['マップ', 'カメラ', 'ファイル', 'メモ', 'アップデート', '開発履歴', 'クラッシュログ', 'PenguinMod'];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor();
const url = path => new URL(path, base).href;

async function fits(page) {
  const bounds = await page.evaluate(() => {
    const content = document.querySelector('.device-content');
    const device = document.querySelector('.device').getBoundingClientRect();
    const navigation = document.querySelector('.device-nav').getBoundingClientRect();
    const header = document.querySelector('.workspace-header').getBoundingClientRect();
    const footer = document.querySelector('.workspace-footer').getBoundingClientRect();
    return {
      viewportWidth: document.documentElement.scrollWidth <= innerWidth,
      contentWidth: content.scrollWidth <= content.clientWidth + 1,
      navigation: navigation.bottom <= device.bottom && navigation.height >= 34,
      layout: header.bottom <= device.top && device.bottom <= footer.top && footer.bottom <= innerHeight + 1
    };
  });
  assert.deepEqual(bounds, { viewportWidth: true, contentWidth: true, navigation: true, layout: true });
}

async function createFile(page, title, html) {
  await button(page, '新規アプリファイル').click();
  await page.getByLabel('ファイル名', { exact: true }).fill(title);
  await page.getByLabel('HTML', { exact: true }).fill(html);
  await button(page, '作成する').click();
  await button(page, title + '.html').waitFor();
}

async function verifyRelease(page, previous, next) {
  const version = page.locator('#version-label');
  assert.equal(await version.textContent(), 'Pexte OS ' + previous);
  await button(page, 'アップデート').click();
  await button(page, '更新を確認').click();
  await button(page, 'ダウンロード').click();
  await button(page, '適用する').click();
  await page.waitForFunction(value => document.querySelector('#version-label').textContent === 'Pexte OS ' + value, next);
  await page.reload();
  assert.equal(await version.textContent(), 'Pexte OS ' + next);
  await button(page, 'アップデート').click();
  await button(page, '前のバージョンに戻す').click();
  await page.waitForFunction(value => document.querySelector('#version-label').textContent === 'Pexte OS ' + value, previous);
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PEXTE_CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  });
  try {
    const context = await browser.newContext({ permissions: ['camera'] });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const status = page.locator('#status-bar');
    const stockList = page.getByRole('list', { name: '標準アプリ', exact: true });

    for (const [id, path, previous, next] of models) {
      for (const [width, height] of dimensions) {
        await page.setViewportSize({ width, height });
        await page.goto(url(path));
        await heading(page, 'Pexte Device ' + id);
        assert.equal(await stockList.getByRole('button').count(), stock.length);
        assert.ok(await status.isVisible());
        await fits(page);
        for (const name of stock) {
          await button(page, name).click();
          await heading(page, name);
          assert.ok(await status.isVisible());
          await fits(page);
          await button(page, 'ホーム').click();
        }
        await button(page, 'マルチタスク').click();
        await heading(page, 'マルチタスク');
        assert.equal(await status.isVisible(), false);
        await fits(page);
        await button(page, 'ホーム').click();
        console.log(id + ' ' + width + '×' + height + ' all screens fit');
      }
      await verifyRelease(page, previous, next);
    }

    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto(url('index.html'));
    await button(page, 'ファイル').click();
    await createFile(page, '回帰テスト', '<h1>埋め込みの検証</h1><script>let last=1; let frame=2;</script>');
    await createFile(page, 'フリーズ試験', '<script>window.requestAnimationFrame=()=>0;</script><p>描画停止</p>');
    await button(page, 'ホーム').click();
    await page.reload();
    for (const name of stock) await button(stockList, name).waitFor();
    await button(page, '回帰テスト.html').click();
    await page.frameLocator('iframe').getByRole('heading', { name: '埋め込みの検証' }).waitFor();
    assert.equal(await status.isVisible(), false);
    assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-scripts');
    for (const [width, height] of dimensions) {
      await page.setViewportSize({ width, height });
      await fits(page);
      const frame = await page.locator('iframe').boundingBox();
      assert.ok(frame.width >= 300 && frame.height >= 180, 'embedded app area fits');
    }

    await button(page, 'ホーム').click();
    await button(page, 'フリーズ試験.html').click();
    await heading(page, 'Pexte Device A');
    assert.equal(await page.locator('iframe').count(), 0);
    await button(page, '再起動').waitFor();
    await button(page, 'クラッシュログ').click();
    assert.equal(await page.getByText('フリーズ試験.html', { exact: true }).count(), 1);
    await page.reload();
    await button(page, 'クラッシュログ').click();
    assert.equal(await page.getByText('フリーズ試験.html', { exact: true }).count(), 1);
    await button(page, 'ホーム').click();
    assert.ok(await button(page, '回帰テスト.html').isVisible());

    await button(page, 'マップ').click();
    await button(page, 'ナビ開始').click();
    const traffic = page.getByRole('list', { name: '周辺車両一覧' });
    await traffic.getByRole('listitem').first().waitFor();
    await fits(page);
    await button(page, 'ナビ終了').click();
    await button(page, 'ホーム').click();

    await button(page, 'カメラ').click();
    await button(page, 'カメラを起動').click();
    await button(page, 'カメラを停止').waitFor();
    await button(page, '中央にフォーカスする').press('Enter');
    await page.locator('.pex-camera-reticle').waitFor();
    await button(page, '撮影').click();
    await page.getByRole('link', { name: 'JPEGを保存' }).waitFor();
    await button(page, 'ホーム').click();
    assert.equal(await page.locator('video').count(), 0);

    await button(page, '開発履歴').click();
    await page.getByText('ホームとファイル', { exact: true }).first().waitFor();
    await page.getByRole('link', { name: 'Device B', exact: true }).click();
    await heading(page, 'Pexte Device B');
    assert.equal(await button(page, '回帰テスト.html').count(), 0);
    await page.addStyleTag({ content: ':root { --safe-top: 18px; --safe-bottom: 12px; --safe-left: 24px; --safe-right: 6px; }' });
    await fits(page);
    assert.ok(await page.locator('.workspace').evaluate(node => parseFloat(getComputedStyle(node).paddingLeft) >= 24));

    const tabs = await Promise.all(Array.from({ length: 6 }, () => context.newPage()));
    await Promise.all(tabs.map(tab => tab.goto(url('index.html'))));
    await Promise.all(tabs.map((tab, index) => tab.evaluate(async number => {
      const { createAppFiles } = await import('./app-files.js');
      await createAppFiles(localStorage, 'verification').add('同時保存-' + number, '<p>test</p>');
    }, index)));
    const count = await page.evaluate(async () => {
      const { createAppFiles } = await import('./app-files.js');
      return createAppFiles(localStorage, 'verification').list().length;
    });
    assert.equal(count, tabs.length);
    assert.deepEqual(errors, []);
    console.log('All models updated and rolled back; file/iframe/watchdog, map, camera, history, safe areas, model isolation, concurrent saves passed.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
