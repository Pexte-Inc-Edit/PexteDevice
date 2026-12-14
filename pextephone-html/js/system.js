/* PextePhone HTML - system: screen, status bar, lock, home, app windows, multitask, quick control, power, setup */
(function () {
  const { $, $$, el } = PX;
  const A = PX.data.assets;
  const screen = $('#screen');
  const root = document.documentElement.style;

  PX.addWords([
    ['ホーム画面', 'Home Screen', '홈 화면', '主屏幕'], ['ロック画面', 'Lock Screen', '잠금 화면', '锁定屏幕'],
    ['画面の回転がオフです', 'Screen rotation is off', '화면 회전이 꺼져 있습니다', '屏幕旋转已关闭'],
    ['データ通信のコードを入力', 'Enter the data communication code', '데이터 통신 코드 입력', '输入数据通信代码'],
    ['このアプリはまだ使えません', 'This app is not available', '이 앱은 아직 사용할 수 없습니다', '此应用暂不可用'],
    ['バッテリー残量が少なくなっています', 'Battery is low', '배터리가 부족합니다', '电量不足'],
    ['充電しています', 'Charging', '충전 중', '正在充电'], ['充電完了', 'Fully Charged', '충전 완료', '已充满'],
    ['アプリ一覧', 'All Apps', '모든 앱', '所有应用'], ['ホームに追加', 'Add to Home', '홈에 추가', '添加到主屏幕'],
    ['緊急通話', 'Emergency Call', '긴급 통화', '紧急呼叫'], ['しばらくお待ちください', 'Please wait', '잠시 기다려 주세요', '请稍候'],
    ['回試行できます', 'attempts left', '번 남았습니다', '次尝试机会'],
    ['データを初期化しています', 'Erasing data', '데이터를 초기화하는 중', '正在清除数据'],
    ['お使いのブラウザでは利用できません', 'Not available in this browser', '이 브라우저에서는 사용할 수 없습니다', '此浏览器不可用'],
    ['言語', 'Language', '언어', '语言'], ['カラー', 'Color', '색상', '颜色'],
    ['アカウント', 'Account', '계정', '账户'],
    ['アカウント登録はHTML版では使えません（クラウド機能のため）。データはこのブラウザに保存されます。', 'Account registration is not available in the HTML version (cloud feature). Data is saved in this browser.', '계정 등록은 HTML 버전에서 사용할 수 없습니다(클라우드 기능). 데이터는 이 브라우저에 저장됩니다.', 'HTML 版无法注册账户（云功能）。数据保存在此浏览器中。'],
    ['ヒント', 'Tips', '팁', '提示'],
    ['データ通信', 'Mobile Data', '모바일 데이터', '移动数据'], ['メディア', 'Media', '미디어', '媒体'],
  ]);

  /* ---------------- screen size, rotation, look ---------------- */
  PX.land = false;
  const isMobile = () => matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
  function fit() {
    const w = PX.land ? 720 : 360, h = PX.land ? 360 : 720;
    root.setProperty('--sw', w + 'px'); root.setProperty('--sh', h + 'px');
    const mob = isMobile();
    const sc = mob ? Math.min(innerWidth / w, innerHeight / h) : Math.min((innerWidth - 90) / w, (innerHeight - 40) / h);
    root.setProperty('--scale', Math.max(0.25, sc).toFixed(4));
    screen.classList.toggle('land', PX.land);
    document.body.classList.toggle('mobile', mob);
    PX.emit('resize');
  }
  PX.fit = fit;
  PX.scale = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1;
  PX.setLand = function (on) { if (PX.land === on) return; PX.land = on; fit(); renderHome(); };
  addEventListener('resize', () => { fit(); if (PX.S.rotation && isMobile()) PX.setLand(innerWidth > innerHeight); });
  PX.on('set:rotation', (v) => { if (!v) PX.setLand(false); else if (isMobile()) PX.setLand(innerWidth > innerHeight); });

  function applyLook() {
    const S = PX.S;
    const hue = ((S.hue || 0) / 200) * 360;
    root.setProperty('--hue', hue.toFixed(1) + 'deg');
    root.setProperty('--accent', `hsl(${((214 + hue) % 360).toFixed(0)} 100% 62%)`);
    screen.classList.toggle('vivid', !!S.vivid);
    screen.classList.toggle('invert', !!S.invert);
    screen.classList.toggle('mono', !!S.mono);
    screen.classList.toggle('saver', !!S.batterySaver);
    if (!screen.classList.contains('off')) $('#dim').style.opacity = (((100 - S.brightness) / 100) * 0.8 + (S.batterySaver ? 0.1 : 0)).toFixed(3);
  }
  PX.applyLook = applyLook;
  ['hue', 'vivid', 'invert', 'mono', 'brightness', 'batterySaver'].forEach((k) => PX.on('set:' + k, applyLook));

  /* ---------------- wallpapers ---------------- */
  PX.wallUrl = async function (v) {
    if (typeof v === 'string' && v.startsWith('m:')) {
      try { const r = await PX.media.get(v.slice(2)); if (r) return PX.media.url(r); } catch (e) {}
    }
    return A.wallpapers[(v || 1) - 1] || A.wallpapers[0];
  };
  async function applyWall() {
    $('#wall').style.backgroundImage = `url("${await PX.wallUrl(PX.S.wallpaperHome)}")`;
    $('#lock').style.backgroundImage = `url("${await PX.wallUrl(PX.S.wallpaperLock)}")`;
  }
  PX.on('set:wallpaperHome', applyWall); PX.on('set:wallpaperLock', applyWall);

  /* ---------------- battery ---------------- */
  const bat = { level: null, charging: false, known: false };
  PX.bat = bat;
  let lowWarned = 0;
  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      const up = (ev) => {
        const wasCharging = bat.charging;
        bat.level = b.level; bat.charging = b.charging; bat.known = true;
        if (ev && ev.type === 'chargingchange' && b.charging && !wasCharging) { PX.play(PX.sound('charge'), { kind: 'ring' }); PX.notify({ kind: '充電', title: PX.t('充電しています'), text: Math.round(b.level * 100) + '%', silent: true }); }
        const p = Math.round(b.level * 100);
        if (!b.charging && (p === 20 || p === 10) && lowWarned !== p) { lowWarned = p; PX.play(PX.sound('low'), { kind: 'ring' }); PX.notify({ kind: 'バッテリー低下', title: PX.t('バッテリー残量が少なくなっています'), text: p + '%', silent: true }); }
        renderStatus(); PX.emit('battery', bat);
      };
      up(); b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up);
    }).catch(() => {});
  }
  PX.batPct = () => (bat.known ? Math.round(bat.level * 100) : null);
  function batCostume() {
    if (!bat.known) return '不明';
    const p = Math.round(bat.level * 100);
    if (bat.charging) return p >= 100 ? '充電完了' : '充電中';
    const s = Math.max(0, Math.floor(p / 5) * 5);
    return s === 20 || s === 15 ? s + '-Phone' : String(s);
  }

  /* ---------------- network ---------------- */
  PX.online = () => !PX.S.airplane && (PX.S.wifi || (PX.S.data && !!PX.S.dataCode)) && navigator.onLine;
  addEventListener('online', () => { renderStatus(); PX.emit('net'); });
  addEventListener('offline', () => { renderStatus(); PX.emit('net'); });
  PX.toggle = async function (key) {
    const S = PX.S;
    const v = !S[key];
    if (key === 'data' && v && !S.dataCode) { const ok = await PX.askDataCode(); if (!ok) return; }
    if (key === 'airplane' && v) { PX.set('wifi', false); PX.set('bluetooth', false); PX.set('nfc', false); }
    if (key === 'data' && v && S.airplane) { PX.toast(PX.t('機内モード')); return; }
    PX.set(key, v);
    PX.click();
  };
  /* data code: any code of 4+ characters links the line in the HTML version (the original's code check needs the cloud) */
  PX.askDataCode = async function () {
    if (PX.S.dataCode) { PX.toast(PX.t('既にデータ通信に接続されています')); return true; }
    const code = await PX.prompt(PX.t('データ通信'), PX.t('データ通信を利用するには、モバイルデータのコードを入力してください。'), { placeholder: PX.t('データ通信のコードを入力'), inputMode: 'numeric' });
    if (code == null) return false;
    if (code.trim().length < 4) { PX.toast(PX.t('コードが間違っています、後でもう一度「設定」でできます')); return false; }
    PX.set('dataCode', 'linked'); PX.set('data', true);
    PX.toast(PX.t('データ通信に接続できました'));
    return true;
  };
  ['wifi', 'bluetooth', 'nfc', 'data', 'airplane', 'dnd', 'mute', 'batteryPercent', 'h24', 'carrier', 'userName'].forEach((k) => PX.on('set:' + k, () => { renderStatus(); renderQC(); PX.emit('net'); }));

  /* ---------------- status bar ---------------- */
  const sb = $('#status');
  sb.append(el('span.sb-time'), el('span.sb-carrier'), el('span.grow'), el('span.sb-icons'), el('span.sb-pct'), el('img.bat', { alt: '' }), el('div.sb-pull'));
  function renderStatus() {
    const S = PX.S;
    $('.sb-time', sb).textContent = PX.fmtTime();
    $('.sb-carrier', sb).textContent = S.airplane ? '' : S.carrier || '';
    const ic = $('.sb-icons', sb); ic.textContent = '';
    const add = (spr, cos) => { const p = A.status[spr] && A.status[spr][cos]; if (p) ic.append(el('img', { src: p, alt: spr })); };
    if (PX.music && PX.music.playing) add('再生', '再生_画像');
    if (PX.alarmsOn && PX.alarmsOn()) add('アラーム', 'アラーム_画像');
    if (S.dnd) add('おやすみモード', 'おやすみモード_画像');
    if (S.mute) add('消音', '1');
    if (S.nfc) add('NFC', 'NFC_画像');
    if (S.bluetooth) add('Bluetooth', '1');
    if (S.airplane) add('機内モード', '機内モード_画像');
    else {
      if (S.data && S.dataCode && !S.wifi) add('データ通信', navigator.onLine ? '5' : '0');
      add('通信回線', '60');
    }
    if (S.wifi) add('Wi-Fi', navigator.onLine ? '4' : '0');
    const p = PX.batPct();
    $('.sb-pct', sb).textContent = S.batteryPercent && p != null ? p + '%' : '';
    $('img.bat', sb).src = A.status['バッテリー'][batCostume()];
  }
  PX.renderStatus = renderStatus;

  /* ---------------- clock tick & stats ---------------- */
  let lastMin = -1;
  setInterval(() => {
    const d = PX.now();
    if (!PX.off) { PX.S.stats.totalSec++; PX.sessionSec = (PX.sessionSec || 0) + 1; if (PX.sessionSec % 15 === 0) PX.save(); }
    if (d.getMinutes() !== lastMin) { lastMin = d.getMinutes(); renderStatus(); renderLock(); PX.emit('minute', d); checkBirthday(); }
    PX.emit('tick', d);
  }, 1000);
  PX.on('set:h24', () => { renderStatus(); renderLock(); });
  PX.on('lang', () => { renderStatus(); renderLock(); renderHome(); renderQC(); updateBackButtons(); wins.forEach((w) => { if (w.id !== 'settings') w.stack.forEach((s) => s.refresh && s.refresh()); }); });

  /* ---------------- notifications ---------------- */
  const notifs = PX.coll('notifs', []);
  PX.notifs = notifs;
  const notifIcon = (n) => (n.app && A.apps[n.app] ? A.apps[n.app].icon : A.status['通知'][n.kind || '通知'] || A.status['通知']['通知']);
  PX.notifIcon = notifIcon;
  PX.notify = function (o) {
    if (!PX.S.notifications && !o.urgent) return null;
    const n = Object.assign({ id: PX.uid(), time: Date.now() }, o);
    if (!o.transient) notifs.set([n].concat(notifs.get()).slice(0, 60));
    const quiet = PX.S.dnd && !o.urgent;
    if (!quiet) {
      if (!o.silent) PX.play(PX.ringtoneSrc(PX.S.notifySound), { kind: 'ring' });
      if (PX.S.flashAlert) { const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); PX.vibrate([200, 100, 200]); }
      showBanner(n);
      PX.speak([n.title, n.text].filter(Boolean).join('。'));
    }
    renderStatus(); renderBadges(); renderLockNotifs(); renderQC();
    return n;
  };
  PX.clearNotifs = (app) => { notifs.set(app ? notifs.get().filter((n) => n.app !== app) : []); renderBadges(); renderLockNotifs(); renderQC(); renderStatus(); };
  function showBanner(n) {
    if (PX.off) { if (!PX.S.dnd) PX.wake(); }
    const host = $('#notif-banner');
    const full = PX.S.fullNotif && !PX.locked;
    const b = el('div.banner' + (full ? '.full' : ''), {
      onclick: () => { hide(); if (n.app && !PX.locked) PX.openApp(n.app, n.arg); },
    }, el('img', { src: notifIcon(n), alt: '' }), el('div', {}, el('div.b-title', { text: n.title || '' }), el('div.b-text', { text: n.text || '' })));
    host.append(b);
    requestAnimationFrame(() => b.classList.add('in'));
    const hide = () => { b.classList.remove('in'); setTimeout(() => b.remove(), 400); };
    setTimeout(hide, full ? 6000 : 4000);
  }
  function notifRow(n, cls) {
    return el('div.' + cls, { onclick: () => { if (n.app) { if (PX.locked) unlockThen(() => PX.openApp(n.app, n.arg)); else { PX.closeQC(); PX.openApp(n.app, n.arg); } } } },
      el('img', { src: notifIcon(n), alt: '' }),
      el('div', { style: { flex: 1, minWidth: 0 } }, el('b', { text: n.title || '' }), el('div', { text: n.text || '', style: { opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } })),
      el('small', { text: PX.fmtTime(new Date(n.time)), style: { opacity: 0.6 } }));
  }
  function renderBadges() {
    const counts = {};
    notifs.get().forEach((n) => { if (n.app) counts[n.app] = (counts[n.app] || 0) + 1; });
    $$('#home .icon').forEach((ic) => {
      const c = counts[ic.dataset.app] || 0; let b = $('.badge', ic);
      if (!c) { if (b) b.remove(); return; }
      if (!b) { b = el('i.badge'); ic.append(b); }
      b.textContent = c > 99 ? '99+' : c;
    });
  }
  PX.renderBadges = renderBadges;
  PX.on('app', (id) => { if (id && notifs.get().some((n) => n.app === id)) PX.clearNotifs(id); });

  /* ---------------- app windows ---------------- */
  const reg = {}; const wins = new Map(); const recent = [];
  let cur = null;
  PX.registerApp = (id, def) => { reg[id] = def; };
  PX.curApp = () => (cur ? cur.id : null);
  PX.win = (id) => wins.get(id);
  function updateBackButtons() { $$('.app-head .back').forEach((b) => (b.style.backgroundImage = `url("${A.chrome.back[PX.S.lang] || A.chrome.back.ja}")`)); }
  function makeWin(id) {
    const def = reg[id];
    const back = el('button.back', { 'aria-label': PX.t('戻る') });
    back.style.backgroundImage = `url("${A.chrome.back[PX.S.lang] || A.chrome.back.ja}")`;
    const title = el('div.title');
    const head = el('div.app-head', {}, back, title);
    const body = el('div.app-body' + (def.noscroll ? '.noscroll' : ''));
    const node = el('div.app', { dataset: { app: id } }, head, body);
    if (def.noHead) head.hidden = true;
    $('#apps').append(node);
    const w = {
      id, el: node, head, body, stack: [], titleEl: title,
      setTitle(s) { title.dataset.t = s; title.textContent = PX.t(s); },
      setActions(list) {
        $$('.act', head).forEach((b) => b.remove());
        (list || []).forEach((a, i) => head.append(el('button.act' + (i ? '.left2' : ''), { text: a.raw ? a.label : PX.t(a.label), title: a.label, onclick: a.onClick })));
        const top = w.stack[w.stack.length - 1]; if (top) top.actions = list;
      },
      /** root view with the app's name as title */
      root(build, actions) { body.textContent = ''; w.stack = []; return w.push(A.apps[id] ? A.apps[id].ja : id, build, actions, true); },
      push(t, build, actions, isRoot) {
        const v = el('div.view' + (isRoot ? '' : '.in-right'));
        body.append(v);
        const prev = w.stack[w.stack.length - 1];
        const entry = { view: v, title: t, actions: actions || [], refresh: null };
        w.stack.push(entry);
        w.setTitle(t); w.setActions(entry.actions);
        entry.tok = 0;
        /* rebuild into a fresh view and swap when done (builders may be async) */
        entry.refresh = () => {
          const tok = ++entry.tok; const nv = el('div.view');
          const swap = () => {
            if (tok !== entry.tok || !entry.view.isConnected) return;
            const old = entry.view; if (old.classList.contains('out-left')) nv.classList.add('out-left');
            const st = old.scrollTop; old.replaceWith(nv); entry.view = nv; nv.scrollTop = st;
          };
          let r; try { r = build(nv, entry); } catch (e) { console.error(e); }
          if (r && r.then) r.then(swap, swap); else swap();
        };
        build(v, entry);
        if (!isRoot) requestAnimationFrame(() => requestAnimationFrame(() => { entry.view.classList.remove('in-right'); if (prev) prev.view.classList.add('out-left'); }));
        back.classList.toggle('show', w.stack.length > 1);
        return entry;
      },
      pop() {
        if (w.stack.length < 2) return false;
        const top = w.stack.pop(); const prev = w.stack[w.stack.length - 1];
        if (top.onPop) top.onPop();
        const tv = top.view; top.tok++; tv.classList.add('in-right'); prev.view.classList.remove('out-left');
        setTimeout(() => tv.remove(), 320);
        w.setTitle(prev.title); w.setActions(prev.actions);
        if (prev.onShow) prev.onShow();
        back.classList.toggle('show', w.stack.length > 1);
        return true;
      },
      top: () => w.stack[w.stack.length - 1],
      back() { PX.click(); if (def.onBack && def.onBack(w)) return; if (!w.pop()) PX.goHome(); },
      close: () => PX.closeApp(id),
    };
    back.addEventListener('click', () => w.back());
    w.setTitle(A.apps[id] ? A.apps[id].ja : id);
    return w;
  }
  PX.openApp = async function (id, arg) {
    if (!reg[id]) { PX.toast(PX.t('このアプリはまだ使えません')); return null; }
    if (PX.S.restrictions && (PX.S.restrictedApps || []).includes(id)) { const ok = await PX.askRestrict(); if (!ok) return null; }
    closeOverlays();
    let w = wins.get(id); let fresh = false;
    if (!w) { w = makeWin(id); wins.set(id, w); fresh = true; }
    if (cur && cur !== w) { cur.el.classList.add('bg'); if (reg[cur.id].onHide) reg[cur.id].onHide(cur); }
    w.el.classList.remove('bg', 'closing');
    if (cur !== w) { w.el.classList.add('opening'); requestAnimationFrame(() => requestAnimationFrame(() => w.el.classList.remove('opening'))); }
    $('#apps').append(w.el);
    cur = w;
    const i = recent.indexOf(id); if (i >= 0) recent.splice(i, 1); recent.unshift(id);
    if (fresh) { try { reg[id].build(w, arg); } catch (e) { console.error(e); PX.toast('Error: ' + e.message); } }
    else if (arg !== undefined && reg[id].onArg) reg[id].onArg(w, arg);
    if (reg[id].onShow) reg[id].onShow(w);
    PX.emit('app', id);
    PX.click();
    return w;
  };
  PX.goHome = function () {
    closeOverlays();
    if (!cur) { $('#pages').scrollTo({ left: 0, behavior: 'smooth' }); if (homeEditing) setEditing(false); return; }
    const w = cur; cur = null;
    if (reg[w.id].onHide) reg[w.id].onHide(w);
    w.el.classList.add('closing');
    setTimeout(() => { if (cur !== w) { w.el.classList.remove('closing'); w.el.classList.add('bg'); } }, 320);
    PX.emit('app', null);
  };
  PX.closeApp = function (id) {
    const w = wins.get(id); if (!w) return;
    if (reg[id].onClose) try { reg[id].onClose(w); } catch (e) { console.error(e); }
    w.el.remove(); wins.delete(id);
    const i = recent.indexOf(id); if (i >= 0) recent.splice(i, 1);
    if (cur === w) { cur = null; PX.emit('app', null); }
  };
  PX.closeAllApps = () => Array.from(wins.keys()).forEach(PX.closeApp);
  PX.back = function () { if (closeOverlays()) return; if (cur) cur.back(); else PX.goHome(); };
  function closeOverlays() {
    let any = false;
    if (!$('#qc').hidden) { PX.closeQC(); any = true; }
    if (!$('#multitask').hidden) { closeMT(); any = true; }
    if (!$('#power').hidden) { $('#power').hidden = true; any = true; }
    if (drawer && drawer.isConnected) { drawer.remove(); any = true; }
    if (closeEmergency()) any = true;
    return any;
  }
  /* emergency call: with a passcode the phone stays locked and only the emergency dialer is shown */
  function closeEmergency() {
    const em = $('#emergency'); if (!em) return false;
    if (PX.inCall && PX.inCall()) PX.endCall();
    em.remove(); return true;
  }
  PX.emergencyDial = function (preset) {
    if (!PX.locked || !PX.S.passHash || !PX.emergencyPad) { if (PX.locked) hideLock(); PX.openApp('phone', { dial: preset || '110' }); return; }
    closeEmergency(); const pad = $('.pad', lock); if (pad) pad.remove();
    const host = el('div#emergency', {}, el('div.em-title', { text: PX.t('緊急通話') }), el('button.em-cancel', { text: PX.t('キャンセル'), onclick: closeEmergency }));
    screen.append(host);
    PX.emergencyPad(host, preset);
  };
  PX.closeOverlays = closeOverlays;

  /* restrictions passcode (stored as a hash only) */
  PX.askRestrict = async function () {
    if (!PX.S.restrictHash) return true; /* no restrictions passcode on this browser: nothing to check against */
    const v = await PX.prompt(PX.t('機能制限のパスコード'), PX.t('このアプリは機能制限されています'), { type: 'password', inputMode: 'numeric' });
    if (v == null) return false;
    if ((await PX.hash('r:' + v)) === PX.S.restrictHash) return true;
    PX.toast(PX.t('パスコードが違います'));
    return false;
  };

  /* ---------------- home screen ---------------- */
  const SYSTEM_APPS = ['settings', 'store', 'phone', 'files'];
  PX.SYSTEM_APPS = SYSTEM_APPS;
  PX.allApps = () => Object.keys(A.apps);
  PX.installed = () => (PX.S.installed || PX.allApps()).filter((id) => A.apps[id]);
  function layout() {
    const inst = PX.installed();
    const dock = (PX.S.dockApps || []).filter((id) => inst.includes(id)).slice(0, 4);
    let order = (PX.S.homeApps || inst).filter((id) => inst.includes(id) && !dock.includes(id));
    inst.forEach((id) => { if (!order.includes(id) && !dock.includes(id)) order.push(id); });
    return { order, dock };
  }
  function iconEl(id) {
    const a = A.apps[id];
    const sp = el('span', { text: PX.appName(id) }); sp.dataset.t = a.ja;
    return el('button.icon', { dataset: { app: id }, 'aria-label': PX.appName(id) }, el('img', { src: a.icon, alt: '', draggable: false }), sp, SYSTEM_APPS.includes(id) ? null : el('i.rm', { text: '−' }));
  }
  let homeEditing = false;
  function renderHome() {
    const { order, dock } = layout();
    const pages = $('#pages'); const left = pages.scrollLeft; pages.textContent = '';
    const per = PX.land ? 16 : 20;
    const n = Math.max(1, Math.ceil(order.length / per) + (homeEditing ? 1 : 0));
    for (let i = 0; i < n; i++) { const pg = el('div.page'); order.slice(i * per, (i + 1) * per).forEach((id) => pg.append(iconEl(id))); pages.append(pg); }
    pages.scrollLeft = left;
    const d = $('#dock'); d.textContent = ''; dock.forEach((id) => d.append(iconEl(id)));
    const dots = $('#dots'); dots.textContent = ''; for (let i = 0; i < n; i++) dots.append(el('i'));
    updateDots(); renderBadges();
    $('#home').classList.toggle('editing', homeEditing);
    let sm = $('#start-btn'); if (sm) sm.remove();
    if (PX.S.startMenu) $('#home').append(el('button#start-btn', { text: '⌃', 'aria-label': PX.t('アプリ一覧'), onclick: openDrawer }));
  }
  PX.renderHome = renderHome;
  function updateDots() { const p = $('#pages'); const i = Math.round(p.scrollLeft / (p.clientWidth || 1)); $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }
  $('#pages').addEventListener('scroll', updateDots, { passive: true });
  ['installed', 'startMenu'].forEach((k) => PX.on('set:' + k, renderHome));

  function setEditing(on) {
    homeEditing = on; renderHome();
    let b = $('#home-edit-done'); if (b) b.remove();
    if (on) $('#home').append(el('button#home-edit-done', { text: PX.t('完了'), onclick: () => setEditing(false) }));
  }
  PX.editHome = setEditing;

  /* home pointer handling: tap = open, long press background = menu, drag in edit mode = move */
  (function () {
    const home = $('#home');
    let lp = 0, start = null, drag = null;
    home.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      start = { x: e.clientX, y: e.clientY, icon: e.target.closest('.icon'), t: Date.now() };
      clearTimeout(lp);
      if (!start.icon && !e.target.closest('#mini-player,#home-edit-done,#start-btn')) lp = setTimeout(() => { start = null; homeMenu(); }, 600);
      else if (start.icon && !homeEditing) lp = setTimeout(() => { const id = start.icon.dataset.app; start = null; iconMenu(id); }, 600);
      else if (start.icon && homeEditing) {
        e.preventDefault();
        const ic = start.icon; const r = ic.getBoundingClientRect(); const s = PX.scale(); const sr = screen.getBoundingClientRect();
        drag = { rm: !!e.target.closest('.rm'), id: ic.dataset.app, ghost: el('img', { src: A.apps[ic.dataset.app].icon, style: { position: 'absolute', width: '64px', height: '64px', zIndex: 40, pointerEvents: 'none', left: (r.left - sr.left) / s + 'px', top: (r.top - sr.top) / s + 'px', opacity: 0.9 } }), moved: false };
        ic.style.opacity = 0.3; screen.append(drag.ghost); home.setPointerCapture(e.pointerId);
      }
    });
    home.addEventListener('pointermove', (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) clearTimeout(lp);
      if (drag) {
        const s = PX.scale(); const sr = screen.getBoundingClientRect();
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) drag.moved = true; drag.ghost.style.left = (e.clientX - sr.left) / s - 32 + 'px'; drag.ghost.style.top = (e.clientY - sr.top) / s - 32 + 'px';
      }
    });
    const end = (e) => {
      clearTimeout(lp);
      if (drag) {
        drag.ghost.remove(); const id = drag.id; const moved = drag.moved; const rm = drag.rm; drag = null;
        if (!moved && rm) { renderHome(); start = null; PX.confirm(PX.appName(id), PX.t('削除'), PX.t('削除'), true).then((ok) => ok && PX.uninstall(id)); return; }
        if (moved) {
          const t = document.elementFromPoint(e.clientX, e.clientY);
          const target = t && t.closest('.icon'); const inDock = t && t.closest('#dock');
          const { order, dock } = layout();
          const all = { order: order.slice(), dock: dock.slice() };
          const from = all.dock.includes(id) ? 'dock' : 'order';
          if (target && target.dataset.app !== id) {
            const tid = target.dataset.app; const to = all.dock.includes(tid) ? 'dock' : 'order';
            const i1 = all[from].indexOf(id), i2 = all[to].indexOf(tid);
            all[from][i1] = tid; all[to][i2] = id;
          } else if (inDock && from === 'order' && all.dock.length < 4) { all.order.splice(all.order.indexOf(id), 1); all.dock.push(id); }
          else if (!inDock && from === 'dock') { all.dock.splice(all.dock.indexOf(id), 1); all.order.push(id); }
          PX.S.homeApps = all.order; PX.set('dockApps', all.dock);
        }
        renderHome(); start = null; return;
      }
      if (!start) return;
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10;
      const ic = start.icon; start = null;
      if (moved) return;
      if (ic && !homeEditing) PX.openApp(ic.dataset.app);
      else if (!ic && homeEditing && !e.target.closest('#home-edit-done')) setEditing(false);
    };
    home.addEventListener('pointerup', end);
    home.addEventListener('pointercancel', () => { clearTimeout(lp); start = null; if (drag) { drag.ghost.remove(); drag = null; renderHome(); } });
    home.addEventListener('contextmenu', (e) => e.preventDefault());
    home.addEventListener('dragstart', (e) => e.preventDefault());
  })();
  async function homeMenu() {
    PX.vibrate(20);
    const v = await PX.choose(PX.t('ホーム画面'), [{ label: PX.t('ホーム編集'), value: 'edit' }, { label: PX.t('壁紙'), value: 'wall' }].concat(PX.S.startMenu ? [{ label: PX.t('アプリ一覧'), value: 'all' }] : []));
    if (v === 'edit') setEditing(true);
    else if (v === 'wall') { const w = await PX.openApp('settings'); if (w && PX.settingsGo) PX.settingsGo(w, '設定＞カスタマイズ'); }
    else if (v === 'all') openDrawer();
  }
  async function iconMenu(id) {
    PX.vibrate(20);
    const items = [{ label: PX.t('ホーム編集'), value: 'edit' }];
    if (!SYSTEM_APPS.includes(id)) items.push({ label: PX.t('削除'), value: 'rm' });
    const v = await PX.choose(PX.appName(id), items);
    if (v === 'edit') setEditing(true);
    if (v === 'rm' && (await PX.confirm(PX.appName(id), PX.t('削除'), PX.t('削除'), true))) PX.uninstall(id);
  }
  PX.uninstall = function (id) {
    if (SYSTEM_APPS.includes(id)) return;
    PX.closeApp(id);
    PX.set('installed', PX.installed().filter((x) => x !== id));
  };
  PX.install = function (id) { const inst = PX.installed(); if (!inst.includes(id)) PX.set('installed', inst.concat(id)); };

  /* start menu: list of all apps */
  let drawer = null;
  function openDrawer() {
    if (drawer) drawer.remove();
    const q = el('input.field', { type: 'search', placeholder: PX.t('検索'), style: { width: '320px' } });
    const list = el('div.page', { style: { width: 'auto', height: 'auto', padding: '10px 0' } });
    const fill = () => {
      list.textContent = '';
      PX.installed().map((id) => [PX.appName(id), id]).sort((a, b) => a[0].localeCompare(b[0])).filter(([n]) => n.toLowerCase().includes(q.value.toLowerCase())).forEach(([, id]) => {
        const ic = iconEl(id); ic.onclick = () => { drawer.remove(); PX.openApp(id); }; list.append(ic);
      });
    };
    q.addEventListener('input', fill);
    drawer = el('div#drawer', {}, el('div.dr-head', {}, el('b', { text: PX.t('アプリ一覧') }), el('button', { text: '✕', onclick: () => drawer.remove() })), q, list);
    fill(); screen.append(drawer);
  }
  PX.openDrawer = openDrawer;

  /* ---------------- multitask ---------------- */
  function openMT() {
    if (PX.locked || PX.off) return;
    const mt = $('#multitask'); const cards = $('#mt-cards'); cards.textContent = '';
    $('#mt-empty').textContent = PX.t('最近使ったアプリはありません');
    $('#mt-clear').textContent = PX.t('すべて消去');
    const ids = recent.filter((id) => wins.has(id));
    $('#mt-empty').hidden = ids.length > 0; $('#mt-clear').hidden = !ids.length;
    ids.forEach((id) => {
      const w = wins.get(id);
      const clone = w.el.cloneNode(true); clone.classList.remove('bg', 'opening', 'closing');
      $$('video,audio', clone).forEach((m) => m.remove());
      const card = el('div.mt-card', { dataset: { app: id } }, el('div.cap', {}, el('img', { src: A.apps[id].icon, alt: '' }), el('span', { text: PX.appName(id) })), el('div.frame', {}, clone));
      let sy = null, dy = 0;
      card.addEventListener('pointerdown', (e) => { sy = e.clientY; dy = 0; card.setPointerCapture(e.pointerId); });
      card.addEventListener('pointermove', (e) => { if (sy == null) return; dy = Math.min(0, e.clientY - sy) / PX.scale(); card.style.transform = `translateY(${dy}px)`; });
      card.addEventListener('pointerup', () => {
        sy = null; card.style.transform = '';
        if (dy < -90) { card.classList.add('gone'); setTimeout(() => { card.remove(); PX.closeApp(id); if (!$('.mt-card')) { $('#mt-empty').hidden = false; $('#mt-clear').hidden = true; } }, 250); }
        else if (Math.abs(dy) < 8) { closeMT(); PX.openApp(id); }
      });
      cards.append(card);
    });
    if (cur) { cur.el.classList.add('bg'); }
    mt.hidden = false;
  }
  function closeMT() { $('#multitask').hidden = true; if (cur) cur.el.classList.remove('bg'); }
  PX.openMultitask = openMT;
  $('#mt-clear').addEventListener('click', () => { PX.closeAllApps(); closeMT(); PX.goHome(); });
  $('#multitask').addEventListener('click', (e) => { if (e.target.id === 'multitask' || e.target.id === 'mt-cards' || e.target.id === 'mt-empty') { closeMT(); } });

  /* ---------------- navigation bar gestures ---------------- */
  (function () {
    const nav = $('#nav'); let sy = null, hold = 0, fired = false;
    nav.addEventListener('pointerdown', (e) => { sy = e.clientY; fired = false; nav.setPointerCapture(e.pointerId); });
    nav.addEventListener('pointermove', (e) => {
      if (sy == null) return; const dy = (sy - e.clientY) / PX.scale();
      if (cur && dy > 0) { cur.el.style.transform = `translateY(${-dy * 0.6}px) scale(${Math.max(0.6, 1 - dy / 800)})`; cur.el.style.borderRadius = '30px'; }
      clearTimeout(hold);
      if (dy > 60 && !fired) hold = setTimeout(() => { fired = true; reset(); openMT(); }, 450);
    });
    const reset = () => { if (cur) { cur.el.style.transform = ''; cur.el.style.borderRadius = ''; } };
    nav.addEventListener('pointerup', (e) => {
      clearTimeout(hold); if (sy == null) return; const dy = (sy - e.clientY) / PX.scale(); sy = null; reset();
      if (fired) return;
      if (PX.locked) { if (dy > 30) tryUnlock(); return; }
      if (dy > 200) openMT();
      else if (dy > 25) PX.goHome();
      else if (Math.abs(dy) < 6) { /* tap */ }
    });
    nav.addEventListener('pointercancel', () => { clearTimeout(hold); sy = null; reset(); });
    PX.on('app', (id) => nav.classList.toggle('dark', !!(id && reg[id] && reg[id].lightBg)));
  })();

  /* ---------------- quick control ---------------- */
  const qc = $('#qc');
  const QC_TILES = [['機内モード', 'airplane'], ['Wi-Fi', 'wifi'], ['データ通信', 'data'], ['Bluetooth', 'bluetooth'], ['おやすみモード', 'dnd'], ['消音', 'mute'], ['NFC', 'nfc'], ['バッテリーセーバー', 'batterySaver']];
  function rangeEl(key, min, max, onInput) {
    const r = el('input', { type: 'range', min, max, value: PX.S[key] });
    const paint = () => r.style.setProperty('--p', ((r.value - min) / (max - min)) * 100 + '%');
    paint();
    r.addEventListener('input', () => { paint(); PX.set(key, +r.value); if (onInput) onInput(+r.value); });
    return r;
  }
  PX.rangeEl = rangeEl;
  function renderQC() {
    if (qc.hidden) return;
    const open = qc.classList.contains('open');
    qc.textContent = '';
    const S = PX.S;
    const icon = el('img.user', { src: S.userIcon || A.qc['ユーザーアイコン']['コスチューム1'], alt: '' });
    const head = el('div.q-head', {}, icon, el('div.name', { text: S.userName || PX.t('ユーザー名') }),
      el('button', { 'aria-label': PX.t('設定'), onclick: () => { PX.closeQC(); PX.openApp('settings'); } }, el('img', { src: A.qc['設定']['設定_画像'], alt: '' })),
      el('button', { 'aria-label': PX.t('電源を切る'), onclick: () => { PX.closeQC(); openPower(); } }, el('img', { src: A.qc['電源メニュー']['電源メニュー_画像'], alt: '' })));
    const grid = el('div.q-grid');
    QC_TILES.forEach(([name, key]) => {
      const lab = el('span', { text: PX.t(name) });
      grid.append(el('button.q-tile', { onclick: () => PX.toggle(key), 'aria-pressed': String(!!S[key]) }, el('img', { src: A.qc[name][S[key] ? 'ON' : 'OFF'], alt: '' }), lab));
    });
    const bright = el('div.q-slider', {}, el('span', { text: '☀' }), rangeEl('brightness', 10, 100));
    const vol = el('div.q-slider', {}, el('span', { text: '♪' }), rangeEl('mediaVol', 0, 100, () => PX.emit('volume')));
    const panel = el('div.panel', {}, head, grid, bright, vol);
    if (S.appQC && PX.music && PX.music.title) {
      panel.append(el('div.q-notif', {}, el('img', { src: A.apps.music.icon, alt: '' }), el('div', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, text: PX.music.title }),
        el('button', { text: '⏮', onclick: () => PX.music.prev() }), el('button', { text: PX.music.playing ? '⏸' : '▶', onclick: () => PX.music.toggle() }), el('button', { text: '⏭', onclick: () => PX.music.next() })));
    }
    const list = notifs.get();
    panel.append(el('div.q-notifs-head', {}, el('span', { text: PX.t('通知') }), list.length ? el('button', { onclick: () => PX.clearNotifs(), 'aria-label': PX.t('すべて消去') }, el('img', { src: A.qc['通知削除']['通知削除_画像'], alt: '', style: { height: '26px' } })) : null));
    const nl = el('div.q-notifs');
    if (!list.length) nl.append(el('div.empty', { text: PX.t('通知はありません'), style: { padding: '14px' } }));
    list.forEach((n) => nl.append(notifRow(n, 'q-notif')));
    panel.append(nl, el('div.grip'));
    qc.append(panel);
    if (open) qc.classList.add('open');
    let sy = null;
    panel.addEventListener('pointerdown', (e) => { if (e.target.closest('input,button,.q-notif')) return; sy = e.clientY; });
    panel.addEventListener('pointerup', (e) => { if (sy != null && sy - e.clientY > 40) PX.closeQC(); sy = null; });
  }
  PX.renderQC = renderQC;
  PX.openQC = function () {
    if (PX.off) return;
    if (PX.locked && !PX.S.qcOnLock) return;
    qc.hidden = false; renderQC();
    requestAnimationFrame(() => requestAnimationFrame(() => qc.classList.add('open')));
  };
  PX.closeQC = function () { qc.classList.remove('open'); setTimeout(() => { if (!qc.classList.contains('open')) qc.hidden = true; }, 320); };
  qc.addEventListener('click', (e) => { if (e.target === qc) PX.closeQC(); });
  PX.on('coll:notifs', renderQC); PX.on('music', () => { renderQC(); renderStatus(); });
  (function () {
    const pull = $('.sb-pull', sb); let sy = null;
    pull.addEventListener('pointerdown', (e) => { sy = e.clientY; pull.setPointerCapture(e.pointerId); });
    pull.addEventListener('pointermove', (e) => { if (sy != null && (e.clientY - sy) / PX.scale() > 30) { sy = null; PX.openQC(); } });
    pull.addEventListener('pointerup', () => { if (sy != null) { sy = null; PX.openQC(); } });
  })();

  /* ---------------- power menu, sleep, boot ---------------- */
  const power = $('#power');
  function openPower() {
    if (PX.off) return;
    power.textContent = '';
    power.append(
      el('button.pw-btn', { onclick: () => { power.hidden = true; PX.powerOff(false); } }, el('b', { text: '⏻' }), el('span', { text: PX.t('電源を切る') })),
      el('button.pw-btn', { onclick: () => { power.hidden = true; PX.powerOff(true); } }, el('b', { text: '⟳' }), el('span', { text: PX.t('再起動') })),
      el('button.pw-btn.sos', { onclick: () => { power.hidden = true; PX.emergencyDial('110'); } }, el('b', { text: 'SOS' }), el('span', { text: PX.t('緊急SOS') })),
      el('button.pw-cancel', { text: PX.t('キャンセル'), onclick: () => (power.hidden = true) }));
    power.hidden = false;
  }
  PX.openPower = openPower;

  PX.off = true; PX.asleep = false; PX.locked = false;
  const boot = $('#boot');
  PX.boot = async function () {
    PX.off = false; PX.asleep = false;
    screen.classList.remove('off'); applyLook();
    boot.className = ''; boot.textContent = '';
    const maker = el('img.logo-in', { src: A.boot.maker, alt: 'Pexte' }); boot.append(maker);
    await PX.sleep(1500);
    boot.textContent = '';
    boot.append(el('img.logo-in', { src: A.boot.logo, alt: 'MythraOS' }), el('div.spin'));
    await PX.sleep(1900);
    PX.S.stats.bootCount++; PX.S.stats.lastBoot = Date.now(); if (!PX.S.stats.firstBoot) PX.S.stats.firstBoot = Date.now(); PX.sessionSec = 0; PX.save();
    renderHome(); renderStatus(); applyWall();
    if (!PX.S.setupDone) { boot.classList.add('gone'); PX.runSetup(); return; }
    showLock(true);
    boot.classList.add('gone');
    resetIdle();
  };
  PX.powerOff = async function (restart) {
    PX.stopAllSounds(); if (PX.music) PX.music.stop();
    PX.emit('poweroff');
    closeOverlays(); PX.closeAllApps(); cur = null;
    boot.className = ''; boot.textContent = '';
    boot.append(el('div.spin'));
    await PX.sleep(1200);
    PX.off = true; PX.locked = false; $('#lock').hidden = true; $('#setup').hidden = true;
    PX.save();
    if (restart) { PX.boot(); return; }
    boot.textContent = '';
    boot.append(el('div.hint', { text: PX.t('電源ボタンを押して起動') }));
  };
  PX.sleepScreen = function () {
    if (PX.off || PX.asleep || !PX.S.setupDone) return;
    PX.asleep = true; closeOverlays();
    screen.classList.add('off'); $('#dim').style.opacity = 1;
    if (cur && reg[cur.id].onHide) reg[cur.id].onHide(cur);
    PX.emit('sleep');
    showLock(false);
  };
  PX.wake = function () {
    if (PX.off) return;
    if (!PX.asleep) return;
    PX.asleep = false; screen.classList.remove('off'); applyLook(); resetIdle();
    renderLock();
  };
  $('#dim').addEventListener('click', () => { if (PX.asleep) PX.wake(); });

  let idleT = 0;
  function resetIdle() {
    clearTimeout(idleT);
    const m = PX.S.sleepMin;
    if (!m || PX.off || PX.asleep) return;
    idleT = setTimeout(() => { if (PX.keepAwake && PX.keepAwake()) resetIdle(); else PX.sleepScreen(); }, m * 60000);
  }
  PX.resetIdle = resetIdle;
  ['pointerdown', 'keydown', 'wheel'].forEach((ev) => addEventListener(ev, resetIdle, { passive: true }));
  PX.on('set:sleepMin', resetIdle);

  /* hardware buttons */
  (function () {
    const pw = $('#hw-power'); let t = 0, long = false;
    pw.addEventListener('pointerdown', () => { long = false; t = setTimeout(() => { long = true; if (!PX.off) openPower(); }, 700); });
    pw.addEventListener('pointerup', () => {
      clearTimeout(t); if (long) return;
      if (PX.off) { if (boot.querySelector('.hint')) PX.boot(); }
      else if (PX.asleep) PX.wake();
      else PX.sleepScreen();
    });
    const vol = (d) => { if (PX.off) return; const k = PX.S.volSwitch || PX.mediaActive && PX.mediaActive() ? 'mediaVol' : 'ringVol'; PX.set(k, PX.clamp(PX.S[k] + d, 0, 100)); PX.emit('volume'); PX.toast((k === 'mediaVol' ? PX.t('メディア') : PX.t('着信音')) + '  ' + PX.S[k] + '%', 900); };
    $('#hw-volup').addEventListener('click', () => vol(10));
    $('#hw-voldown').addEventListener('click', () => vol(-10));
    $('#hw-rotate').addEventListener('click', () => { if (PX.off) return; if (!PX.S.rotation) { PX.toast(PX.t('画面の回転がオフです')); return; } PX.setLand(!PX.land); });
  })();
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,[contenteditable]')) return;
    if (e.key === 'Escape') { e.preventDefault(); if (!PX.locked && !PX.off) PX.back(); }
    if (e.key === 'Home') { e.preventDefault(); if (!PX.locked && !PX.off) PX.goHome(); }
  });

  /* ---------------- lock screen ---------------- */
  const lock = $('#lock');
  function buildLock() {
    lock.textContent = '';
    const camBtn = el('button.l-quick.l-cam', { 'aria-label': PX.appName('camera'), onclick: () => unlockThen(() => PX.openApp('camera')) }, el('img', { src: A.apps.camera.icon, alt: '', style: { width: '30px' } }));
    const phBtn = el('button.l-quick.l-ph', { 'aria-label': PX.appName('phone'), onclick: () => unlockThen(() => PX.openApp('phone')) }, el('img', { src: A.apps.phone.icon, alt: '', style: { width: '30px' } }));
    lock.append(el('div.top'), el('div.l-time'), el('div.l-date'), el('div.l-alarm'), el('div.l-notifs'), el('div.l-player', { hidden: true }), el('div.l-charge'), el('div.l-hint'), phBtn, camBtn);
  }
  function renderLock() {
    if (lock.hidden) return;
    $('.l-time', lock).textContent = PX.fmtTime().replace(/ (AM|PM)$/, '');
    $('.l-date', lock).textContent = PX.fmtDate(null, false);
    $('.l-hint', lock).textContent = PX.t('スライドでロック解除');
    const na = PX.nextAlarm && PX.nextAlarm();
    $('.l-alarm', lock).textContent = na ? '⏰ ' + na : '';
    const p = PX.batPct();
    $('.l-charge', lock).textContent = bat.charging && p != null ? (p >= 100 ? PX.t('充電完了') : PX.t('充電しています') + '  ' + p + '%') : '';
    renderLockPlayer();
  }
  function renderLockNotifs() {
    if (lock.hidden) return;
    const box = $('.l-notifs', lock); if (!box) return; box.textContent = '';
    if (!PX.S.notifOnLock) return;
    notifs.get().slice(0, 8).forEach((n) => box.append(notifRow(n, 'l-notif')));
  }
  function renderLockPlayer() {
    const pl = $('.l-player', lock); if (!pl) return;
    const m = PX.music;
    if (!m || !m.title) { pl.hidden = true; return; }
    pl.hidden = false; pl.textContent = '';
    pl.append(el('div.t', { text: '♪ ' + m.title }), el('div.c', {}, el('button', { text: '⏮', onclick: () => m.prev() }), el('button', { text: m.playing ? '⏸' : '▶', onclick: () => m.toggle() }), el('button', { text: '⏭', onclick: () => m.next() })));
  }
  PX.on('music', () => { renderLockPlayer(); renderMini(); });
  PX.on('battery', renderLock);
  PX.on('set:notifOnLock', renderLockNotifs);
  function showLock(animateIn) {
    PX.locked = true; closeOverlays();
    buildLock(); lock.hidden = false; lock.classList.remove('away'); lock.style.transform = '';
    renderLock(); renderLockNotifs();
    $('#nav').classList.remove('dark');
  }
  PX.lockNow = () => showLock();
  function hideLock() {
    lock.classList.add('away'); PX.locked = false;
    setTimeout(() => { if (!PX.locked) { lock.hidden = true; lock.classList.remove('away'); lock.textContent = ''; } }, 420);
    if (cur && reg[cur.id].onShow) reg[cur.id].onShow(cur);
    checkBirthday();
  }
  let afterUnlock = null;
  function unlockThen(fn) { afterUnlock = fn; tryUnlock(); }
  function tryUnlock() {
    closeEmergency();
    if (!PX.S.passHash) { hideLock(); const f = afterUnlock; afterUnlock = null; if (f) f(); return; }
    showPad();
  }
  /* passcode pad (the code itself is never stored; only its hash and length) */
  PX.makePad = function (o) {
    let code = '';
    const dots = el('div.p-dots');
    const msg = el('div', { style: { minHeight: '20px', fontSize: '13px', color: '#ffb4b4', marginTop: '-24px', marginBottom: '8px' } });
    const draw = () => { dots.textContent = ''; const n = o.len || Math.max(4, code.length); for (let i = 0; i < n; i++) dots.append(el('i' + (i < code.length ? '.on' : ''))); };
    const keys = el('div.p-keys');
    const press = async (k) => {
      PX.click();
      if (k === 'del') { if (code) code = code.slice(0, -1); else if (o.onCancel) o.onCancel(); draw(); return; }
      if (k === 'ok') { if (code.length >= 4) submit(); else msg.textContent = PX.t('4 桁以上入力してください'); return; }
      if (code.length >= (o.len || 8)) return;
      code += k; draw();
      if (o.len && code.length === o.len) submit();
    };
    async function submit() {
      const c = code; code = '';
      const r = await o.onSubmit(c);
      if (r === true) return;
      draw(); dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); PX.vibrate(200);
      msg.textContent = typeof r === 'string' ? r : '';
    }
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach((d) => keys.append(el('button', { text: d, onclick: () => press(d) })));
    keys.append(o.len ? el('button.txt', { text: o.leftLabel || '', onclick: () => o.onLeft && o.onLeft(), style: o.leftLabel ? {} : { visibility: 'hidden' } }) : el('button.txt', { text: PX.t('完了'), onclick: () => press('ok') }));
    keys.append(el('button', { text: '0', onclick: () => press('0') }));
    keys.append(el('button.txt', { text: PX.t('削除'), onclick: () => press('del') }));
    const node = el('div.pad', {}, el('div.p-title', { text: o.title }), dots, msg, keys);
    node.addEventListener('keydown', (e) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter' && !o.len) press('ok'); });
    node.tabIndex = -1; setTimeout(() => node.focus(), 50);
    draw();
    return node;
  };
  function showPad() {
    if ($('.pad', lock)) return;
    const S = PX.S;
    const pad = PX.makePad({
      title: PX.t('パスコードを入力'), len: S.passLen || 4, leftLabel: PX.t('緊急通話'),
      onLeft: () => { pad.remove(); PX.emergencyDial(''); },
      onCancel: () => pad.remove(),
      onSubmit: async (c) => {
        if ((await PX.hash(c)) === S.passHash) { PX.set('failCount', 0); pad.remove(); hideLock(); const f = afterUnlock; afterUnlock = null; if (f) f(); return true; }
        PX.set('failCount', (S.failCount || 0) + 1);
        if (S.eraseAfter10) {
          if (S.failCount >= 10) { pad.remove(); PX.toast(PX.t('データを初期化しています'), 3000); await PX.sleep(1500); await PX.resetAll(); location.reload(); return true; }
          return PX.t('パスコードが間違っています') + ' (' + (10 - S.failCount) + ' ' + PX.t('回試行できます') + ')';
        }
        return PX.t('パスコードが間違っています');
      },
    });
    lock.append(pad);
  }
  (function () {
    let sy = null, dy = 0;
    lock.addEventListener('pointerdown', (e) => { if (e.target.closest('.pad,button,.l-notif,.l-player')) return; sy = e.clientY; dy = 0; lock.setPointerCapture(e.pointerId); lock.style.transition = 'none'; });
    lock.addEventListener('pointermove', (e) => { if (sy == null) return; dy = Math.min(0, (e.clientY - sy) / PX.scale()); lock.style.transform = `translateY(${dy}px)`; });
    lock.addEventListener('pointerup', () => {
      if (sy == null) return; sy = null; lock.style.transition = ''; lock.style.transform = '';
      if (dy < -90) tryUnlock();
    });
  })();

  /* home mini player */
  function renderMini() {
    const mp = $('#mini-player'); const m = PX.music;
    $('#home').classList.toggle('has-mini', !!(m && m.title));
    if (!m || !m.title) { mp.hidden = true; return; }
    mp.hidden = false; mp.textContent = '';
    mp.append(el('img', { src: A.apps.music.icon, alt: '', style: { width: '34px' }, onclick: () => PX.openApp('music') }), el('div.title', { text: m.title, onclick: () => PX.openApp('music') }),
      el('button', { text: '⏮', onclick: () => m.prev() }), el('button', { text: m.playing ? '⏸' : '▶', onclick: () => m.toggle() }), el('button', { text: '⏭', onclick: () => m.next() }));
  }

  /* birthday */
  function checkBirthday() {
    const S = PX.S;
    if (!S.birthdayOn || !S.birthday || PX.locked || PX.off || !S.setupDone) return;
    const d = PX.now(); const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    const [, mm, dd] = S.birthday.split('-').map(Number);
    if (mm === d.getMonth() + 1 && dd === d.getDate() && S.birthdayShown !== key) {
      PX.set('birthdayShown', key);
      PX.dialog({ title: '🎂 ' + PX.t('お誕生日おめでとうございます！'), text: S.userName || '' });
    }
  }
  PX.checkBirthday = checkBirthday;

  /* ---------------- setup wizard ---------------- */
  const SWATCH_HUES = [0, 25, 50, 75, 100, 125, 150, 175];
  PX.SWATCH_HUES = SWATCH_HUES;
  PX.hueColor = (h) => `hsl(${((214 + (h / 200) * 360) % 360).toFixed(0)} 100% 60%)`;
  PX.runSetup = function () {
    const box = $('#setup'); box.hidden = false;
    const brand = 'PextePhone';
    let step = 0;
    const steps = [
      () => [PX.t('●へようこそ！').replace('●', brand), '', el('img', { src: A.boot.logo, alt: '', style: { width: '180px', margin: '20px 0' } }), langPicker()],
      () => [PX.t('アカウント'), PX.t('アカウント登録はHTML版では使えません（クラウド機能のため）。データはこのブラウザに保存されます。')],
      () => [PX.t('ユーザー名'), PX.t('ユーザーアイコンを設定してください。(後から変更できます。)'), userPicker()],
      () => [PX.t('カラー'), PX.t('ユーザーの好みのカラーを選択してください。(後から変更できます。)'), huePicker()],
      () => [PX.t('パスコード設定'), PX.t('セキュリティを強化するには、パスワードを設定してください。'), el('button.btn', { text: PX.S.passHash ? PX.t('パスコードを変更') : PX.t('パスコード設定'), onclick: () => PX.setPasscodeFlow().then(render) }), el('p', { text: PX.S.passHash ? '✓ ' + PX.t('パスコードを設定しました') : '' })],
      () => [PX.t('データ通信'), PX.t('データ通信を利用するには、モバイルデータのコードを入力してください。'), el('button.btn', { text: PX.t('コード入力'), onclick: () => PX.askDataCode().then(render) }), el('p', { text: PX.S.dataCode ? '✓ ' + PX.t('データ通信に接続できました') : '' })],
      () => [PX.t('利用契約'), PX.t('利用契約について「次へ」のボタンを押していただくと、本利用契約に同意したものとみなされます。'), el('div.note', { text: PX.data.terms[PX.S.lang] || PX.data.terms.ja, style: { textAlign: 'left', maxHeight: '330px', overflowY: 'auto', background: 'rgba(0,0,0,.3)', borderRadius: '12px', padding: '10px' } })],
      () => [PX.t('ヒント'), [PX.t('画面上部よりプルダウン操作を行うことで、クイックコントロールのメニューへアクセスができます。'), PX.t('画面下部のバーを起点とした上方へのフリック操作でホームへ戻り、深いスワイプ操作によってマルチタスクの展開が可能です。'), PX.t('ホーム画面上の背景部分を長押しし、「ホーム編集」を選択することでアイコンの配置変更が可能となります。なお、背景を再度タップすることで編集内容が確定（固定）されます。'), PX.t('操作方法の詳細につきましては、[設定] ＞ [その他のシステム] ＞ [ヘルプ] よりご確認いただけます。')].join('\n\n')],
      () => [PX.t('完了'), PX.t('あなたの●がセットアップを完了しました。それでは！').replace('●', brand), el('img', { src: A.apps.settings.icon, alt: '', style: { width: '90px', margin: '20px' } })],
    ];
    function langPicker() {
      const wrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } });
      [['ja', '日本語'], ['en', 'English'], ['ko', '한국어'], ['zh', '中文']].forEach(([k, n]) => wrap.append(el('button.row', { style: { justifyContent: 'center', width: '240px' }, onclick: () => { PX.set('lang', k); render(); } }, el('span', { text: (PX.S.lang === k ? '✓ ' : '') + n }))));
      return wrap;
    }
    function userPicker() {
      const img = el('img.avatar', { src: PX.S.userIcon || A.qc['ユーザーアイコン']['コスチューム1'], alt: '' });
      const name = el('input.field', { value: PX.S.userName || '', placeholder: PX.t('ユーザー名'), maxLength: 20 });
      name.addEventListener('input', () => PX.set('userName', name.value.trim()));
      return [img, el('button.btn.gray', { text: PX.t('アイコンを追加'), onclick: async () => { const u = await PX.pickIconImage(); if (u) { PX.set('userIcon', u); img.src = u; } } }), name];
    }
    function huePicker() {
      const g = el('div.swatches');
      SWATCH_HUES.forEach((h) => g.append(el('button' + ((PX.S.hue || 0) === h ? '.on' : ''), { style: { background: PX.hueColor(h) }, 'aria-label': 'color ' + h, onclick: () => { PX.set('hue', h); render(); } })));
      return g;
    }
    function render() {
      box.textContent = '';
      const [title, text, ...extra] = steps[step]();
      const body = el('div.s-body', {}, el('h1', { text: title }), text ? el('p', { text }) : null, extra);
      const prev = el('button.btn.gray', { text: PX.t('戻る'), onclick: () => { step--; render(); } });
      if (step === 0) prev.style.visibility = 'hidden';
      const last = step === steps.length - 1;
      const next = el('button.btn', { text: last ? PX.t('完了') : PX.t('次へ'), onclick: () => { if (last) finish(); else { step++; render(); } } });
      box.append(body, el('div.s-nav', {}, prev, next));
      PX.speak(title + '。' + (text || ''));
    }
    function finish() {
      PX.set('setupDone', true);
      box.hidden = true;
      PX.S.stats.firstBoot = PX.S.stats.firstBoot || Date.now(); PX.save();
      PX.toast(PX.t('ようこそ'));
      resetIdle();
    }
    render();
  };

  /* resize an image file to a small square data URL (user icon) */
  PX.pickIconImage = async function () {
    const [f] = await PX.pickFiles('image/*');
    if (!f) return null;
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const c = document.createElement('canvas'); c.width = c.height = 160;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
      return c.toDataURL('image/jpeg', 0.85);
    } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
  };

  /* passcode set / change / off. Only a SHA-256 hash and the length are stored. */
  PX.setPasscodeFlow = function () {
    return new Promise((resolve) => {
      const host = el('div', { style: { position: 'absolute', inset: 0, zIndex: 76, background: '#0b1220' } });
      screen.append(host);
      const close = (v) => { host.remove(); resolve(v); };
      let first = null;
      const ask = (title) => {
        host.textContent = '';
        const pad = PX.makePad({
          title, onCancel: () => close(false),
          onSubmit: async (c) => {
            if (first == null) { first = c; ask(PX.t('もう一度入力')); return true; }
            if (c !== first) { first = null; ask(PX.t('新しいパスコード')); PX.toast(PX.t('パスコードが一致しません')); return true; }
            PX.set('passHash', await PX.hash(c)); PX.set('passLen', c.length); PX.set('failCount', 0);
            PX.toast(PX.t('パスコードを設定しました')); close(true); return true;
          },
        });
        pad.append(el('button.btn.gray', { text: PX.t('キャンセル'), style: { marginTop: '18px' }, onclick: () => close(false) }));
        host.append(pad);
      };
      const start = () => ask(PX.t('新しいパスコード'));
      if (PX.S.passHash) {
        const pad = PX.makePad({
          title: PX.t('現在のパスコード'), len: PX.S.passLen || 4, onCancel: () => close(false),
          onSubmit: async (c) => { if ((await PX.hash(c)) === PX.S.passHash) { start(); return true; } return PX.t('パスコードが間違っています'); },
        });
        pad.append(el('button.btn.gray', { text: PX.t('キャンセル'), style: { marginTop: '18px' }, onclick: () => close(false) }));
        host.append(pad);
      } else start();
    });
  };
  PX.verifyPasscode = function () {
    if (!PX.S.passHash) return Promise.resolve(true);
    return new Promise((resolve) => {
      const host = el('div', { style: { position: 'absolute', inset: 0, zIndex: 76, background: '#0b1220' } });
      const close = (v) => { host.remove(); resolve(v); };
      const pad = PX.makePad({
        title: PX.t('現在のパスコード'), len: PX.S.passLen || 4, onCancel: () => close(false),
        onSubmit: async (c) => { if ((await PX.hash(c)) === PX.S.passHash) { close(true); return true; } return PX.t('パスコードが間違っています'); },
      });
      pad.append(el('button.btn.gray', { text: PX.t('キャンセル'), style: { marginTop: '18px' }, onclick: () => close(false) }));
      host.append(pad); screen.append(host);
    });
  };

  screen.addEventListener('dragstart', (e) => { if (!e.target.closest('input,textarea')) e.preventDefault(); });

  /* ---------------- init ---------------- */
  PX.initSystem = function () {
    fit(); applyLook(); applyWall(); renderStatus(); renderHome();
    if (PX.S.rotation && isMobile()) PX.setLand(innerWidth > innerHeight);
  };
})();
