const { execFileSync } = require('node:child_process');
const { Script } = require('node:vm');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const baseline = path.resolve(process.argv[2] ?? root + '/../PextePhone-review/projects');
const outputs = path.resolve(process.argv[3] ?? root + '/dist/projects');
const verifyArchives = `
import hashlib, json, sys
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile
base, result = map(Path, sys.argv[1:])
names = ('2010', '2011', '14-Reloaded')
values = []
def refs(project):
    invalid = set()
    for target in project['targets']:
        all_blocks = target['blocks']
        for key, block in all_blocks.items():
            if not isinstance(block, dict):
                continue
            references = [block.get('next'), block.get('parent')]
            references += [item for input_list in block.get('inputs', {}).values()
                           for item in input_list[1:] if isinstance(item, str)]
            invalid.update((target['name'], key, ref) for ref in references if ref and ref not in all_blocks)
    return invalid
for letter, name in zip('ABC', names):
    with ZipFile(base / f'PextePhone-{name}-improved.pmp') as source, ZipFile(result / f'Pexte-Device-{letter}.pmp') as dest:
        assert dest.testzip() is None
        assert source.namelist() == dest.namelist()
        for filename in source.namelist():
            if filename != 'project.json':
                assert hashlib.sha256(source.read(filename)).digest() == hashlib.sha256(dest.read(filename)).digest()
        old = json.loads(source.read('project.json'))
        new = json.loads(dest.read('project.json'))
        assert len(new['targets']) == 510
        assert refs(new) <= refs(old)
        stage = new['targets'][0]
        assert stage['variables']['pexte_device_edition'] == ['Pexte Device エディション', f'Pexte Device {letter}']
        for key, original_variable in old['targets'][0]['variables'].items():
            assert stage['variables'][key] == original_variable
        for key in old['extensionURLs']:
            if key != 'pexteSystem':
                assert old['extensionURLs'][key] == new['extensionURLs'][key]
        original_code = unquote(old['extensionURLs']['pexteSystem'].split(',', 1)[1])
        full_code = unquote(new['extensionURLs']['pexteSystem'].split(',', 1)[1])
        assert full_code.startswith(original_code + '\\n')
        values.append({'original': original_code, 'full': full_code})
print(json.dumps(values))
`;

async function browserTest(source) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 900 } });
    await page.route('**/*', route => {
      if (route.request().url() !== 'https://native-pexte.test/') return route.abort();
      return route.fulfill({ body: '<style>body{margin:0}canvas{width:360px;height:720px}</style><canvas></canvas>', contentType: 'text/html' });
    });
    await page.goto('https://native-pexte.test/');
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.evaluate(() => {
      const variables = {
        'App名': { value: 'カメラ' },
        '☁ 電源の状態(ローカル)': { value: 'ON' },
        'Pexte Device エディション': { value: 'Pexte Device A' },
        'マルチタスク': { value: ['時計', 'カメラ'] },
        'マルチタスクのページ数': { value: [1, 2] },
        'マルチタスクのページ名': { value: ['時計', 'カメラ'] },
        'マルチタスクのページ番号': { value: [3, 4] },
        'マルチタスクのサムネイル': { value: ['clock', 'camera'] },
      };
      const callbacks = {};
      const camera = { name: 'カメラ//カメラ', drawableID: 4, visible: true,
        getName() { return this.name; }, setVisible(value) { this.visible = value; } };
      const state = window.pexteFixture = {
        variables, broadcasts: [], stopped: [], requests: [], vmStopped: false, restart: false, camera, resistClose: false,
        emit(event) { (callbacks[event] ?? []).forEach(listener => listener()); },
      };
      const track = {
        readyState: 'live',
        getCapabilities() { return { focusMode: ['continuous', 'single-shot'], pointsOfInterest: true }; },
        getConstraints() { return {}; },
        getSettings() { return {}; },
        async applyConstraints(request) { state.requests.push(request.advanced.at(-1)); },
      };
      const video = { videoWidth: 640, videoHeight: 480, readyState: 4, srcObject: { getVideoTracks: () => [track] } };
      const canvas = document.querySelector('canvas');
      window.FaceDetector = class {
        async detect() { return [{ boundingBox: { x: 80, y: 60, width: 160, height: 120 } }]; }
      };
      const runtime = {
        renderer: { canvas, draw() {}, getBounds() { return { left: -180, right: 180, top: 360, bottom: -360 }; } },
        stageWidth: 360, stageHeight: 720,
        ioDevices: { video: { provider: { video }, mirror: true } },
        targets: [camera, { name: '時計//背景' }],
        getTargetForStage: () => ({ lookupVariableByNameAndType: name => variables[name] }),
        getSpriteTargetByName: name => name === camera.name ? camera : undefined,
        on(event, handler) { (callbacks[event] ??= []).push(handler); },
        stopForTarget(target) { state.stopped.push(target.name); },
        startHats(_event, { BROADCAST_OPTION }) {
          state.broadcasts.push(BROADCAST_OPTION);
          if (BROADCAST_OPTION === 'アプリ強制終了' && !state.resistClose) variables.App名.value = 'ホーム';
        },
      };
      state.runtime = runtime;
      window.Scratch = { vm: {
        runtime,
        stopAll() { state.vmStopped = true; state.emit('PROJECT_STOP_ALL'); },
        greenFlag() { state.restart = true; },
      } };
    });
    await page.addScriptTag({ content: source });
    await page.evaluate(() => {
      const fixture = window.pexteFixture;
      fixture.emit('PROJECT_START');
      fixture.drawTimer = setInterval(() => fixture.runtime.renderer.draw(), 40);
    });
    await page.waitForFunction(() => window.pexteFixture.requests.some(item => item.focusMode === 'continuous'));
    await page.mouse.click(90, 180);
    await page.waitForFunction(() => window.pexteFixture.requests.some(item =>
      item.focusMode === 'single-shot' && Math.abs(item.pointsOfInterest?.[0]?.x - 0.75) < 0.04));
    assert.equal(await page.getByText('タップフォーカス。').count(), 1);
    await page.evaluate(() => clearInterval(window.pexteFixture.drawTimer));
    await page.getByText('クラッシュログを保存しました。', { exact: false }).waitFor({ timeout: 7800 });
    const recovery = await page.evaluate(() => {
      const state = window.pexteFixture;
      const records = JSON.parse(localStorage.getItem('pexte:device:native-crash:Pexte Device A'));
      return {
        stopped: state.stopped, broadcasts: state.broadcasts, active: state.variables.App名.value,
        history: state.variables['マルチタスク'].value, pages: state.variables['マルチタスクのページ数'].value,
        elapsed: records[0].noFrameMs, fps: records[0].fps, stillRunning: !state.vmStopped,
      };
    });
    assert.deepEqual(recovery.stopped, ['カメラ//カメラ']);
    assert.deepEqual(recovery.broadcasts, ['アプリ強制終了']);
    assert.equal(recovery.active, 'ホーム');
    assert.deepEqual(recovery.history, ['時計']);
    assert.deepEqual(recovery.pages, [1]);
    assert.equal(recovery.fps, 0);
    assert.ok(recovery.elapsed >= 5000);
    assert.ok(recovery.stillRunning);
    await page.waitForFunction(() => new Promise(resolve => {
      const open = indexedDB.open('pexte-device-crashes', 1);
      open.onerror = () => resolve(false);
      open.onsuccess = () => {
        const connection = open.result;
        const operation = connection.transaction('latest', 'readonly');
        const read = operation.objectStore('latest').get('Pexte Device A');
        read.onsuccess = () => resolve(read.result?.fps === 0);
        operation.oncomplete = () => connection.close();
      };
    }));
    await page.evaluate(() => window.pexteFixture.runtime.renderer.draw());
    await page.getByRole('button', { name: 'デバイスを再起動' }).click();
    assert.equal(await page.evaluate(() => window.pexteFixture.broadcasts.at(-1)), '再起動');

    // If the native receiver is unavailable, end the VM rather than repeatedly restart the timer.
    await page.evaluate(() => {
      const state = window.pexteFixture;
      state.variables.App名.value = 'カメラ';
      state.resistClose = true;
      state.runtime.renderer.draw();
    });
    await page.waitForFunction(() => window.pexteFixture.vmStopped, undefined, { timeout: 8500 });
    await page.getByRole('button', { name: 'デバイスを再起動' }).click();
    assert.equal(await page.evaluate(() => window.pexteFixture.restart), true);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
  }
}

(async () => {
  const archives = JSON.parse(execFileSync('python', ['-c', verifyArchives, baseline, outputs], { maxBuffer: 8 * 1024 * 1024 }));
  for (const { full } of archives) new Script(full);
  const testSource = archives[0].full.slice(archives[0].original.length);
  await browserTest(testSource);
  console.log('Native A/B/C archive integrity, autofocus requests, 5s frame timeout, log, targeted cleanup, and VM fallback passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
