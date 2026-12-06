// Keep the monitor outside the VM step so it can observe a missing renderer frame.
(function installPexteWatchdog(Scratch) {
  'use strict';
  const vm = Scratch.vm;
  const runtime = vm?.runtime;
  if (!runtime?.on || !runtime?.startHats) return;

  const timeoutMs = 5000;
  const stopEvent = 'アプリ強制終了';
  const listNames = ['マルチタスク', 'マルチタスクのページ数', 'マルチタスクのページ名', 'マルチタスクのページ番号', 'マルチタスクのサムネイル'];
  const unmonitored = new Set(['ホーム', 'マルチタスク', 'セットアップ', 'アップデート', 'ロック画面']);
  const database = 'pexte-device-crashes';
  const keyPrefix = 'pexte:device:native-crash:';
  let generation = 0;
  let watch = null;
  let recovering = null;
  let running = false;
  let worker;
  let fallbackTimer;
  let recoveredEdition;
  let crashPanel;

  const workerSource = `
    let watch, timer;
    function persist(record) {
      if (typeof indexedDB === "undefined") return;
      const open = indexedDB.open(${JSON.stringify(database)}, 1);
      open.onupgradeneeded = () => open.result.createObjectStore("latest");
      open.onsuccess = () => {
        const store = open.result;
        const writing = store.transaction("latest", "readwrite");
        writing.objectStore("latest").put(record, record.edition);
        writing.oncomplete = writing.onerror = writing.onabort = () => store.close();
      };
    }
    function schedule() {
      clearTimeout(timer);
      if (!watch) return;
      const time = ${timeoutMs} - (performance.now() - watch.lastFrame);
      if (time > 0) {
        timer = setTimeout(schedule, time);
        return;
      }
      const record = { generation: watch.generation, app: watch.app, edition: watch.edition,
        at: new Date().toISOString(), noFrameMs: Math.floor(performance.now() - watch.lastFrame), fps: 0 };
      watch = undefined;
      try { persist(record); } catch {}
      self.postMessage(record);
    }
    self.onmessage = ({ data }) => {
      if (data.kind === "start") {
        watch = { ...data, lastFrame: performance.now() };
        schedule();
      } else if (watch?.generation === data.generation) {
        if (data.kind === "frame") watch.lastFrame = performance.now();
        else if (data.kind === "stop") {
          watch = undefined;
          clearTimeout(timer);
        }
      }
    };
  `;

  function projectVariable(name, type = '') {
    const stage = runtime.getTargetForStage?.();
    if (!stage) return null;
    return stage.lookupVariableByNameAndType?.(name, type)
      ?? Object.values(stage.variables ?? {}).find(variable => variable.name === name && variable.type === type);
  }

  function foreground() {
    if (!running || document.hidden || runtime.paused === true || runtime._paused === true) return null;
    const app = projectVariable('App名')?.value;
    const power = projectVariable('☁ 電源の状態(ローカル)')?.value;
    const edition = projectVariable('Pexte Device エディション')?.value;
    if (power !== 'ON' || typeof app !== 'string' || !app || unmonitored.has(app) || !edition) return null;
    return { app, edition };
  }

  function clearWatch() {
    clearTimeout(fallbackTimer);
    if (watch) worker?.postMessage({ kind: 'stop', generation: watch.generation });
    watch = null;
  }

  function scheduleFallback() {
    clearTimeout(fallbackTimer);
    if (!watch) return;
    const remaining = timeoutMs - (performance.now() - watch.lastFrame);
    if (remaining > 0) {
      fallbackTimer = setTimeout(scheduleFallback, remaining);
      return;
    }
    onCrash({
      generation: watch.generation, app: watch.app, edition: watch.edition,
      at: new Date().toISOString(), noFrameMs: Math.floor(performance.now() - watch.lastFrame), fps: 0,
    });
  }

  function confirmWatch() {
    const current = foreground();
    if (!current) {
      clearWatch();
      if (recovering && projectVariable('App名')?.value !== recovering.app) recovering = null;
      return;
    }
    if (recovering?.app === current.app && recovering.edition === current.edition) return;
    recovering = null;
    if (watch?.app === current.app && watch?.edition === current.edition) return;
    clearWatch();
    watch = { ...current, generation: ++generation, lastFrame: performance.now() };
    if (worker) worker.postMessage({ kind: 'start', ...watch });
    else scheduleFallback();
  }

  function installRenderer() {
    const renderer = runtime.renderer;
    if (!renderer || typeof renderer.draw !== 'function' || renderer.draw.pexteDeviceWatch) return;
    const original = renderer.draw;
    renderer.draw = function (...args) {
      const result = original.apply(this, args);
      confirmWatch();
      if (watch) {
        watch.lastFrame = performance.now();
        worker?.postMessage({ kind: 'frame', generation: watch.generation });
      }
      return result;
    };
    renderer.draw.pexteDeviceWatch = true;
  }

  function saveCrash(crash) {
    try {
      const key = keyPrefix + crash.edition;
      const old = JSON.parse(localStorage.getItem(key) ?? '[]');
      const records = Array.isArray(old) ? old : [];
      if (records.some(record => record.at === crash.at && record.app === crash.app)) return 'known';
      localStorage.setItem(key, JSON.stringify([crash, ...records].slice(0, 10)));
      return 'saved';
    } catch {
      return 'unavailable';
    }
  }

  function showCrash(crash, vmStopped, saved) {
    crashPanel?.remove();
    const panel = document.createElement('section');
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-label', 'Pexte Device フリーズ検知');
    Object.assign(panel.style, {
      position: 'fixed', zIndex: '2147483647', inset: 'auto 12px max(12px, env(safe-area-inset-bottom))',
      maxWidth: '32rem', margin: 'auto', padding: '14px', boxSizing: 'border-box', borderRadius: '12px',
      background: '#172126', color: '#eff9f5', border: '1px solid #7d9e99',
      font: '14px system-ui, sans-serif', lineHeight: '1.5', overflowWrap: 'anywhere',
    });
    const text = document.createElement('div');
    text.textContent = `${crash.app} の描画が ${Math.floor(crash.noFrameMs / 1000)} 秒間停止しました。` +
      (saved ? 'クラッシュログを保存しました。' : 'ブラウザーのストレージにアクセスできませんでした。');
    const restart = document.createElement('button');
    restart.textContent = 'デバイスを再起動';
    restart.type = 'button';
    restart.onclick = () => {
      panel.remove();
      if (vmStopped()) vm.greenFlag();
      else runtime.startHats('event_whenbroadcastreceived', { BROADCAST_OPTION: '再起動' });
    };
    const dismiss = document.createElement('button');
    dismiss.textContent = '閉じる';
    dismiss.type = 'button';
    dismiss.onclick = () => panel.remove();
    panel.append(text, restart, dismiss);
    document.body?.append(panel);
    crashPanel = panel;
  }

  function removeMultitaskEntry(app) {
    const lists = listNames.map(name => projectVariable(name, 'list')?.value);
    const index = lists[0]?.indexOf(app) ?? -1;
    // Older saves can have partially synced lists. Leave those records intact.
    if (index < 0 || !lists.every(list => Array.isArray(list) && list.length === lists[0].length)) return;
    for (const list of lists) list.splice(index, 1);
  }

  function onCrash(crash) {
    const current = foreground();
    if (!watch || crash.generation !== watch.generation || current?.app !== crash.app || current.edition !== crash.edition) return;
    clearWatch();
    recovering = crash;
    const saved = saveCrash(crash);
    for (const target of runtime.targets) {
      const name = target.getName?.() ?? target.sprite?.name ?? '';
      if (!name.startsWith(crash.app + '//') && !name.startsWith(crash.app + '＞')) continue;
      runtime.stopForTarget?.(target);
      target.setVisible?.(false);
    }
    removeMultitaskEntry(crash.app);
    let stopped = false;
    runtime.startHats('event_whenbroadcastreceived', { BROADCAST_OPTION: stopEvent });
    showCrash(crash, () => stopped, saved !== 'unavailable');
    setTimeout(() => {
      if (!running || recovering !== crash || projectVariable('App名')?.value !== crash.app) return;
      stopped = true;
      vm.stopAll();
    }, 1200);
  }

  function recoverWorkerLog() {
    const edition = projectVariable('Pexte Device エディション')?.value;
    if (!edition || recoveredEdition === edition || typeof indexedDB === 'undefined') return;
    recoveredEdition = edition;
    const open = indexedDB.open(database, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('latest');
    open.onsuccess = () => {
      const connection = open.result;
      const transaction = connection.transaction('latest', 'readonly');
      const query = transaction.objectStore('latest').get(edition);
      query.onsuccess = () => {
        const crash = query.result;
        if (crash && saveCrash(crash) !== 'known') showCrash(crash, () => !running, true);
      };
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => connection.close();
    };
  }

  try {
    const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    try {
      worker = new Worker(url);
      worker.onmessage = ({ data }) => onCrash(data);
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        scheduleFallback();
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {}

  runtime.on('PROJECT_START', () => {
    running = true;
    recovering = null;
    clearWatch();
    installRenderer();
    recoverWorkerLog();
  });
  runtime.on('PROJECT_STOP_ALL', () => {
    running = false;
    recovering = null;
    clearWatch();
  });
  document.addEventListener('visibilitychange', confirmWatch);
  window.addEventListener('pagehide', clearWatch);
})(Scratch);
