import { mountMaps } from './maps.js';
import { mountCamera } from './camera.js';
import { mountUpdates, getInstalledVersion, getInstalledConfiguration } from './updates.js';
import { mountHistory } from './history.js';
import { createWatchdog, readLastWatchdogCrash } from './watchdog.js';
import { createAppFiles, createAppFrame, appFileLimit } from './app-files.js';

const models = {
  A: { family: 'PextePhone 2010', version: '4.4.3' },
  B: { family: 'PextePhone 2011', version: '5.0.1' },
  C: { family: 'PextePhone 14 Reloaded', version: '5.0.1' }
};
const deviceId = document.body.dataset.device;
const model = models[deviceId];
const deviceName = 'Pexte Device ' + deviceId;
const storage = window.localStorage;
const fileStore = createAppFiles(storage, deviceId);
const device = document.querySelector('#device');
const content = document.querySelector('#device-content');
const statusBar = document.querySelector('#status-bar');
const homeButton = document.querySelector('#home-button');
const tasksButton = document.querySelector('#tasks-button');
const notification = document.querySelector('#status-notification');
const announcement = document.querySelector('#announcement');
const crashKey = 'pexte:device:' + deviceId + ':crashes';
const filePrefix = 'file-';
const projectName = 'Pexte-Device-' + deviceId;
const projectURL = new URL('../projects/' + projectName + '.pmp', import.meta.url);
const timeZone = 'Asia/Tokyo';
const timeFormat = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
const dateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'long', timeZone });
const recent = new Map();
let activeId = null;
let terminate = () => {};
let embedded = null;
let recovery = null;
let crashes = readCrashes();

const apps = [
  { id: 'maps', name: 'マップ', symbol: '⌖', mount: mountMaps },
  { id: 'camera', name: 'カメラ', image: 'camera', mount: mountCamera },
  { id: 'files', name: 'ファイル', image: 'files', mount: mountFiles },
  { id: 'notes', name: 'メモ', image: 'notes', mount: mountNotes },
  { id: 'updates', name: 'アップデート', image: 'settings', mount: mountUpdates },
  { id: 'history', name: '開発履歴', symbol: '≡', mount: mountHistory },
  { id: 'crashes', name: 'クラッシュログ', symbol: '!', mount: mountCrashLog },
  { id: 'native', name: 'PenguinMod', symbol: 'P', mount: mountNative }
];
const appIndex = new Map(apps.map(app => [app.id, app]));
const watchdog = createWatchdog(handleTimeout, { scope: deviceId });

function element(tag, text = '', css = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
}

function button(text, action, style = '') {
  const control = element('button', text, 'shell-button ' + style);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function link(text, url, style = '') {
  const control = element('a', text, 'shell-button ' + style);
  control.href = url;
  return control;
}

function announce(message) {
  announcement.textContent = message;
}

function focusHeading() {
  const heading = content.querySelector('h1');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function stopActive() {
  watchdog.stop();
  const cleanup = terminate;
  terminate = () => {};
  activeId = null;
  embedded = null;
  try {
    cleanup();
  } catch (error) {
    console.error('Pexte app cleanup failed', error);
  }
}

function changeScreen(screen, id = null) {
  stopActive();
  activeId = id;
  content.replaceChildren();
  content.scrollTop = 0;
  device.dataset.screen = screen;
  statusBar.hidden = screen === 'tasks' || screen === 'file';
  for (const [control, mode] of [[homeButton, 'home'], [tasksButton, 'tasks']]) {
    if (mode === screen) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }
}

function renderClock() {
  const moment = new Date();
  for (const target of [document.querySelector('#status-time'), content.querySelector('.hero-time')]) {
    if (!target) continue;
    target.dateTime = moment.toISOString();
    target.textContent = timeFormat.format(moment);
  }
  const date = content.querySelector('.hero-date');
  if (date) date.textContent = dateFormat.format(moment);
}

function updateVersion() {
  const current = getInstalledVersion(storage, deviceId, model.version);
  document.querySelector('#version-label').textContent = 'Pexte OS ' + current;
}

function tile(app, launch) {
  const item = element('li');
  const control = element('button', '', 'app-tile');
  control.type = 'button';
  let icon;
  if (app.image) {
    icon = element('img', '', 'app-icon');
    icon.alt = '';
    icon.src = 'assets/' + app.image + '.png';
  } else {
    icon = element('span', app.symbol, 'app-icon symbol ' + (app.kind ?? ''));
    icon.setAttribute('aria-hidden', 'true');
  }
  control.append(icon, element('span', app.name));
  control.addEventListener('click', launch);
  item.append(control);
  return item;
}

function renderHome(focus = false) {
  changeScreen('home');
  const main = element('main', '', 'home-screen');
  const hero = element('section', '', 'home-hero');
  const clock = element('div');
  clock.append(element('time', '', 'hero-time'), element('span', '', 'hero-date'));
  hero.append(element('h1', deviceName, 'hero-model'), clock);

  const launcher = element('section', '', 'launcher');
  if (recovery) launcher.append(recoveryCard(recovery));
  const stock = element('ul', '', 'app-grid');
  stock.setAttribute('aria-label', '標準アプリ');
  for (const app of apps) stock.append(tile({ ...app, kind: app.id === 'native' ? 'project' : '' }, () => openApp(app.id)));
  launcher.append(element('h2', 'アプリ'), stock);
  const files = fileStore.list();
  if (files.length) {
    const list = element('ul', '', 'app-grid');
    list.setAttribute('aria-label', 'アプリファイル');
    for (const file of files) {
      list.append(tile({ name: file.name, symbol: '↗', kind: 'file' }, () => openFile(file.id)));
    }
    launcher.append(element('h2', 'アプリファイル'), list);
  }
  main.append(hero, launcher);
  content.append(main);
  renderClock();
  if (focus) focusHeading();
}

function remember(id, label) {
  recent.delete(id);
  recent.set(id, label);
}

function openApp(id) {
  if (id.startsWith(filePrefix)) return openFile(id.slice(filePrefix.length));
  const app = appIndex.get(id);
  if (!app) return;
  changeScreen('app', id);
  remember(id, app.name);
  const main = element('main', '', 'app-screen');
  const header = element('header', '', 'app-header');
  const area = element('div', '', 'app-area');
  header.append(element('h1', app.name));
  main.append(header, area);
  content.append(main);
  watchdog.start(id);
  try {
    const cleanup = app.mount(area, { deviceId, storage, version: model.version, onVersionChange: updateVersion });
    if (typeof cleanup === 'function') terminate = cleanup;
  } catch (error) {
    watchdog.stop();
    area.replaceChildren(element('p', 'アプリを開始できませんでした。', 'shell-muted'));
    console.error(error);
  }
  focusHeading();
}

function openFile(fileId) {
  const file = fileStore.list().find(candidate => candidate.id === fileId);
  if (!file) return;
  const id = filePrefix + file.id;
  changeScreen('file', id);
  remember(id, file.name);
  const main = element('main', '', 'file-view');
  const header = element('header');
  header.append(element('h1', file.name), button('ファイルに戻る', () => openApp('files')));
  const nonce = [...crypto.getRandomValues(new Uint32Array(4))].join('-');
  const frame = createAppFrame(file, nonce);
  embedded = { frame, nonce };
  terminate = () => frame.remove();
  watchdog.start(id, { frameSource: 'external', file: file.name });
  main.append(header, frame);
  content.append(main);
  focusHeading();
}

function mountFiles(area) {
  const defaultHTML = '<main><h1>新しいアプリ</h1><p>Pexte Device で作成した HTML アプリです。</p></main>';

  function render(message = '') {
    const toolbar = element('div', '', 'files-toolbar');
    const editor = element('div');
    const list = element('ul', '', 'shell-list');
    const status = element('p', message, 'files-status shell-muted');
    const input = element('input');
    status.setAttribute('role', 'status');
    input.type = 'file';
    input.accept = '.html,.htm,text/html';
    input.hidden = true;
    toolbar.append(button('新規アプリファイル', showEditor, 'primary'), button('HTMLを読み込む', () => input.click()), input);
    input.addEventListener('change', async () => {
      const selected = input.files[0];
      if (!selected) return;
      try {
        if (!/\.html?$/i.test(selected.name) || selected.size > appFileLimit) {
          throw Error('256 KB以下のHTMLファイルを選択してください。');
        }
        const imported = await fileStore.add(selected.name, await selected.text());
        if (area.isConnected) render('「' + imported.name + '」を読み込みました。');
      } catch (error) {
        status.textContent = error.message;
      } finally {
        input.value = '';
      }
    });

    function showEditor() {
      if (editor.firstChild) return;
      const form = element('form', '', 'shell-form shell-card');
      const name = element('input');
      name.required = true;
      name.maxLength = 100;
      name.placeholder = 'my-app.html';
      const html = element('textarea');
      html.value = defaultHTML;
      html.spellcheck = false;
      const nameLabel = element('label', 'ファイル名');
      const htmlLabel = element('label', 'HTML');
      nameLabel.append(name);
      htmlLabel.append(html);
      const actions = element('div', '', 'shell-actions');
      const save = element('button', '作成する', 'shell-button primary');
      save.type = 'submit';
      actions.append(save, button('キャンセル', () => form.remove()));
      form.append(nameLabel, htmlLabel, actions);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        save.disabled = true;
        try {
          const file = await fileStore.add(name.value, html.value);
          if (area.isConnected) render('「' + file.name + '」を作成しました。');
        } catch (error) {
          status.textContent = error.message;
          save.disabled = false;
        }
      });
      editor.append(form);
      name.focus();
    }

    for (const file of fileStore.list()) {
      const row = element('li');
      row.append(button(file.name, () => openFile(file.id)), button('削除', async () => {
        if (!window.confirm('「' + file.name + '」を削除しますか？')) return;
        try {
          await fileStore.remove(file.id);
          recent.delete(filePrefix + file.id);
          if (area.isConnected) render('ファイルを削除しました。');
        } catch {
          status.textContent = 'ファイルを削除できませんでした。';
        }
      }, 'danger'));
      list.append(row);
    }
    if (!list.children.length) list.append(element('li', '保存済みのアプリファイルはありません。', 'shell-muted'));
    area.replaceChildren(toolbar, editor, status, list);
  }
  render();
}

function mountNotes(area) {
  const key = 'pexte:device:' + deviceId + ':notes';
  const form = element('div', '', 'shell-form');
  const label = element('label', 'メモの内容');
  const field = element('textarea');
  field.value = storage.getItem(key) ?? '';
  field.maxLength = 32000;
  label.append(field);
  const status = element('p', '', 'shell-muted');
  status.setAttribute('role', 'status');
  field.addEventListener('input', () => {
    try {
      storage.setItem(key, field.value);
      status.textContent = '保存しました。';
    } catch {
      status.textContent = 'メモを保存できませんでした。';
    }
  });
  form.append(label, status);
  area.append(form);
}

function mountNative(area) {
  const card = element('section', '', 'shell-card');
  const actions = element('div', '', 'shell-actions');
  card.append(element('h2', model.family), element('p', '元のアプリと設定は PenguinMod 版で利用できます。', 'shell-muted'));
  if (document.body.dataset.native === 'available') {
    const launch = link('PenguinMod 版を開く', new URL('../native/' + projectName + '.html', import.meta.url), 'primary');
    launch.target = '_blank';
    launch.rel = 'noopener noreferrer';
    actions.append(launch);
  }
  const download = link('PMPをダウンロード', projectURL);
  download.download = '';
  actions.append(download);
  card.append(actions);
  area.append(card);
}

function renderTasks() {
  changeScreen('tasks');
  const main = element('main', '', 'tasks-screen');
  const list = element('ul', '', 'shell-list');
  const files = new Set(fileStore.list().map(file => filePrefix + file.id));
  for (const [id, label] of [...recent].reverse()) {
    if (id.startsWith(filePrefix) && !files.has(id)) continue;
    const row = element('li');
    const close = button('終了', () => {
      recent.delete(id);
      renderTasks();
    });
    close.setAttribute('aria-label', label + 'を終了');
    row.append(button(label, () => openApp(id)), close);
    list.append(row);
  }
  if (!list.children.length) list.append(element('li', '最近のアプリはありません。', 'shell-muted'));
  main.append(element('h1', 'マルチタスク'), list);
  content.append(main);
  focusHeading();
}

function readCrashes() {
  try {
    const records = JSON.parse(storage.getItem(crashKey) ?? '[]');
    return Array.isArray(records) ? records.filter(record => record?.reason === 'fps-zero' && typeof record.id === 'string') : [];
  } catch {
    return [];
  }
}

function sameCrash(a, b) {
  return a.id === b.id && (a.generation === b.generation || (a.timestamp ?? a.detectedAt) === (b.timestamp ?? b.detectedAt));
}

function storeCrash(record) {
  if (crashes.some(current => sameCrash(current, record))) return false;
  const limit = getInstalledConfiguration(storage, deviceId, model.version).crashHistoryLimit;
  crashes = [record, ...crashes].slice(0, limit);
  try {
    storage.setItem(crashKey, JSON.stringify(crashes));
  } catch {
    announce('追加のクラッシュログをローカルストレージに保存できませんでした。');
  }
  notification.hidden = false;
  return true;
}

function handleTimeout(record) {
  if (record.id !== activeId) return;
  recovery = { ...record, label: recent.get(record.id) ?? record.file ?? record.id };
  recent.delete(record.id);
  storeCrash(recovery);
  renderHome(true);
  announce('「' + recovery.label + '」を終了し、クラッシュログを記録しました。');
}

function recoveryCard(record) {
  const card = element('section', '', 'shell-card recovery');
  const actions = element('div', '', 'shell-actions');
  actions.append(button('再起動', () => {
    recovery = null;
    openApp(record.id);
  }, 'primary'), button('閉じる', () => {
    recovery = null;
    renderHome(true);
  }));
  card.append(element('h2', record.label + ' を終了しました'), element('p', '5秒間、描画フレームが停止しました。', 'shell-muted'), actions);
  return card;
}

function mountCrashLog(area) {
  const list = element('ul', '', 'shell-list');
  for (const crash of crashes) {
    const date = new Date(crash.timestamp ?? crash.detectedAt);
    const label = crash.label ?? crash.file ?? appIndex.get(crash.id)?.name ?? crash.id;
    const duration = (crash.elapsedMs ?? crash.stalledForMs) / 1000;
    const details = Number.isFinite(date.getTime()) ? date.toLocaleString('ja-JP', { timeZone }) : '時刻不明';
    const row = element('li');
    row.append(element('span', label), element('span', details + ' · ' + duration.toFixed(1) + '秒 · 0 FPS', 'shell-muted'));
    list.append(row);
  }
  if (!list.children.length) list.append(element('li', '保存済みのクラッシュログはありません。', 'shell-muted'));
  notification.hidden = true;
  area.append(list);
}

function updateNetwork() {
  const indicator = document.querySelector('#status-network');
  indicator.toggleAttribute('data-offline', !navigator.onLine);
  indicator.setAttribute('aria-label', navigator.onLine ? '接続済み' : 'オフライン');
}

function showBattery() {
  if (!navigator.getBattery) return;
  navigator.getBattery().then(battery => {
    const indicator = document.querySelector('#status-battery');
    const text = document.querySelector('#battery-percent');
    const render = () => {
      const percent = Math.round(battery.level * 100) + '%';
      indicator.style.setProperty('--battery', percent);
      indicator.setAttribute('aria-label', 'バッテリー ' + percent);
      text.textContent = percent;
    };
    render();
    battery.addEventListener('levelchange', render);
  }).catch(() => {});
}

document.title = deviceName;
document.querySelector('[data-model="' + deviceId + '"]').setAttribute('aria-current', 'page');
document.querySelector('#project-link').href = projectURL;
document.querySelector('#model-label').textContent = deviceName + ' · ' + model.family;
homeButton.addEventListener('click', () => renderHome(true));
tasksButton.addEventListener('click', renderTasks);
window.addEventListener('message', event => {
  if (embedded && event.source === embedded.frame.contentWindow && event.data?.type === 'pexte-app-frame'
      && event.data.nonce === embedded.nonce) {
    watchdog.frame(activeId);
  }
});
window.addEventListener('online', updateNetwork);
window.addEventListener('offline', updateNetwork);
const clockTimer = setInterval(renderClock, 1000);
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  stopActive();
  watchdog.dispose();
  clearInterval(clockTimer);
});

notification.hidden = !crashes.length;
readLastWatchdogCrash(deviceId).then(crash => {
  if (!crash || !storeCrash(crash)) return;
  const label = crash.file ?? appIndex.get(crash.id)?.name;
  if (!label || recovery) return;
  const present = !crash.id.startsWith(filePrefix) || fileStore.list().some(file => crash.id === filePrefix + file.id);
  if (present) {
    recovery = { ...crash, label };
    if (device.dataset.screen === 'home') renderHome();
  }
}).catch(() => {});

updateNetwork();
showBattery();
updateVersion();
renderHome();
