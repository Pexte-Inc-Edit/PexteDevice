import { createFrameMonitor, frameTime, loadCrash, writeCrash } from './watchdog-worker.js';

const storageKey = scope => 'pexte.watchdog.' + scope;

function readFallbackCrash(scope) {
  try {
    const record = JSON.parse(localStorage.getItem(storageKey(scope)));
    return record?.scope === scope && record.reason === 'fps-zero' ? record : null;
  } catch {
    return null;
  }
}

export async function readLastWatchdogCrash(scope = 'default') {
  const key = String(scope);
  const local = readFallbackCrash(key);
  const persisted = await loadCrash(key).catch(() => null);
  return local && (!persisted || local.timestamp > persisted.timestamp) ? local : persisted;
}

export function createWatchdog(onTimeout, { scope = 'default' } = {}) {
  const key = String(scope);
  let active = null;
  let watch = null;
  let worker = null;
  let fallback = null;
  let animation = null;
  let intervalId = 0;
  let pageAway = false;
  let disposed = false;

  function inForeground() {
    return !pageAway && document.visibilityState === 'visible';
  }

  function receive(message) {
    if (message.type !== 'timeout' || message.watch !== watch || !active || !inForeground()) return;
    const crash = message.crash;
    stop();
    try {
      const saved = readFallbackCrash(key);
      if (!saved || saved.timestamp <= crash.timestamp) localStorage.setItem(storageKey(key), JSON.stringify(crash));
    } catch {
      // The worker also saves the crash to IndexedDB where available.
    }
    onTimeout(crash);
  }

  function enableFallback() {
    if (disposed || fallback) return;
    worker?.terminate();
    worker = null;
    fallback = createFrameMonitor(message => {
      writeCrash(message.crash).catch(() => {});
      receive(message);
    });
    if (watch && active) transmit({ type: 'watch', ...active, watch, at: active.lastFrame });
  }

  function transmit(message) {
    if (worker) worker.postMessage(message);
    else fallback.handle(message);
  }

  function frame(id) {
    if (!watch || active?.id !== id || !inForeground()) return;
    const at = frameTime();
    active.lastFrame = at;
    transmit({ type: 'frame', watch, at });
  }

  function onAnimation() {
    animation = null;
    if (!watch || active?.frameSource !== 'shell') return;
    const currentWatch = watch;
    frame(active.id);
    if (watch === currentWatch) animation = requestAnimationFrame(onAnimation);
  }

  function suspend() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    if (watch !== null) transmit({ type: 'stop', watch });
    watch = null;
  }

  function syncVisibility() {
    if (!active || !inForeground()) {
      suspend();
      return;
    }
    if (watch) return;
    watch = active.generation + ':' + ++intervalId;
    active.lastFrame = frameTime();
    transmit({ type: 'watch', ...active, watch, at: active.lastFrame });
    if (active?.frameSource === 'shell') animation = requestAnimationFrame(onAnimation);
  }

  function leavePage() {
    pageAway = true;
    suspend();
  }

  function enterPage() {
    pageAway = false;
    syncVisibility();
  }

  function stop() {
    suspend();
    active = null;
  }

  try {
    worker = new Worker(new URL('./watchdog-worker.js', import.meta.url), { type: 'module', name: 'pexte-watchdog' });
    worker.addEventListener('message', event => receive(event.data));
    worker.addEventListener('error', event => {
      event.preventDefault();
      enableFallback();
    });
    worker.addEventListener('messageerror', enableFallback);
  } catch {
    enableFallback();
  }

  document.addEventListener('visibilitychange', syncVisibility);
  document.addEventListener('freeze', leavePage);
  document.addEventListener('resume', enterPage);
  window.addEventListener('pagehide', leavePage);
  window.addEventListener('pageshow', enterPage);

  return {
    start(id, { frameSource = 'shell', file = null } = {}) {
      if (disposed) return;
      if (frameSource !== 'shell' && frameSource !== 'external') throw new RangeError('Unknown frame source');
      stop();
      const generation = globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2);
      active = { id, file, frameSource, generation, scope: key, lastFrame: 0 };
      syncVisibility();
    },
    frame,
    stop,
    dispose() {
      if (disposed) return;
      stop();
      disposed = true;
      worker?.terminate();
      fallback?.stop();
      document.removeEventListener('visibilitychange', syncVisibility);
      document.removeEventListener('freeze', leavePage);
      document.removeEventListener('resume', enterPage);
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('pageshow', enterPage);
    },
  };
}
