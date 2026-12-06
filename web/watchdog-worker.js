const timeoutMs = 5000;
const databaseName = 'pexte-watchdog';
const crashStore = 'last-crashes';

export function frameTime() {
  return performance.timeOrigin + performance.now();
}

export function createFrameMonitor(report) {
  let watched = null;
  let timer = null;

  function stop() {
    clearTimeout(timer);
    timer = null;
    watched = null;
  }

  function check(watch, at = frameTime()) {
    if (watched !== watch) return;
    const elapsed = at - watch.lastFrame;
    if (elapsed < timeoutMs) {
      timer = setTimeout(() => check(watch), Math.ceil(timeoutMs - elapsed));
      return;
    }
    const crash = {
      id: watch.id,
      file: watch.file,
      scope: watch.scope,
      generation: watch.generation,
      timestamp: new Date().toISOString(),
      elapsedMs: Math.floor(elapsed),
      reason: 'fps-zero',
    };
    stop();
    report({ type: 'timeout', watch: watch.watch, crash });
  }

  function handle(message) {
    if (message.type === 'watch') {
      stop();
      watched = { ...message, lastFrame: message.at };
      check(watched);
      return;
    }
    if (!watched || message.watch !== watched.watch) return;
    if (message.type === 'stop') stop();
    if (message.type === 'frame' && message.at >= watched.lastFrame) {
      if (message.at - watched.lastFrame >= timeoutMs) check(watched, message.at);
      else watched.lastFrame = message.at;
    }
  }

  return { handle, stop };
}

function crashDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(crashStore, { keyPath: 'scope' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Crash storage is blocked'));
  });
}

export async function writeCrash(crash) {
  const database = await crashDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(crashStore, 'readwrite');
      const store = transaction.objectStore(crashStore);
      const previous = store.get(crash.scope);
      previous.onsuccess = () => {
        if (!previous.result || previous.result.timestamp <= crash.timestamp) store.put(crash);
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function loadCrash(scope) {
  const database = await crashDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(crashStore, 'readonly');
      const request = transaction.objectStore(crashStore).get(scope);
      request.onsuccess = () => resolve(request.result ?? null);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  const monitor = createFrameMonitor(message => {
    // Persistence starts on the worker even when the renderer can’t receive the event yet.
    writeCrash(message.crash).catch(() => {});
    self.postMessage(message);
  });
  self.addEventListener('message', event => monitor.handle(event.data));
}
