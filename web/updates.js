const manifestURL = new URL('./releases/manifest.json', import.meta.url);
const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const baseConfiguration = Object.freeze({ crashHistoryLimit: 10 });
const packageLimit = 64 * 1024;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function compareVersions(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function normalizeModel(deviceId) {
  return deviceId.trim().toUpperCase().replace(/^PEXTE[ -]DEVICE[ -]/, '');
}

function validVersion(version) {
  return typeof version === 'string' && versionPattern.test(version);
}

function storageKey(deviceId) {
  return 'pexte:update:' + normalizeModel(deviceId);
}

function validConfiguration(configuration) {
  return configuration && Number.isInteger(configuration.crashHistoryLimit)
    && configuration.crashHistoryLimit >= 1 && configuration.crashHistoryLimit <= 100;
}

function validSlot(slot) {
  return slot && validVersion(slot.version) && validConfiguration(slot.configuration);
}

function initialState(version) {
  return { schema: 1, current: { version, configuration: baseConfiguration }, previous: null, staged: null };
}

function readState(storage, deviceId, version) {
  const raw = storage.getItem(storageKey(deviceId));
  if (raw === null) return initialState(version);
  const state = JSON.parse(raw);
  requireValue(state?.schema === 1 && validSlot(state.current)
    && (state.previous === null || validSlot(state.previous))
    && (state.staged === null || (validSlot(state.staged)
      && validVersion(state.staged.minimumRuntimeVersion)
      && validVersion(state.staged.minimumInstalledVersion))),
  '保存した更新データの形式を確認できませんでした。');
  if (compareVersions(state.current.version, version) < 0) return initialState(version);
  if (state.previous && compareVersions(state.previous.version, version) < 0) state.previous = null;
  if (state.staged && !compatible(state.staged, version, state.current.version)) state.staged = null;
  return state;
}

function currentSlot(storage, deviceId, version) {
  try {
    return readState(storage, deviceId, version).current;
  } catch {
    return initialState(version).current;
  }
}

export function getInstalledVersion(storage, deviceId, fallbackVersion) {
  return currentSlot(storage, deviceId, fallbackVersion).version;
}

export function getInstalledConfiguration(storage, deviceId, fallbackVersion) {
  const { crashHistoryLimit } = currentSlot(storage, deviceId, fallbackVersion).configuration;
  return { crashHistoryLimit };
}

function compatible(release, runtimeVersion, installedVersion) {
  return compareVersions(runtimeVersion, release.minimumRuntimeVersion) >= 0
    && compareVersions(installedVersion, release.minimumInstalledVersion) >= 0
    && compareVersions(release.version, installedVersion) > 0;
}

async function readResponse(url, signal) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  requireValue(response.ok && response.body, '更新ファイルを取得できませんでした (HTTP ' + response.status + ')。');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(packageLimit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return bytes.subarray(0, length);
      requireValue(length + value.byteLength <= bytes.length, '更新ファイルが上限サイズを超えています。');
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function parse(bytes) {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('更新ファイルの形式を読み取れませんでした。');
  }
}

function readManifest(bytes) {
  const manifest = parse(bytes);
  requireValue(manifest?.schema === 1 && Array.isArray(manifest.releases)
    && manifest.releases.length <= 100,
  'このリリース一覧の形式には対応していません。');
  const versions = new Set();
  for (const release of manifest.releases) {
    requireValue(release && validVersion(release.version) && !versions.has(release.version)
      && validVersion(release.minimumRuntimeVersion)
      && validVersion(release.minimumInstalledVersion)
      && Array.isArray(release.models) && release.models.length
      && release.models.every(model => ['A', 'B', 'C'].includes(model))
      && release.file === release.version + '.json'
      && /^[a-f0-9]{64}$/.test(release.sha256)
      && typeof release.notes === 'string' && release.notes.length <= 500,
    'リリース一覧に無効な項目があります。');
    versions.add(release.version);
  }
  return manifest.releases;
}

async function verifyPackage(release, signal) {
  requireValue(globalThis.crypto?.subtle, '更新の検証には HTTPS または localhost が必要です。');
  const bytes = await readResponse(new URL(release.file, manifestURL), signal);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, octet => octet.toString(16).padStart(2, '0')).join('');
  requireValue(hex === release.sha256, '更新ファイルの整合性を確認できませんでした。');
  const payload = parse(bytes);
  requireValue(payload?.schema === 1 && payload.version === release.version
    && validConfiguration(payload.configuration),
  'この更新ファイルには対応していません。');
  return {
    version: release.version,
    minimumRuntimeVersion: release.minimumRuntimeVersion,
    minimumInstalledVersion: release.minimumInstalledVersion,
    configuration: { crashHistoryLimit: payload.configuration.crashHistoryLimit },
  };
}

export function mountUpdates(container, { deviceId, version, storage = globalThis.localStorage, onVersionChange } = {}) {
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const key = storageKey(deviceId);
  const model = normalizeModel(deviceId);
  let available;
  let busy = false;
  let message = '';
  let failed = false;

  container.innerHTML = `
    <section class="pexte-updates">
      <dl class="pexte-update-versions">
        <div><dt>インストール済み</dt><dd data-current></dd></div>
        <div><dt>復元ポイント</dt><dd data-previous></dd></div>
      </dl>
      <p class="pexte-update-release" hidden></p>
      <p class="pexte-update-status" role="status" aria-live="polite"></p>
      <div class="pexte-update-actions">
        <button data-update="check" type="button">更新を確認</button>
        <button data-update="download" type="button">ダウンロード</button>
        <button data-update="apply" type="button">適用する</button>
        <button data-update="rollback" type="button">前のバージョンに戻す</button>
      </div>
    </section>`;
  const currentLabel = container.querySelector('[data-current]');
  const previousLabel = container.querySelector('[data-previous]');
  const releaseLabel = container.querySelector('.pexte-update-release');
  const statusLabel = container.querySelector('.pexte-update-status');
  const controls = Object.fromEntries(
    Array.from(container.querySelectorAll('[data-update]'), button => [button.dataset.update, button])
  );

  function render() {
    if (signal.aborted) return;
    let state;
    try {
      state = readState(storage, deviceId, version);
    } catch {
      state = initialState(version);
      message = '保存された更新データにアクセスできません。';
      failed = true;
    }
    const ready = available && compatible(available, version, state.current.version);
    currentLabel.textContent = state.current.version;
    previousLabel.textContent = state.previous?.version ?? 'なし';
    releaseLabel.hidden = !ready;
    releaseLabel.textContent = ready ? available.version + ' — ' + available.notes : '';
    statusLabel.textContent = message || (state.staged
      ? state.staged.version + ' を検証済みです。適用できます。'
      : '「更新を確認」で、この機種に対応する更新を検索します。');
    statusLabel.dataset.error = String(failed);
    controls.check.disabled = busy;
    controls.download.disabled = busy || !ready || state.staged?.version === available.version;
    controls.apply.disabled = busy || !state.staged;
    controls.rollback.disabled = busy || !state.previous;
  }

  async function write(change) {
    function persist() {
      if (signal.aborted) throw signal.reason;
      const state = readState(storage, deviceId, version);
      const result = change(state);
      storage.setItem(key, JSON.stringify(state));
      return result;
    }
    return navigator.locks?.request
      ? navigator.locks.request(key, { signal }, persist)
      : persist();
  }

  function updateLabel() {
    const current = currentSlot(storage, deviceId, version);
    onVersionChange?.(current.version, { ...current.configuration });
  }

  const actions = {
    async check() {
      available = undefined;
      const releases = readManifest(await readResponse(manifestURL, signal));
      const installed = readState(storage, deviceId, version).current.version;
      available = releases
        .filter(release => release.models.includes(model) && compatible(release, version, installed))
        .sort((a, b) => compareVersions(b.version, a.version))[0];
      return available ? available.version + ' をダウンロードできます。' : 'この環境で適用できる新しい更新はありません。';
    },
    async download() {
      const release = available;
      requireValue(release, '先に更新を確認してください。');
      const staged = await verifyPackage(release, signal);
      await write(state => {
        requireValue(compatible(staged, version, state.current.version), '更新情報が変わりました。もう一度確認してください。');
        state.staged = staged;
      });
      return staged.version + ' を検証して保存しました。';
    },
    async apply() {
      const applied = await write(state => {
        requireValue(state.staged && compatible(state.staged, version, state.current.version),
          '適用できる更新がありません。');
        const { version: nextVersion, configuration } = state.staged;
        const slot = { version: nextVersion, configuration };
        state.previous = state.current;
        state.current = slot;
        state.staged = null;
        return slot;
      });
      updateLabel();
      return applied.version + ' を適用しました。クラッシュログを ' + applied.configuration.crashHistoryLimit + ' 件保存できます。';
    },
    async rollback() {
      const restored = await write(state => {
        requireValue(state.previous, '復元ポイントがありません。');
        state.current = state.previous;
        state.previous = null;
        state.staged = null;
        return state.current;
      });
      updateLabel();
      return restored.version + ' に戻しました。';
    },
  };

  const progress = {
    check: '更新を確認しています…',
    download: '更新をダウンロードして検証しています…',
    apply: '更新を適用しています…',
    rollback: '前のバージョンを復元しています…',
  };
  for (const [name, button] of Object.entries(controls)) {
    button.addEventListener('click', async () => {
      if (busy || signal.aborted) return;
      busy = true;
      message = progress[name];
      failed = false;
      render();
      try {
        message = await actions[name]();
      } catch (error) {
        if (signal.aborted) return;
        failed = true;
        message = error instanceof TypeError || error?.name === 'TimeoutError'
          ? '更新データを取得できませんでした。通信を確認して再試行してください。'
          : error?.message ?? '更新処理中に問題が発生しました。';
      } finally {
        busy = false;
        render();
      }
    }, { signal });
  }
  window.addEventListener('storage', event => {
    if (event.storageArea === storage && event.key === key) {
      render();
      updateLabel();
    }
  }, { signal });
  render();

  return () => lifetime.abort();
}
