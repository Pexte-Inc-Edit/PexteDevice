/* PextePhone HTML - Settings app (pages follow the 5.0.1 settings rows) */
(function () {
  const { el } = PX;
  const A = PX.data.assets;
  const DEVICE = { version: '5.0.1', model: 'PextePhone 2011', cpu: 'PexteChip 26 Core8', memory: 16, storage: 512, uiux: '3.0', wifi: '7', bt: '6.1', kernel: '4.0', tls: '1.3' };
  PX.DEVICE = DEVICE;

  PX.addWords([
    ['明るさ', 'Brightness', '밝기', '亮度'], ['バッテリー', 'Battery', '배터리', '电池'],
    ['メディア', 'Media', '미디어', '媒体'], ['データ通信', 'Mobile Data', '모바일 데이터', '移动数据'],
    ['アカウント変更', 'Change Account', '계정 변경', '更改账户'],
    ['不明', 'Unknown', '알 수 없음', '未知'], ['充電中', 'Charging', '충전 중', '充电中'],
    ['秒', 'sec', '초', '秒'], ['時間', 'h', '시간', '小时'],
    ['ホーム壁紙', 'Home Wallpaper', '홈 배경화면', '主屏幕壁纸'], ['ロック壁紙', 'Lock Wallpaper', '잠금 배경화면', '锁屏壁纸'],
    ['写真から選ぶ', 'Choose from Photos', '사진에서 선택', '从照片中选择'],
    ['再生', 'Play', '재생', '播放'], ['停止', 'Stop', '정지', '停止'],
    ['この端末の時刻に戻す', 'Use device time', '기기 시간 사용', '使用设备时间'],
    ['日付', 'Date', '날짜', '日期'], ['時刻', 'Time', '시간', '时间'],
    ['オフにする', 'Turn Off', '끄기', '关闭'],
    ['制限するアプリ', 'Restricted Apps', '제한할 앱', '受限应用'],
    ['機能制限のパスコードを設定', 'Set Restrictions Passcode', '제한 암호 설정', '设置限制密码'],
    ['先にパスコードを設定してください', 'Set a passcode first', '먼저 암호를 설정하세요', '请先设置密码'],
    ['リカバリーモードで再起動しますか？', 'Restart in recovery mode?', '복구 모드로 다시 시작하시겠습니까?', '要以恢复模式重新启动吗？'],
    ['システムを終了しますか？', 'Shut down the system?', '시스템을 종료하시겠습니까?', '要关闭系统吗？'],
    ['予測変換の学習データを初期化しますか？', 'Reset predictive text data?', '예측 변환 학습 데이터를 초기화하시겠습니까?', '要重置预测输入数据吗？'],
    ['HTML版ではブラウザの入力機能を使うため、学習データはありません。', 'The HTML version uses the browser keyboard, so there is no learning data.', 'HTML 버전은 브라우저 입력을 사용하므로 학습 데이터가 없습니다.', 'HTML 版使用浏览器输入，因此没有学习数据。'],
    ['ユーザーデータ', 'User Data', '사용자 데이터', '用户数据'],
    ['データを読み込む', 'Import Data', '데이터 가져오기', '导入数据'],
    ['このデータは互換性がないか、データを取得できませんでした', 'This data is incompatible or data could not be retrieved', '이 데이터는 호환되지 않거나 데이터를 가져올 수 없습니다', '此数据不兼容或无法获取数据'],
    ['確認しています', 'Checking', '확인 중', '正在检查'],
    ['リカバリーモード', 'Recovery Mode', '복구 모드', '恢复模式'],
    ['再起動する', 'Restart', '다시 시작', '重新启动'], ['データを削除する', 'Erase Data', '데이터 삭제', '删除数据'],
    ['録音や撮影はブラウザの許可が必要です。', 'Recording and camera need browser permission.', '녹음과 촬영에는 브라우저 권한이 필요합니다.', '录音和拍摄需要浏览器权限。'],
    ['なし（自動ロックしない）', 'Never', '안 함', '永不'],
    ['一般', 'General', '일반', '通用'],
    ['HTML版には受信機能がありません（クラウド連携のため）。', 'The HTML version cannot receive alerts (cloud feature).', 'HTML 버전에는 수신 기능이 없습니다(클라우드 기능).', 'HTML 版没有接收功能（云功能）。'],
    ['長押し', 'long press', '길게 누르기', '长按'],
  ]);

  /* ---------- row builders ---------- */
  const T = (s) => { const n = el('span.lbl', { text: PX.t(s) }); n.dataset.t = s; return n; };
  function sw(label, key, opt = {}) {
    const s = el('i.sw' + (PX.S[key] ? '.on' : ''));
    const r = el('button.row', { role: 'switch', 'aria-checked': String(!!PX.S[key]), onclick: async () => {
      if (opt.before && !(await opt.before(!PX.S[key]))) return;
      if (opt.toggle) await PX.toggle(key); else { PX.set(key, !PX.S[key]); PX.click(); }
      if (opt.after) opt.after(PX.S[key]);
    } }, opt.icon ? el('img.ico', { src: opt.icon, alt: '' }) : null, opt.sub ? el('span.lbl', {}, PX.t(label), el('small', { text: PX.t(opt.sub) })) : T(label), s);
    const off = PX.on('set:' + key, (v) => { s.classList.toggle('on', !!v); r.setAttribute('aria-checked', String(!!v)); });
    r._off = off;
    if (opt.sub) r.classList.add('tall');
    return r;
  }
  function chev(label, onclick, value, opt = {}) {
    return el('button.row' + (opt.cls ? '.' + opt.cls : ''), { onclick: () => { PX.click(); onclick(); } }, opt.icon ? el('img.ico', { src: opt.icon, alt: '' }) : null, T(label), value != null ? el('span.val', { text: value }) : null, el('span.chev', { text: '〉' }));
  }
  function info(label, value) { return el('div.row', {}, T(label), el('span.val', { text: value == null ? '—' : String(value), style: { maxWidth: '190px' } })); }
  function slide(label, key, min, max, onInput) { return el('div.row', {}, el('span.lbl', { text: PX.t(label), style: { flex: 'none', minWidth: '80px' } }), el('div.slider', {}, PX.rangeEl(key, min, max, onInput))); }
  const rows = (...r) => el('div.rows', {}, r);
  const head = (s) => el('div.row.head', { text: PX.t(s) });
  const note = (s) => el('div.note', { text: s });

  const hms = (sec) => { sec = Math.floor(sec || 0); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h}${PX.t('時間')} ${m}${PX.t('分')}` : `${m}${PX.t('分')} ${sec % 60}${PX.t('秒')}`; };
  const serial = () => { if (!PX.S.serial) PX.set('serial', 'PX' + Math.random().toString(36).slice(2, 10).toUpperCase()); return PX.S.serial; };
  const fmtWhen = (t) => (t ? new Date(t).toLocaleString() : '—');

  /* ---------- pages ---------- */
  const PAGES = {};
  const title = { '設定＞ネットワーク': 'ネットワーク', '設定＞バッテリー': '使用状況', '設定＞デバイス': 'デバイス', '設定＞通知': '通知', '設定＞サウンド': 'サウンド', '設定＞ディスプレイ': 'ディスプレイ', '設定＞カスタマイズ': 'カスタマイズ', '設定＞ロック': 'ロック', '設定＞ユーザー補助': 'ユーザー補助', '設定＞その他のシステム': 'その他のシステム' };
  let W = null;
  const go = (page) => W.push(title[page] || page, PAGES[page]);
  PX.settingsGo = (w, page) => { W = w; while (w.pop()); go(page); };

  PAGES['設定'] = (v) => {
    const icon = (n) => A.settingsIcons[n];
    const S = PX.S;
    const user = el('button.big-row', { style: { display: 'flex', alignItems: 'center', gap: '14px', textAlign: 'left', marginBottom: '10px' }, onclick: editUser },
      el('img.avatar', { src: S.userIcon || A.qc['ユーザーアイコン']['コスチューム1'], alt: '', style: { width: '58px', height: '58px' } }),
      el('div', {}, el('div', { text: S.userName || PX.t('ユーザー名'), style: { fontSize: '19px' } }), el('div', { text: DEVICE.model + ' · MythraOS ' + DEVICE.version, style: { fontSize: '12px', color: 'var(--sub)' } })));
    v.append(rows(user,
      chev('ネットワーク', () => go('設定＞ネットワーク'), null, { icon: icon('ネットワーク') }),
      sw('機内モード', 'airplane', { icon: icon('機内モード'), toggle: true }),
      chev('使用状況', () => go('設定＞バッテリー'), null, { icon: icon('使用状況') }),
      chev('デバイス', () => go('設定＞デバイス'), null, { icon: icon('デバイス') }),
      chev('通知', () => go('設定＞通知'), null, { icon: icon('通知') }),
      chev('サウンド', () => go('設定＞サウンド'), null, { icon: icon('サウンド') }),
      chev('ディスプレイ', () => go('設定＞ディスプレイ'), null, { icon: icon('ディスプレイ') }),
      chev('カスタマイズ', () => go('設定＞カスタマイズ'), null, { icon: icon('カスタマイズ') }),
      chev('ロック', () => go('設定＞ロック'), null, { icon: icon('ロック') }),
      chev('ユーザー補助', () => go('設定＞ユーザー補助'), null, { icon: icon('ユーザー補助') }),
      chev('その他のシステム', () => go('設定＞その他のシステム'), null, { icon: icon('その他のシステム') })));
  };
  async function editUser() {
    const box = el('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', marginTop: '8px' } });
    const img = el('img.avatar', { src: PX.S.userIcon || A.qc['ユーザーアイコン']['コスチューム1'], alt: '' });
    let icon = PX.S.userIcon;
    const name = el('input.field', { value: PX.S.userName || '', placeholder: PX.t('ユーザー名'), maxLength: 20, style: { width: '270px' } });
    box.append(img, el('button.btn.gray', { text: PX.t('アイコンを追加'), onclick: async () => { const u = await PX.pickIconImage(); if (u) { icon = u; img.src = u; } } }), name);
    const ok = await PX.dialog({ title: PX.t('ユーザー名'), content: box, buttons: [{ label: PX.t('キャンセル'), value: false }, { label: PX.t('保存'), value: true, kind: 'primary' }] });
    if (!ok) return;
    PX.set('userName', name.value.trim()); PX.set('userIcon', icon);
    W.top().refresh();
  }

  PAGES['設定＞ネットワーク'] = (v) => {
    v.append(rows(
      sw('Wi-Fi', 'wifi', { toggle: true }), sw('Bluetooth', 'bluetooth', { toggle: true }), sw('NFC', 'nfc', { toggle: true }), sw('データ通信', 'data', { toggle: true }),
      info('Wi-Fiバージョン', 'Wi-Fi ' + DEVICE.wifi), info('Bluetoothバージョン', DEVICE.bt), info('キャリアバージョン', PX.t('不明')),
      chev('データ通信に接続', () => PX.askDataCode(), PX.S.dataCode ? PX.t('接続済み') : PX.t('未接続'))),
      note((navigator.onLine ? '● ' + PX.t('接続済み') : '○ ' + PX.t('インターネットに接続できません')) + (navigator.connection && navigator.connection.effectiveType ? '  (' + navigator.connection.effectiveType + ')' : '')));
  };

  PAGES['設定＞バッテリー'] = (v, entry) => {
    const S = PX.S;
    const p = PX.batPct();
    const big = el('div.big-row', {},
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } }, el('img', { src: A.status['バッテリー'][!PX.bat.known ? '不明' : PX.bat.charging ? '充電中' : String(Math.max(0, Math.floor((p || 0) / 5) * 5)).replace(/^(20|15)$/, '$1-Phone')], alt: '', style: { height: '30px' } }),
        el('div', { style: { fontSize: '30px', fontWeight: 300 }, text: p == null ? PX.t('不明') : p + '%' }), el('div', { style: { color: 'var(--sub)', fontSize: '13px' }, text: PX.bat.charging ? PX.t('充電中') : '' })),
      el('div', { style: { marginTop: '10px', height: '8px', borderRadius: '4px', background: 'rgba(255,255,255,.15)', overflow: 'hidden' } }, el('div', { style: { width: (p || 0) + '%', height: '100%', background: (p || 0) <= 20 ? '#ff5a4f' : '#4cd964' } })));
    const usage = info('使用時間', hms(PX.sessionSec));
    const tick = PX.on('tick', () => { if (usage.isConnected) usage.querySelector('.val').textContent = hms(PX.sessionSec); });
    entry.onPop = tick;
    v.append(rows(big, sw('バッテリー残量表示', 'batteryPercent'), sw('バッテリーセーバー', 'batterySaver'),
      usage, info('起動時間', fmtWhen(S.stats.lastBoot)),
      head('データ通信'), info('現在までの時間', hms(S.stats.callSec)), info('累積時間', hms(S.stats.totalSec)),
      info('送信', S.stats.sent || 0), info('受信', S.stats.recv || 0)),
      note(PX.bat.known ? '' : PX.t('お使いのブラウザでは利用できません') + ' (Battery Status API)'));
  };

  PAGES['設定＞デバイス'] = async (v) => {
    let storage = '—';
    v.append(el('div.big-row', { style: { textAlign: 'center', marginBottom: '10px', marginLeft: 'auto', marginRight: 'auto' } }, el('img', { src: A.boot.logo, alt: 'MythraOS', style: { height: '50px' } }), el('div', { text: '™︎ and © 2025-2026 Pexte. All rights reserved.', style: { fontSize: '11px', color: 'var(--sub)', marginTop: '6px' } })));
    const st = info('ストレージ容量', storage);
    v.append(rows(info('バージョン', 'MythraOS ' + DEVICE.version), info('機種名', DEVICE.model), info('機種番号', 'PX-2011'), info('シリアル番号', serial()),
      info('CPU', DEVICE.cpu), info('メモリ', DEVICE.memory + ' GB'), st, info('UI・UXバージョン', DEVICE.uiux), info('電話番号(IP)', '—'),
      chev('法的情報', () => W.push('法的情報', (vv) => vv.append(note(PX.data.terms[PX.S.lang] || PX.data.terms.ja))))));
    if (navigator.storage && navigator.storage.estimate) {
      try { const e = await navigator.storage.estimate(); st.querySelector('.val').textContent = PX.fmtBytes(e.usage || 0) + ' / ' + DEVICE.storage + ' GB'; } catch (e) {}
    } else st.querySelector('.val').textContent = DEVICE.storage + ' GB';
  };

  PAGES['設定＞通知'] = (v) => {
    v.append(rows(sw('通知', 'notifications'), sw('Appクイックコントロール', 'appQC'), sw('通知の全画面', 'fullNotif'), sw('緊急地震速報', 'quake')),
      note('※ ' + PX.t('緊急地震速報') + ': ' + PX.t('HTML版には受信機能がありません（クラウド連携のため）。')));
  };

  const ringName = (n) => { const r = A.sounds.ring.concat(A.sounds.notify).find((x) => x.n === n); return r ? r.name : '—'; };
  PX.ringName = ringName;
  PAGES['設定＞サウンド'] = (v) => {
    v.append(rows(sw('消音', 'mute'), sw('おやすみモード', 'dnd'),
      slide('メディア', 'mediaVol', 0, 100, () => PX.emit('volume')), slide('着信音', 'ringVol', 0, 100),
      sw('音量切り替え', 'volSwitch'),
      chev('着信音', () => soundList('着信音', 'ringtone', A.sounds.ring), ringName(PX.S.ringtone)),
      chev('通知音', () => soundList('通知音', 'notifySound', A.sounds.notify), ringName(PX.S.notifySound)),
      sw('効果音', 'sfx')));
  };
  function soundList(t, key, list) {
    let pv = null;
    const e = W.push(t, (v) => {
      const r = rows();
      list.forEach((s) => {
        const mark = el('span.val', { text: PX.S[key] === s.n ? '✓' : '' });
        r.append(el('button.row', { onclick: () => { if (pv) pv.stop(); pv = PX.play(s.src, { kind: 'ring', force: true, volume: Math.max(0.2, PX.S.ringVol / 100) }); PX.set(key, s.n); r.querySelectorAll('.val').forEach((x) => (x.textContent = '')); mark.textContent = '✓'; } }, el('span.lbl', { text: s.name }), mark));
      });
      v.append(r);
    });
    e.onPop = () => { if (pv) pv.stop(); const prev = W.stack[W.stack.length - 1]; if (prev) setTimeout(() => prev.refresh(), 0); };
  }

  PAGES['設定＞ディスプレイ'] = (v, entry) => {
    const fps = info('FPS', '—');
    let frames = 0, t0 = performance.now(), alive = true;
    const loop = (t) => { if (!alive) return; frames++; if (t - t0 >= 1000) { if (fps.isConnected) fps.querySelector('.val').textContent = Math.round((frames * 1000) / (t - t0)); frames = 0; t0 = t; } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    entry.onPop = () => (alive = false);
    const sleepLabel = () => (PX.S.sleepMin ? PX.S.sleepMin + ' ' + PX.t('分') : PX.t('なし（自動ロックしない）'));
    v.append(rows(slide('明るさ', 'brightness', 10, 100), sw('鮮やか', 'vivid'),
      chev('スリープ時間', async () => {
        const c = await PX.choose(PX.t('スリープ時間'), [1, 2, 3, 5, 10, 0].map((m) => ({ label: m ? m + ' ' + PX.t('分') : PX.t('なし（自動ロックしない）'), value: m })), PX.S.sleepMin);
        if (c != null) { PX.set('sleepMin', c); entry.refresh(); }
      }, sleepLabel()),
      fps, sw('画面の回転', 'rotation')));
  };

  PAGES['設定＞カスタマイズ'] = (v, entry) => {
    v.append(rows(
      chev('ホーム壁紙', () => wallPicker('ホーム壁紙', 'wallpaperHome')),
      chev('ロック壁紙', () => wallPicker('ロック壁紙', 'wallpaperLock')),
      sw('スタートメニュー', 'startMenu'),
      el('div.row.tall', { style: { flexDirection: 'column', alignItems: 'stretch', gap: '10px' } }, T('カラー選択'), (() => {
        const g = el('div.swatches', { style: { gridTemplateColumns: 'repeat(8, 32px)', gap: '6px' } });
        PX.SWATCH_HUES.forEach((h) => g.append(el('button' + ((PX.S.hue || 0) === h ? '.on' : ''), { style: { width: '32px', height: '32px', background: PX.hueColor(h) }, 'aria-label': 'color ' + h, onclick: () => { PX.set('hue', h); entry.refresh(); } })));
        return g;
      })()),
      sw('誕生日祝い', 'birthdayOn'),
      chev('誕生日を設定', async () => {
        const inp = el('input.field', { type: 'date', value: PX.S.birthday || '', style: { width: '270px', colorScheme: 'dark' } });
        const ok = await PX.dialog({ title: PX.t('誕生日を設定'), content: inp, buttons: [{ label: PX.t('キャンセル'), value: false }, { label: PX.t('保存'), value: true, kind: 'primary' }] });
        if (ok && inp.value) { PX.set('birthday', inp.value); PX.set('birthdayShown', ''); entry.refresh(); PX.checkBirthday(); }
      }, PX.S.birthday || '')));
  };
  function wallPicker(t, key) {
    W.push(t, async (v, entry) => {
      const g = el('div.walls');
      for (let i = 1; i <= A.wallpapers.length; i++) {
        g.append(el('button' + (PX.S[key] === i ? '.on' : ''), { style: { backgroundImage: `url("${A.wallpapers[i - 1]}")` }, onclick: () => { PX.set(key, i); entry.refresh(); } }, el('span', { text: '①②③④⑤⑥⑦⑧'[i - 1] })));
      }
      const cur = PX.S[key];
      if (typeof cur === 'string' && cur.startsWith('m:')) g.append(el('button.on', { style: { backgroundImage: `url("${await PX.wallUrl(cur)}")` } }, el('span', { text: PX.t('写真') })));
      v.append(g, rows(chev('写真から選ぶ', async () => {
        const [f] = await PX.pickFiles('image/*'); if (!f) return;
        const rec = await PX.media.add('wall', f, f.name);
        const old = PX.S[key]; PX.set(key, 'm:' + rec.id);
        if (typeof old === 'string' && old.startsWith('m:') && old !== PX.S.wallpaperHome && old !== PX.S.wallpaperLock) PX.media.remove(old.slice(2), 'wall');
        entry.refresh();
      })));
    });
  }

  PAGES['設定＞ロック'] = (v, entry) => {
    const S = PX.S;
    v.append(rows(
      chev('パスコード設定', async () => {
        if (!S.passHash) { await PX.setPasscodeFlow(); entry.refresh(); return; }
        const c = await PX.choose(PX.t('パスコード設定'), [{ label: PX.t('パスコードを変更'), value: 'change' }, { label: PX.t('パスコードをオフ'), value: 'off' }]);
        if (c === 'change') { await PX.setPasscodeFlow(); entry.refresh(); }
        if (c === 'off' && (await PX.verifyPasscode())) { PX.set('passHash', ''); PX.set('passLen', 0); PX.toast(PX.t('パスコードをオフにしました')); entry.refresh(); }
      }, S.passHash ? PX.t('オン') : PX.t('オフ')),
      sw('通知表示', 'notifOnLock'), sw('クイックコントロール', 'qcOnLock'),
      sw('データを消去', 'eraseAfter10', { sub: 'パスコードを10回失敗すると初期化されます', before: async (nv) => { if (nv && !PX.S.passHash) { PX.toast(PX.t('先にパスコードを設定してください')); return false; } return PX.verifyPasscode(); } }),
      sw('機能制限', 'restrictions', { before: async (nv) => {
        if (nv && !PX.S.restrictHash) { const ok = await setRestrictPass(); return ok; }
        if (!nv) return PX.askRestrict();
        return true;
      } }),
      chev('アプリを設定', async () => {
        if (PX.S.restrictHash && !(await PX.askRestrict())) return;
        W.push('制限するアプリ', (vv) => {
          const r = rows();
          PX.allApps().filter((id) => id !== 'settings').forEach((id) => {
            const on = (PX.S.restrictedApps || []).includes(id);
            const s = el('i.sw' + (on ? '.on' : ''));
            r.append(el('button.row', { onclick: () => {
              const list = (PX.S.restrictedApps || []).slice(); const i = list.indexOf(id);
              if (i >= 0) list.splice(i, 1); else list.push(id);
              PX.set('restrictedApps', list); s.classList.toggle('on', i < 0); PX.click();
            } }, el('img.ico', { src: A.apps[id].icon, alt: '' }), el('span.lbl', { text: PX.appName(id) }), s));
          });
          vv.append(r);
        });
      }),
      chev('パスコードを設定', async () => { if (PX.S.restrictHash && !(await PX.askRestrict())) return; await setRestrictPass(); }, PX.t('機能制限'))));
  };
  async function setRestrictPass() {
    const a = await PX.prompt(PX.t('機能制限のパスコードを設定'), PX.t('新しいパスコード'), { type: 'password', inputMode: 'numeric' });
    if (a == null) return false;
    if (a.length < 4) { PX.toast(PX.t('4 桁以上入力してください')); return false; }
    const b = await PX.prompt(PX.t('機能制限のパスコードを設定'), PX.t('もう一度入力'), { type: 'password', inputMode: 'numeric' });
    if (b !== a) { PX.toast(PX.t('パスコードが一致しません')); return false; }
    PX.set('restrictHash', await PX.hash('r:' + a));
    PX.toast(PX.t('パスコードを設定しました'));
    return true;
  }

  PAGES['設定＞ユーザー補助'] = (v) => {
    v.append(rows(sw('色反転', 'invert'), sw('モノクロ', 'mono'), sw('画面の読み上げ', 'reader', { after: (on) => on && PX.speak(PX.t('画面の読み上げ'), true) }), sw('光と振動で通知', 'flashAlert')));
  };

  PAGES['設定＞その他のシステム'] = (v, entry) => {
    const langName = { ja: '日本語', en: 'English', ko: '한국어', zh: '中文' };
    v.append(rows(
      chev('アカウント変更', () => PX.alert(PX.t('アカウント登録はHTML版では使えません（クラウド機能のため）。データはこのブラウザに保存されます。'), PX.t('アカウント'))),
      chev('ソフトウェアアップデート', async () => {
        const d = PX.dialog({ title: PX.t('ソフトウェアアップデート'), text: PX.t('確認しています') + '…', buttons: [] , timeout: 1200 });
        await d;
        PX.alert('MythraOS ' + DEVICE.version + '\n' + PX.t('最新のソフトウェアです'), PX.t('ソフトウェアアップデート'));
      }),
      chev('言語選択', async () => {
        const c = await PX.choose(PX.t('言語選択'), Object.keys(langName).map((k) => ({ label: langName[k], value: k })), PX.S.lang);
        if (c) { PX.set('lang', c); W.stack.forEach((s) => s.refresh()); }
      }, langName[PX.S.lang]),
      chev('日付と時刻を設定', () => dateTimePage()),
      sw('24時間表記', 'h24'),
      chev('利用契約', () => W.push('利用契約', (vv) => vv.append(note(PX.data.terms[PX.S.lang] || PX.data.terms.ja)))),
      chev('ヘルプ', () => W.push('ヘルプ', (vv) => vv.append(note(helpText())))),
      chev('データを削除', async () => {
        if (!(await PX.verifyPasscode())) return;
        if (!(await PX.confirm(PX.t('すべてのデータを削除して初期状態に戻します。よろしいですか？'), PX.t('データを削除'), PX.t('削除'), true))) return;
        await PX.resetAll(); PX.toast(PX.t('初期化しました')); setTimeout(() => location.reload(), 800);
      }, null, { cls: 'red' }),
      chev('予測変換の学習データを初期化', async () => { if (await PX.confirm(PX.t('予測変換の学習データを初期化しますか？'))) PX.alert(PX.t('HTML版ではブラウザの入力機能を使うため、学習データはありません。')); }),
      chev('リカバリーモード', () => recovery(), null, { cls: 'blue' }),
      chev('システム終了', async () => { if (await PX.confirm(PX.t('システムを終了しますか？'), PX.t('システム終了'), PX.t('電源を切る'), true)) PX.powerOff(false); }, null, { cls: 'blue' }),
      chev('ユーザーデータの書き出し', exportData),
      chev('データを読み込む', importData)));
  };
  function dateTimePage() {
    W.push('日付と時刻を設定', (v, entry) => {
      const d = PX.now();
      const date = el('input.field', { type: 'date', value: `${d.getFullYear()}-${PX.pad(d.getMonth() + 1)}-${PX.pad(d.getDate())}`, style: { colorScheme: 'dark' } });
      const time = el('input.field', { type: 'time', value: `${PX.pad(d.getHours())}:${PX.pad(d.getMinutes())}`, style: { colorScheme: 'dark' } });
      const apply = () => { const t = new Date(date.value + 'T' + time.value); if (!isNaN(t)) { PX.set('timeOffset', t - Date.now()); PX.renderStatus(); } };
      date.addEventListener('change', apply); time.addEventListener('change', apply);
      v.append(rows(head('日付'), date, head('時刻'), time, el('div', { style: { height: '10px' } }),
        el('button.btn.gray', { text: PX.t('この端末の時刻に戻す'), onclick: () => { PX.set('timeOffset', 0); PX.renderStatus(); entry.refresh(); } })));
    });
  }
  function helpText() {
    return [
      PX.t('画面上部よりプルダウン操作を行うことで、クイックコントロールのメニューへアクセスができます。'),
      PX.t('画面下部のバーを起点とした上方へのフリック操作でホームへ戻り、深いスワイプ操作によってマルチタスクの展開が可能です。'),
      PX.t('ホーム画面上の背景部分を長押しし、「ホーム編集」を選択することでアイコンの配置変更が可能となります。なお、背景を再度タップすることで編集内容が確定（固定）されます。'),
      '— HTML —',
      'Esc: ' + PX.t('戻る') + ' / Home: ' + PX.t('ホーム画面'),
      '⏻ ' + PX.t('電源を切る') + ': ' + PX.t('長押し'),
      PX.t('録音や撮影はブラウザの許可が必要です。'),
    ].join('\n\n');
  }
  async function recovery() {
    const c = await PX.dialog({ title: PX.t('リカバリーモード'), text: 'MythraOS Recovery ' + DEVICE.kernel, buttons: [{ label: PX.t('再起動する'), value: 'reboot' }, { label: PX.t('データを削除する'), value: 'erase', kind: 'danger' }, { label: PX.t('キャンセル'), value: null }] });
    if (c === 'reboot') PX.powerOff(true);
    if (c === 'erase' && (await PX.verifyPasscode()) && (await PX.confirm(PX.t('すべてのデータを削除して初期状態に戻します。よろしいですか？'), PX.t('データを削除'), PX.t('削除'), true))) { await PX.resetAll(); location.reload(); }
  }
  /* export: settings + collections (passcode hashes are left out) */
  function exportData() {
    const out = { app: 'PextePhone HTML', version: DEVICE.version, time: new Date().toISOString(), settings: {}, collections: {} };
    const KEY = 'pextephone-html-v1';
    Object.entries(PX.S).forEach(([k, val]) => { if (!/passHash|passLen|restrictHash|failCount/.test(k)) out.settings[k] = val; });
    Object.keys(localStorage).filter((k) => k.startsWith(KEY + ':')).forEach((k) => { try { out.collections[k.slice(KEY.length + 1)] = JSON.parse(localStorage.getItem(k)); } catch (e) {} });
    PX.download(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }), 'pextephone-userdata.json');
    PX.toast(PX.t('書き出しました'));
  }
  async function importData() {
    if (PX.S.restrictions && !(await PX.askRestrict())) return;
    const [f] = await PX.pickFiles('application/json,.json'); if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'PextePhone HTML' || !j.settings) throw new Error('format');
      const KEY = 'pextephone-html-v1';
      Object.entries(j.settings).forEach(([k, val]) => { if (!/passHash|passLen|restrictHash|failCount/.test(k)) PX.S[k] = val; });
      Object.entries(j.collections || {}).forEach(([k, val]) => localStorage.setItem(KEY + ':' + k, JSON.stringify(val)));
      PX.save(); setTimeout(() => location.reload(), 300);
    } catch (e) { PX.alert(PX.t('このデータは互換性がないか、データを取得できませんでした')); }
  }

  PX.registerApp('settings', {
    build(w, arg) { W = w; w.root(PAGES['設定']); if (typeof arg === 'string' && PAGES[arg]) go(arg); },
    onArg(w, arg) { W = w; if (typeof arg === 'string' && PAGES[arg]) PX.settingsGo(w, arg); },
    onShow(w) { W = w; },
  });
})();
