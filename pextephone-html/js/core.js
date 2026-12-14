/* PextePhone HTML - core: state, storage, i18n, media store, sound, dialogs, helpers */
'use strict';
(function () {
  const PX = (window.PX = {});
  const D = window.PX_DATA;
  PX.data = D;

  /* ---------------- helpers ---------------- */
  PX.$ = (sel, root) => (root || document).querySelector(sel);
  PX.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  /** el('div.cls#id', {attrs/props/on*}, children...) */
  PX.el = function (spec, props, ...kids) {
    const m = spec.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
    const node = document.createElement((m && m[1]) || 'div');
    if (m && m[2]) for (const p of m[2].match(/[.#][\w-]+/g)) {
      if (p[0] === '.') node.classList.add(p.slice(1)); else node.id = p.slice(1);
    }
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k in node && typeof v !== 'string') node[k] = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) node.append(k.nodeType ? k : document.createTextNode(String(k)));
    return node;
  };
  PX.pad = (n, w = 2) => String(n).padStart(w, '0');
  PX.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  PX.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  PX.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  PX.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  PX.fmtDur = (sec) => {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${PX.pad(m)}:${PX.pad(s)}` : `${m}:${PX.pad(s)}`;
  };
  PX.fmtBytes = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB');

  /* ---------------- event bus ---------------- */
  const subs = {};
  PX.on = (ev, fn) => ((subs[ev] = subs[ev] || []).push(fn), () => (subs[ev] = subs[ev].filter((f) => f !== fn)));
  PX.emit = (ev, ...a) => (subs[ev] || []).slice().forEach((f) => { try { f(...a); } catch (e) { console.error(ev, e); } });

  /* ---------------- persistent state ---------------- */
  const KEY = 'pextephone-html-v1';
  const DEFAULTS = {
    setupDone: false, lang: 'ja', userName: '', userIcon: null, color: '#3d8bff', carrier: 'Pexte',
    wallpaperHome: 1, wallpaperLock: 1, h24: true,
    wifi: true, bluetooth: false, nfc: false, data: false, airplane: false, dataCode: '',
    dnd: false, mute: false, batterySaver: false, batteryPercent: true,
    brightness: 100, vivid: false, sleepMin: 1, rotation: false, startMenu: false,
    birthdayOn: false, birthday: '', notifications: true, appQC: true, fullNotif: false, quake: true,
    passHash: '', notifOnLock: true, qcOnLock: true, eraseAfter10: false, restrictions: false, restrictedApps: [], restrictHash: '',
    invert: false, mono: false, reader: false, flashAlert: false,
    mediaVol: 70, ringVol: 70, volSwitch: false, ringtone: 1, notifySound: 11, sfx: true,
    homeApps: null, dockApps: ['phone', 'messages', 'browser', 'settings'], installed: null,
    stats: { bootCount: 0, firstBoot: 0, totalSec: 0, sent: 0, recv: 0, callSec: 0 },
    failCount: 0,
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  PX.S = Object.assign({}, DEFAULTS, saved, { stats: Object.assign({}, DEFAULTS.stats, saved.stats || {}) });
  let saveT = 0;
  PX.save = () => { clearTimeout(saveT); if (PX.resetting) return; saveT = setTimeout(() => { if (PX.resetting) return; try { localStorage.setItem(KEY, JSON.stringify(PX.S)); } catch (e) { console.warn(e); } }, 80); };
  PX.saveNow = () => { clearTimeout(saveT); if (PX.resetting) return; try { localStorage.setItem(KEY, JSON.stringify(PX.S)); } catch (e) {} };
  PX.set = (k, v) => { const old = PX.S[k]; PX.S[k] = v; PX.save(); if (old !== v) PX.emit('set', k, v, old); PX.emit('set:' + k, v, old); };

  /* collections (contacts, messages, memos, todos, alarms, clocks, history ...) */
  PX.coll = function (name, def) {
    const key = KEY + ':' + name;
    let v; try { v = JSON.parse(localStorage.getItem(key)); } catch (e) { v = null; }
    if (v == null) v = def === undefined ? [] : def;
    return {
      get: () => v,
      set: (nv) => { v = nv; if (PX.resetting) return; try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { PX.toast(PX.t('保存容量が足りません')); } PX.emit('coll:' + name, v); },
    };
  };
  PX.resetAll = async function () {
    PX.resetting = true; clearTimeout(saveT);
    Object.keys(localStorage).filter((k) => k.startsWith(KEY)).forEach((k) => localStorage.removeItem(k));
    await PX.media.clear();
  };

  /* ---------------- passcode (stored only as a hash, never shown) ---------------- */
  PX.hash = async function (text) {
    const buf = new TextEncoder().encode('pexte:' + text);
    if (crypto.subtle) {
      const h = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let x = 2166136261; for (const b of buf) { x ^= b; x = Math.imul(x, 16777619) >>> 0; } return 'f' + x.toString(16);
  };

  /* ---------------- i18n ---------------- */
  const LANGS = { ja: 'Japanese', en: 'English', ko: 'Korean', zh: 'Chinese' };
  PX.LANGS = LANGS;
  const DICT = new Map();
  for (const cat of Object.values(D.dict)) for (const e of cat) if (e.ja) DICT.set(e.ja, e);
  for (const rows of Object.values(D.settingsRows)) for (const r of rows) {
    const l = r.labels; if (l && l.ja) DICT.set(l.ja, { ja: l.ja, en: l.en, ko: l.ko, zh: l.zh });
  }
  /** strings added by the HTML version: [ja, en, ko, zh] */
  PX.addWords = function (list) { for (const [ja, en, ko, zh] of list) DICT.set(ja, { ja, en, ko, zh }); };
  PX.t = function (ja, vars) {
    const lang = PX.S.lang;
    let s = ja;
    if (lang !== 'ja') { const e = DICT.get(ja); if (e && e[lang]) s = e[lang]; }
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    return s;
  };
  PX.appName = (id) => PX.t(D.assets.apps[id] ? D.assets.apps[id].ja : id);
  /** element whose text follows the language */
  PX.tx = function (ja, tag) { const n = PX.el(tag || 'span'); n.dataset.t = ja; n.textContent = PX.t(ja); return n; };
  PX.relabel = function (root) { PX.$$('[data-t]', root).forEach((n) => (n.textContent = PX.t(n.dataset.t))); PX.$$('[data-tp]', root).forEach((n) => (n.placeholder = PX.t(n.dataset.tp))); };
  PX.on('set:lang', () => { document.documentElement.lang = PX.S.lang; PX.relabel(document); PX.emit('lang'); });

  /* ---------------- clock ---------------- */
  PX.now = () => new Date(Date.now() + (PX.S.timeOffset || 0));
  PX.fmtTime = function (d, sec) {
    d = d || PX.now();
    let h = d.getHours(); const m = PX.pad(d.getMinutes());
    if (PX.S.h24) return `${h}:${m}${sec ? ':' + PX.pad(d.getSeconds()) : ''}`;
    const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12;
    return `${h}:${m}${sec ? ':' + PX.pad(d.getSeconds()) : ''} ${ap}`;
  };
  PX.fmtDate = function (d, withYear) {
    d = d || PX.now();
    const loc = { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-CN' }[PX.S.lang];
    return d.toLocaleDateString(loc, withYear ? { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' } : { month: 'long', day: 'numeric', weekday: 'long' });
  };

  /* ---------------- media store (IndexedDB) ---------------- */
  PX.media = (function () {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('pextephone-html-media', 1);
      r.onupgradeneeded = () => { const s = r.result.createObjectStore('files', { keyPath: 'id' }); s.createIndex('kind', 'kind'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('files', mode); const s = t.objectStore('files'); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
    const urls = new Map();
    return {
      /** kind: image | video | audio | doc */
      add: (kind, blob, name, extra) => { const rec = Object.assign({ id: PX.uid(), kind, name: name || kind, type: blob.type, size: blob.size, time: Date.now(), blob }, extra || {}); return tx('readwrite', (s) => s.put(rec)).then(() => { PX.emit('media', kind); return rec; }); },
      list: (kind) => tx('readonly', (s) => (kind ? s.index('kind').getAll(kind) : s.getAll())).then((a) => (a || []).sort((x, y) => y.time - x.time)),
      get: (id) => tx('readonly', (s) => s.get(id)),
      update: (rec) => tx('readwrite', (s) => s.put(rec)).then(() => PX.emit('media', rec.kind)),
      remove: (id, kind) => tx('readwrite', (s) => s.delete(id)).then(() => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } PX.emit('media', kind); }),
      clear: () => tx('readwrite', (s) => s.clear()).catch(() => {}),
      url: (rec) => { if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.blob)); return urls.get(rec.id); },
    };
  })();

  /* ---------------- sound ---------------- */
  let actx = null;
  PX.audioCtx = () => (actx = actx || new (window.AudioContext || window.webkitAudioContext)());
  PX.vol = (kind) => {
    if (kind === 'media') return PX.S.mediaVol / 100;
    if (PX.S.mute || PX.S.dnd) return 0;
    return (PX.S.volSwitch ? PX.S.mediaVol : PX.S.ringVol) / 100;
  };
  /* Safari cannot play Ogg Vorbis everywhere: every .ogg has an AAC (.m4a) copy next to it */
  const oggOK = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs="vorbis"'); } catch (e) { return false; } })();
  PX.audioSrc = (src) => (typeof src === 'string' && !oggOK && /\.ogg$/i.test(src) ? src.replace(/\.ogg$/i, '.m4a') : src);
  const playing = new Set();
  PX.play = function (src, opt = {}) {
    const a = new Audio(PX.audioSrc(src));
    const kind = opt.kind || 'ring';
    a.volume = PX.clamp(opt.volume != null ? opt.volume : PX.vol(kind), 0, 1);
    a.loop = !!opt.loop;
    /* 消音・おやすみモード silence system sounds even when a fixed volume is given; only force (alarms, previews) overrides */
    const silenced = kind !== 'media' && (PX.S.mute || PX.S.dnd);
    if ((a.volume <= 0 || silenced) && !opt.force) return { stop() {}, audio: a };
    a.play().catch(() => {});
    playing.add(a); a.addEventListener('ended', () => playing.delete(a));
    return { audio: a, stop() { a.pause(); playing.delete(a); } };
  };
  PX.stopAllSounds = () => { playing.forEach((a) => a.pause()); playing.clear(); };
  PX.sound = (name) => D.assets.sounds[name];
  PX.ringtoneSrc = (n) => { const r = (D.assets.sounds.ring || []).concat(D.assets.sounds.notify || []).find((x) => x.n === n); return r ? r.src : null; };
  /** short UI click (synthesised, follows 効果音) */
  PX.click = function () {
    if (!PX.S.sfx || PX.S.mute) return;
    try {
      const c = PX.audioCtx(); const o = c.createOscillator(); const g = c.createGain();
      o.frequency.value = 1800; g.gain.value = 0.04 * PX.vol('ring');
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.03);
      o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.035);
    } catch (e) {}
  };
  PX.vibrate = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------------- speech (画面の読み上げ) ---------------- */
  PX.speak = function (text, force) {
    if (!text || (!PX.S.reader && !force) || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-CN' }[PX.S.lang];
      u.volume = PX.vol('media');
      speechSynthesis.speak(u);
    } catch (e) {}
  };

  /* ---------------- toast / dialogs ---------------- */
  PX.toast = function (text, ms) {
    const host = PX.$('#toasts'); if (!host) return;
    const n = PX.el('div.toast', { text });
    host.append(n); PX.speak(text);
    requestAnimationFrame(() => n.classList.add('in'));
    setTimeout(() => { n.classList.remove('in'); setTimeout(() => n.remove(), 400); }, ms || 2200);
  };
  /** PX.dialog({title, text, buttons:[{label, value, kind}], input:{placeholder, type, value}}) -> Promise(value|{value,input}) */
  PX.dialog = function (o) {
    return new Promise((resolve) => {
      const host = PX.$('#dialogs');
      const back = PX.el('div.dialog-back');
      const box = PX.el('div.dialog');
      if (o.title) box.append(PX.el('div.dialog-title', { text: o.title }));
      if (o.text) box.append(PX.el('div.dialog-text', { text: o.text }));
      let input = null;
      if (o.input) {
        input = PX.el('input.dialog-input', { type: o.input.type || 'text', placeholder: o.input.placeholder || '', value: o.input.value || '', inputMode: o.input.inputMode || null, maxLength: o.input.maxLength || null, autocomplete: 'off' });
        box.append(input);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(o.buttons ? o.buttons[o.buttons.length - 1].value : true); });
      }
      if (o.content) box.append(o.content);
      const btns = o.buttons || [{ label: PX.t('OK'), value: true }];
      const row = PX.el('div.dialog-buttons' + (btns.length > 2 ? '.vertical' : ''));
      btns.forEach((b) => row.append(PX.el('button.dialog-btn' + (b.kind ? '.' + b.kind : ''), { text: b.label, onclick: () => done(b.value) })));
      box.append(row);
      back.append(box); host.append(back);
      requestAnimationFrame(() => back.classList.add('in'));
      if (input) setTimeout(() => input.focus(), 60);
      PX.speak([o.title, o.text].filter(Boolean).join('。'));
      function done(v) {
        back.classList.remove('in'); setTimeout(() => back.remove(), 250);
        resolve(o.input ? { value: v, input: input.value } : v);
      }
      if (o.timeout) setTimeout(() => back.isConnected && done(null), o.timeout);
      if (o.mount) o.mount(done);
    });
  };
  PX.alert = (text, title) => PX.dialog({ title, text });
  PX.confirm = (text, title, okLabel, danger) => PX.dialog({ title, text, buttons: [{ label: PX.t('キャンセル'), value: false }, { label: okLabel || PX.t('OK'), value: true, kind: danger ? 'danger' : 'primary' }] });
  PX.prompt = (title, text, input) => PX.dialog({ title, text, input: input || {}, buttons: [{ label: PX.t('キャンセル'), value: false }, { label: PX.t('OK'), value: true, kind: 'primary' }] }).then((r) => (r.value ? r.input : null));
  /** list chooser: resolves with the chosen item's value, or null */
  PX.choose = function (title, items, current) {
    let pick = null;
    const list = PX.el('div.choose-list');
    items.forEach((it) => list.append(PX.el('button.choose-item' + (it.value === current ? '.on' : ''), { text: it.label, onclick: () => pick && pick(it.value) })));
    return PX.dialog({ title, content: list, buttons: [{ label: PX.t('キャンセル'), value: null }], mount: (done) => (pick = done) });
  };

  /* file picker */
  PX.pickFiles = function (accept, multiple) {
    return new Promise((res) => {
      const i = PX.el('input', { type: 'file', accept, multiple: !!multiple, style: { display: 'none' } });
      document.body.append(i);
      i.addEventListener('change', () => { res(Array.from(i.files || [])); i.remove(); });
      i.click();
    });
  };
  PX.download = function (blob, name) {
    const a = PX.el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  /* words used by the HTML version itself (the project's own translations are loaded from data.js) */
  PX.addWords([
    ['OK', 'OK', '확인', '确定'], ['キャンセル', 'Cancel', '취소', '取消'], ['削除', 'Delete', '삭제', '删除'], ['追加', 'Add', '추가', '添加'],
    ['保存', 'Save', '저장', '保存'], ['編集', 'Edit', '편집', '编辑'], ['閉じる', 'Close', '닫기', '关闭'], ['検索', 'Search', '검색', '搜索'],
    ['オン', 'On', '켬', '开'], ['オフ', 'Off', '끔', '关'], ['なし', 'None', '없음', '无'], ['名前', 'Name', '이름', '名称'],
    ['保存容量が足りません', 'Not enough storage', '저장 공간이 부족합니다', '存储空间不足'],
    ['スライドでロック解除', 'Swipe up to unlock', '위로 밀어 잠금 해제', '上滑解锁'],
    ['パスコードを入力', 'Enter Passcode', '암호 입력', '输入密码'], ['パスコードが違います', 'Wrong passcode', '암호가 틀렸습니다', '密码错误'],
    ['新しいパスコード', 'New Passcode', '새 암호', '新密码'], ['もう一度入力', 'Enter again', '다시 입력', '再次输入'],
    ['パスコードが一致しません', 'Passcodes do not match', '암호가 일치하지 않습니다', '密码不一致'],
    ['パスコードを設定しました', 'Passcode set', '암호를 설정했습니다', '已设置密码'], ['パスコードをオフにしました', 'Passcode turned off', '암호를 껐습니다', '已关闭密码'],
    ['パスコードをオフ', 'Turn Passcode Off', '암호 끄기', '关闭密码'], ['パスコードを変更', 'Change Passcode', '암호 변경', '更改密码'],
    ['現在のパスコード', 'Current Passcode', '현재 암호', '当前密码'],
    ['電源を切る', 'Power Off', '전원 끄기', '关机'], ['再起動', 'Restart', '다시 시작', '重新启动'], ['緊急SOS', 'Emergency SOS', '긴급 SOS', '紧急 SOS'],
    ['スライドで電源オフ', 'Slide to power off', '밀어서 전원 끄기', '滑动来关机'],
    ['電源ボタンを押して起動', 'Press to power on', '눌러서 켜기', '按下以开机'],
    ['通知はありません', 'No notifications', '알림 없음', '没有通知'], ['すべて消去', 'Clear All', '모두 지우기', '全部清除'],
    ['最近使ったアプリはありません', 'No recent apps', '최근 사용한 앱 없음', '没有最近使用的应用'],
    ['ホーム編集', 'Edit Home Screen', '홈 화면 편집', '编辑主屏幕'], ['完了', 'Done', '완료', '完成'],
    ['壁紙', 'Wallpaper', '배경화면', '壁纸'], ['写真', 'Photo', '사진', '照片'],
    ['分', 'min', '분', '分钟'], ['なし（自動ロックしない）', 'Never', '안 함', '永不'],
    ['未接続', 'Not Connected', '연결 안 됨', '未连接'], ['接続済み', 'Connected', '연결됨', '已连接'],
    ['このアプリは機能制限されています', 'This app is restricted', '이 앱은 제한되어 있습니다', '此应用已被限制'],
    ['機能制限のパスコード', 'Restrictions Passcode', '제한 암호', '限制密码'],
    ['すべてのデータを削除して初期状態に戻します。よろしいですか？', 'All data will be erased and the phone will be reset. Continue?', '모든 데이터를 삭제하고 초기화합니다. 계속하시겠습니까?', '将删除所有数据并恢复初始状态。是否继续？'],
    ['最新のソフトウェアです', 'Your software is up to date', '최신 소프트웨어입니다', '您的软件是最新版本'],
    ['書き出しました', 'Exported', '내보냈습니다', '已导出'], ['初期化しました', 'Reset complete', '초기화했습니다', '已重置'],
    ['今日', 'Today', '오늘', '今天'], ['予定はありません', 'No events', '일정 없음', '没有日程'],
    ['ファイルがありません', 'No files', '파일 없음', '没有文件'],
    ['インターネットに接続できません', 'No internet connection', '인터넷에 연결할 수 없습니다', '无法连接到互联网'],
    ['ネットワークに接続してください。', 'Please connect to a network.', '네트워크에 연결하세요.', '请连接到网络。'],
    ['緊急地震速報', 'Earthquake Early Warning', '긴급 지진 속보', '紧急地震速报'],
    ['ようこそ', 'Welcome', '환영합니다', '欢迎'], ['はじめる', 'Get Started', '시작하기', '开始'],
    ['ユーザー名', 'User Name', '사용자 이름', '用户名'], ['スキップ', 'Skip', '건너뛰기', '跳过'],
    ['戻る', 'Back', '뒤로', '返回'], ['次へ', 'Next', '다음', '下一步'],
    ['お誕生日おめでとうございます！', 'Happy Birthday!', '생일 축하합니다!', '生日快乐！'],
  ]);
})();
