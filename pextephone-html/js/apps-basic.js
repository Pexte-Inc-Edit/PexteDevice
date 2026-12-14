/* PextePhone HTML - phone, messages, contacts, calculator, clock, calendar, memo, store */
(function () {
  const { $, $$, el } = PX;
  const A = PX.data.assets;
  PX.addWords([
    ['キーパッド', 'Keypad', '키패드', '拨号键盘'], ['履歴', 'Recents', '최근 기록', '最近通话'], ['発信中…', 'Calling…', '발신 중…', '正在呼叫…'],
    ['通話中', 'In Call', '통화 중', '通话中'], ['通話終了', 'Call Ended', '통화 종료', '通话结束'], ['応答がありません', 'No Answer', '응답 없음', '无人接听'],
    ['ミュート', 'Mute', '음소거', '静音'], ['スピーカー', 'Speaker', '스피커', '扬声器'], ['終了', 'End', '종료', '结束'],
    ['履歴はありません', 'No recent calls', '최근 기록 없음', '没有最近通话'], ['連絡先はありません', 'No contacts', '연락처 없음', '没有联系人'],
    ['新規連絡先', 'New Contact', '새 연락처', '新建联系人'], ['電話番号', 'Phone', '전화번호', '电话号码'], ['メール', 'Email', '이메일', '邮箱'],
    ['電話', 'Call', '전화', '电话'], ['メッセージを送信', 'Send Message', '메시지 보내기', '发送消息'],
    ['メッセージはありません', 'No messages', '메시지 없음', '没有消息'], ['新規メッセージ', 'New Message', '새 메시지', '新消息'],
    ['宛先', 'To', '받는 사람', '收件人'], ['メッセージ', 'Message', '메시지', '信息'], ['送信', 'Send', '보내기', '发送'],
    ['この端末内にだけ保存されます（HTML版は送受信できません）', 'Saved only on this device (the HTML version cannot send or receive)', '이 기기에만 저장됩니다 (HTML 버전은 송수신할 수 없습니다)', '仅保存在此设备上（HTML 版无法收发）'],
    ['発信はシミュレーションです（実際の電話はかかりません）', 'Calls are simulated (no real call is made)', '발신은 시뮬레이션입니다 (실제 전화는 걸리지 않습니다)', '呼叫为模拟（不会真正拨打电话）'],
    ['世界時計', 'World Clock', '세계 시계', '世界时钟'], ['アラーム', 'Alarm', '알람', '闹钟'], ['ストップウォッチ', 'Stopwatch', '스톱워치', '秒表'], ['タイマー', 'Timer', '타이머', '计时器'],
    ['開始', 'Start', '시작', '开始'], ['一時停止', 'Pause', '일시 정지', '暂停'], ['リセット', 'Reset', '재설정', '重置'], ['ラップ', 'Lap', '랩', '计次'], ['再開', 'Resume', '재개', '继续'],
    ['アラームはありません', 'No alarms', '알람 없음', '没有闹钟'], ['都市を追加', 'Add City', '도시 추가', '添加城市'],
    ['タイマー終了', 'Timer Done', '타이머 종료', '计时结束'], ['停止', 'Stop', '정지', '停止'], ['スヌーズ', 'Snooze', '다시 알림', '稍后提醒'],
    ['予定を追加', 'Add Event', '일정 추가', '添加日程'], ['タイトル', 'Title', '제목', '标题'],
    ['メモはありません', 'No memos', '메모 없음', '没有备忘录'], ['新規メモ', 'New Memo', '새 메모', '新建备忘录'],
    ['インストール', 'Install', '설치', '安装'], ['アンインストール', 'Uninstall', '제거', '卸载'], ['インストール済み', 'Installed', '설치됨', '已安装'], ['システムアプリ', 'System App', '시스템 앱', '系统应用'],
    ['ラベル', 'Label', '레이블', '标签'], ['毎日', 'Every day', '매일', '每天'],
    ['緊急通話のみ発信できます', 'Only emergency calls can be made', '긴급 전화만 걸 수 있습니다', '只能拨打紧急电话'], ['エラー', 'Error', '오류', '错误'],
  ]);
  const rows = (...r) => el('div.rows', {}, r);
  const note = (s) => el('div.note', { text: s });
  const empty = (s) => el('div.empty', { text: PX.t(s) });
  function seg(items, cur, on) {
    const s = el('div.seg');
    items.forEach(([k, label]) => s.append(el('button' + (k === cur ? '.on' : ''), { text: PX.t(label), onclick: () => { $$('button', s).forEach((b) => b.classList.remove('on')); s.children[items.findIndex((x) => x[0] === k)].classList.add('on'); on(k); } })));
    return s;
  }
  PX.seg = seg;
  const fmtDT = (t) => { const d = new Date(t); const n = PX.now(); return d.toDateString() === n.toDateString() ? PX.fmtTime(d) : d.toLocaleDateString(); };

  /* ================= contacts ================= */
  const contacts = PX.coll('contacts', []);
  PX.contacts = contacts;
  const nameFor = (num) => { const c = contacts.get().find((x) => x.phone && x.phone.replace(/\D/g, '') === String(num).replace(/\D/g, '')); return c ? c.name : null; };
  PX.nameFor = nameFor;
  function contactList(v, w, pick) {
    const list = contacts.get().slice().sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) { v.append(empty('連絡先はありません')); return; }
    const r = rows();
    list.forEach((c) => r.append(el('button.row', { onclick: () => (pick ? pick(c) : contactDetail(w, c.id)) }, el('span.avatar-s', { text: (c.name || '?')[0] }), el('span.lbl', { text: c.name }), el('span.chev', { text: '〉' }))));
    v.append(r);
  }
  function contactDetail(w, id) {
    w.push('連絡先', (v, entry) => {
      const c = contacts.get().find((x) => x.id === id); if (!c) return;
      v.append(el('div', { style: { textAlign: 'center', margin: '10px 0 16px' } }, el('div.avatar-l', { text: (c.name || '?')[0] }), el('div', { text: c.name, style: { fontSize: '24px', marginTop: '8px' } })),
        el('div', { style: { display: 'flex', gap: '10px', justifyContent: 'center', marginBottom: '14px' } },
          el('button.btn', { text: PX.t('電話'), onclick: () => c.phone && PX.openApp('phone', { call: c.phone }) }),
          el('button.btn', { text: PX.t('メッセージ'), onclick: () => c.phone && PX.openApp('messages', { to: c.phone }) })),
        rows(el('div.row', {}, el('span.lbl', { text: PX.t('電話番号') }), el('span.val', { text: c.phone || '—' })), el('div.row', {}, el('span.lbl', { text: PX.t('メール') }), el('span.val', { text: c.email || '—' })), c.memo ? el('div.row.tall', { text: c.memo }) : null));
      w.setActions([{ label: '編集', onClick: () => editContact(w, c, () => entry.refresh()) }]);
    });
  }
  async function editContact(w, c, done) {
    const f = (ph, val, type) => el('input.field', { placeholder: PX.t(ph), value: val || '', type: type || 'text', style: { width: '270px' } });
    const name = f('名前', c && c.name), phone = f('電話番号', c && c.phone, 'tel'), email = f('メール', c && c.email, 'email'), memo = el('textarea.field', { placeholder: PX.t('メモ'), rows: 3, style: { width: '270px' } });
    memo.value = (c && c.memo) || '';
    const box = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } }, name, phone, email, memo);
    const btns = [{ label: PX.t('キャンセル'), value: 0 }, { label: PX.t('保存'), value: 1, kind: 'primary' }];
    if (c) btns.splice(1, 0, { label: PX.t('削除'), value: 2, kind: 'danger' });
    const r = await PX.dialog({ title: PX.t(c ? '編集' : '新規連絡先'), content: box, buttons: btns });
    const list = contacts.get().slice();
    if (r === 2) { contacts.set(list.filter((x) => x.id !== c.id)); w.pop(); w.top().refresh(); return; }
    if (r !== 1 || !name.value.trim()) return;
    const rec = { id: c ? c.id : PX.uid(), name: name.value.trim(), phone: phone.value.trim(), email: email.value.trim(), memo: memo.value };
    if (c) list[list.findIndex((x) => x.id === c.id)] = rec; else list.push(rec);
    contacts.set(list);
    if (done) done();
  }
  PX.registerApp('contacts', {
    build(w) { w.root((v, e) => contactList(v, w), [{ label: '＋', raw: true, onClick: () => editContact(w, null, () => w.top().refresh()) }]); },
  });

  /* ================= phone ================= */
  const calls = PX.coll('calls', []);
  let call = null;
  const ringbackFor = (num) => { const n = String(num); const l = n.startsWith('+81') ? 'ja' : n.startsWith('+1') ? 'en' : n.startsWith('+82') ? 'ko' : n.startsWith('+86') ? 'zh' : PX.S.lang; return PX.sound('ringback_' + l); };
  PX.keepAwake = () => !!call || (PX.mediaActive && PX.mediaActive());
  function startCall(w, num) {
    if (!num) return;
    if (call) return;
    if (PX.S.airplane) { PX.toast(PX.t('機内モード')); return; }
    const name = nameFor(num);
    const status = el('div.c-status', { text: PX.t('発信中…') });
    const scr = el('div.call', {},
      el('div.c-name', { text: name || num }), name ? el('div.c-num', { text: num }) : null, status,
      el('div.c-grid', {},
        el('button.c-btn', { onclick: (e) => { call.muted = !call.muted; e.currentTarget.classList.toggle('on', call.muted); } }, el('b', { text: '🎙' }), el('span', { text: PX.t('ミュート') })),
        el('button.c-btn', { onclick: (e) => { call.speaker = !call.speaker; e.currentTarget.classList.toggle('on', call.speaker); if (call.snd) call.snd.audio.volume = call.speaker ? 1 : 0.5; } }, el('b', { text: '🔊' }), el('span', { text: PX.t('スピーカー') })),
        el('button.c-btn', { onclick: () => PX.toast(PX.t('発信はシミュレーションです（実際の電話はかかりません）'), 2600) }, el('b', { text: '⌨' }), el('span', { text: PX.t('キーパッド') }))),
      el('button.c-end', { 'aria-label': PX.t('終了'), onclick: () => endCall(PX.t('通話終了')) }, el('span', { text: '✆' })));
    w.el.append(scr);
    PX.play(PX.sound('dial'), { kind: 'media' });
    call = { num, name, scr, status, start: Date.now(), timer: 0, snd: null, muted: false, speaker: false };
    setTimeout(() => { if (!call) return; call.snd = PX.play(ringbackFor(num), { kind: 'media', loop: true, volume: 0.5 }); }, 600);
    call.timer = setTimeout(() => endCall(PX.t('応答がありません')), 30000);
    PX.emit('call', true);
  }
  function endCall(msg) {
    if (!call) return;
    const c = call; call = null;
    clearTimeout(c.timer); if (c.snd) c.snd.stop();
    PX.play(PX.sound('hangup'), { kind: 'media' });
    const sec = Math.round((Date.now() - c.start) / 1000);
    PX.S.stats.callSec += sec; PX.save();
    calls.set([{ id: PX.uid(), num: c.num, time: c.start, dur: sec, out: true, missed: msg === PX.t('応答がありません') }].concat(calls.get()).slice(0, 100));
    c.status.textContent = msg; c.scr.classList.add('ending');
    setTimeout(() => c.scr.remove(), 1200);
    PX.emit('call', false);
  }
  PX.inCall = () => !!call;
  /** opt.onCall replaces the call button's action, opt.noNames hides contact names (used on the lock screen) */
  function keypad(w, v, preset, opt = {}) {
    let num = preset || '';
    const disp = el('div.k-disp', { text: num });
    const nm = el('div.k-name');
    const upd = () => { disp.textContent = num; nm.textContent = opt.noNames ? '' : nameFor(num) || ''; };
    const dial = () => (opt.onCall ? opt.onCall(num) : startCall(w, num));
    const keys = el('div.k-keys');
    [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']].forEach(([k, s]) => {
      let lp = 0;
      const b = el('button', {}, el('b', { text: k }), el('small', { text: s }));
      b.addEventListener('pointerdown', () => { if (k === '0') lp = setTimeout(() => { num += '+'; lp = -1; upd(); }, 600); });
      b.addEventListener('pointerup', () => { if (lp === -1) { lp = 0; return; } clearTimeout(lp); num += k; PX.click(); upd(); });
      keys.append(b);
    });
    keys.append(el('span'), el('button.k-call', { 'aria-label': PX.t('電話'), onclick: dial }, el('span', { text: '✆' })), el('button.k-del', { text: '⌫', onclick: () => { num = num.slice(0, -1); upd(); } }));
    v.append(el('div.keypad', {}, disp, nm, keys), note(PX.t('発信はシミュレーションです（実際の電話はかかりません）')));
    upd();
    v.tabIndex = -1;
    v.addEventListener('keydown', (e) => { if (/^[0-9*#+]$/.test(e.key)) { num += e.key; upd(); } else if (e.key === 'Backspace') { num = num.slice(0, -1); upd(); } else if (e.key === 'Enter') dial(); });
    return { set: (n) => { num = n; upd(); } };
  }
  /* emergency dialer shown on top of the lock screen: only emergency numbers, no contacts or history */
  const EMERGENCY = ['110', '118', '119', '112', '911', '999', '000', '120', '122'];
  PX.emergencyPad = function (host, preset) {
    const w = { el: host };
    const v = el('div.em-pad');
    keypad(w, v, preset, { noNames: true, onCall: (num) => { if (EMERGENCY.includes(num)) startCall(w, num); else PX.toast(PX.t('緊急通話のみ発信できます')); } });
    host.append(v);
    setTimeout(() => v.focus(), 50);
  };
  PX.endCall = () => endCall(PX.t('通話終了'));
  function phoneRoot(w, preset) {
    let tab = 'pad';
    w.root((v) => {
      const host = el('div');
      const show = (k) => {
        tab = k; host.textContent = '';
        if (k === 'pad') keypad(w, host, preset);
        if (k === 'log') {
          const list = calls.get();
          if (!list.length) host.append(empty('履歴はありません'));
          const r = rows();
          list.forEach((c) => r.append(el('button.row', { onclick: () => startCall(w, c.num) }, el('span.lbl', { text: (c.missed ? '✕ ' : '↗ ') + (nameFor(c.num) || c.num), style: c.missed ? { color: 'var(--red)' } : null }), el('span.val', { text: fmtDT(c.time) + ' · ' + PX.fmtDur(c.dur) }))));
          host.append(r);
        }
        if (k === 'contacts') contactList(host, w, (c) => { if (c.phone) startCall(w, c.phone); });
      };
      v.append(seg([['pad', 'キーパッド'], ['log', '履歴'], ['contacts', '連絡先']], tab, show), host);
      show(tab);
      setTimeout(() => v.focus(), 50);
    });
  }
  PX.registerApp('phone', {
    noscroll: false,
    build(w, arg) { phoneRoot(w, arg && arg.dial); if (arg && arg.call) startCall(w, arg.call); },
    onArg(w, arg) { if (arg && arg.call) startCall(w, arg.call); else if (arg && arg.dial) phoneRoot(w, arg.dial); },
    onClose() { endCall(PX.t('通話終了')); },
  });
  PX.on('poweroff', () => endCall(''));

  /* ================= messages ================= */
  const threads = PX.coll('messages', []);
  function threadView(w, to) {
    const t = threads.get().find((x) => x.to === to) || { to, msgs: [] };
    w.push(nameFor(to) || to, (v) => {
      v.classList.add('chat');
      const list = el('div.bubbles');
      const draw = () => {
        list.textContent = '';
        const th = threads.get().find((x) => x.to === to) || t;
        th.msgs.forEach((m) => list.append(el('div.bubble' + (m.me ? '.me' : ''), {}, el('div', { text: m.text }), el('small', { text: fmtDT(m.time) }))));
        requestAnimationFrame(() => (v.scrollTop = v.scrollHeight));
      };
      const input = el('input.field', { placeholder: PX.t('メッセージ'), style: { flex: 1, width: 'auto' } });
      const send = () => {
        const text = input.value.trim(); if (!text) return;
        const all = threads.get().slice(); let th = all.find((x) => x.to === to);
        if (!th) { th = { to, msgs: [] }; all.unshift(th); }
        th.msgs.push({ me: true, text, time: Date.now() }); th.time = Date.now();
        all.sort((a, b) => (b.time || 0) - (a.time || 0));
        threads.set(all); PX.S.stats.sent++; PX.save();
        input.value = ''; PX.play(PX.sound('answer'), { kind: 'ring', volume: 0.3 }); draw();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) send(); });
      v.append(note(PX.t('この端末内にだけ保存されます（HTML版は送受信できません）')), list, el('div.composer', {}, input, el('button.btn', { text: PX.t('送信'), onclick: send })));
      draw(); setTimeout(() => input.focus(), 350);
    });
  }
  PX.registerApp('messages', {
    build(w, arg) {
      w.root((v) => {
        const list = threads.get();
        if (!list.length) v.append(empty('メッセージはありません'));
        const r = rows();
        list.forEach((t) => { const last = t.msgs[t.msgs.length - 1]; r.append(el('button.row.tall', { onclick: () => threadView(w, t.to) }, el('span.avatar-s', { text: (nameFor(t.to) || t.to)[0] }), el('span.lbl', {}, nameFor(t.to) || t.to, el('small', { text: last ? last.text : '' })), el('span.val', { text: last ? fmtDT(last.time) : '' }))); });
        v.append(r);
      }, [{ label: '＋', raw: true, onClick: async () => {
        const items = contacts.get().filter((c) => c.phone).map((c) => ({ label: c.name + '  ' + c.phone, value: c.phone }));
        let to = null;
        if (items.length) to = await PX.choose(PX.t('宛先'), items.concat([{ label: PX.t('電話番号') + '…', value: '__num' }]));
        if (to === '__num' || !items.length) to = await PX.prompt(PX.t('新規メッセージ'), PX.t('宛先'), { type: 'tel', placeholder: PX.t('電話番号') });
        if (to) threadView(w, to.trim());
      } }]);
      if (arg && arg.to) threadView(w, arg.to);
    },
    onArg(w, arg) { if (arg && arg.to) { while (w.pop()); threadView(w, arg.to); } },
    onShow(w) { if (w.stack.length === 1) w.top().refresh(); },
  });
  PX.on('coll:contacts', () => { const w = PX.win('messages'); if (w && w.stack.length === 1) w.top().refresh(); });

  /* ================= calculator ================= */
  PX.registerApp('calculator', {
    noscroll: true,
    build(w) {
      let cur = '0', acc = null, op = null, fresh = true;
      const expr = el('div.calc-expr'); const disp = el('div.calc-disp', { text: '0' });
      const fmt = (x) => { if (!isFinite(x)) return 'エラー'; const s = String(+x.toPrecision(12)); return s.length > 12 ? (+x).toExponential(6) : s; };
      const upd = () => { disp.textContent = cur === 'エラー' ? PX.t('エラー') : cur; disp.style.fontSize = cur.length > 9 ? Math.max(28, 64 - (cur.length - 9) * 5) + 'px' : ''; expr.textContent = acc != null && op ? fmt(acc) + ' ' + op : ''; };
      const calc = (a, b, o) => (o === '+' ? a + b : o === '−' ? a - b : o === '×' ? a * b : o === '÷' ? a / b : b);
      const press = (k) => {
        PX.click();
        if (cur === 'エラー' && k !== 'AC') { cur = '0'; acc = null; op = null; }
        if (/^[0-9]$/.test(k)) { cur = fresh || cur === '0' ? k : cur.length < 12 ? cur + k : cur; fresh = false; }
        else if (k === '.') { if (fresh) { cur = '0.'; fresh = false; } else if (!cur.includes('.')) cur += '.'; }
        else if (k === 'AC') { cur = '0'; acc = null; op = null; fresh = true; }
        else if (k === '±') cur = cur.startsWith('-') ? cur.slice(1) : cur === '0' ? cur : '-' + cur;
        else if (k === '%') { cur = fmt(parseFloat(cur) / 100); fresh = true; }
        else if (k === '⌫') { cur = cur.length > 1 && !fresh ? cur.slice(0, -1) : '0'; }
        else if (k === '=') { if (op != null && acc != null) { cur = fmt(calc(acc, parseFloat(cur), op)); acc = null; op = null; fresh = true; } }
        else { if (op != null && acc != null && !fresh) cur = fmt(calc(acc, parseFloat(cur), op)); acc = parseFloat(cur); op = k; fresh = true; }
        upd();
      };
      const keys = el('div.calc-keys');
      ['AC', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '⌫', '0', '.', '='].forEach((k) => keys.append(el('button' + ('÷×−+='.includes(k) ? '.op' : 'AC±%⌫'.includes(k) ? '.fn' : ''), { text: k, onclick: () => press(k) })));
      w.body.append(el('div.calc', {}, expr, disp, keys));
      w.body.tabIndex = -1;
      w.body.addEventListener('keydown', (e) => { const m = { '/': '÷', '*': '×', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'AC', '.': '.', '%': '%' }; if (/^[0-9]$/.test(e.key)) press(e.key); else if (m[e.key]) { e.preventDefault(); e.stopPropagation(); press(m[e.key]); } });
      setTimeout(() => w.body.focus(), 50);
    },
    onShow(w) { setTimeout(() => w.body.focus(), 50); },
  });

  /* ================= clock ================= */
  const alarms = PX.coll('alarms', []);
  const cities = PX.coll('cities', ['Asia/Tokyo', 'America/New_York', 'Europe/London']);
  const CITY_LIST = ['Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Sao_Paulo', 'Pacific/Honolulu', 'Australia/Sydney', 'Pacific/Auckland', 'UTC'];
  PX.alarmsOn = () => alarms.get().some((a) => a.on);
  PX.nextAlarm = () => { const on = alarms.get().filter((a) => a.on).map((a) => a.time).sort(); if (!on.length) return null; const n = PX.now(); const now = PX.pad(n.getHours()) + ':' + PX.pad(n.getMinutes()); const t = on.find((x) => x > now) || on[0]; const [h, m] = t.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0); return PX.fmtTime(d); };
  let ringing = null;
  function ringAlarm(title, kind) {
    if (ringing) ringing.stop();
    PX.wake();
    ringing = PX.play(PX.ringtoneSrc(PX.S.ringtone), { kind: 'ring', loop: true, force: true, volume: Math.max(0.3, PX.S.ringVol / 100) });
    PX.notify({ app: 'clock', kind, title: PX.t(kind === '時計(タイマー)' ? 'タイマー' : 'アラーム'), text: title, silent: true, urgent: true });
    if (PX.S.flashAlert) PX.vibrate([500, 300, 500, 300, 500]);
    PX.dialog({ title: '⏰ ' + title, buttons: kind === '時計(アラーム)' ? [{ label: PX.t('スヌーズ'), value: 'snooze' }, { label: PX.t('停止'), value: 'stop', kind: 'primary' }] : [{ label: PX.t('停止'), value: 'stop', kind: 'primary' }] }).then((v) => {
      if (ringing) { ringing.stop(); ringing = null; }
      if (v === 'snooze') setTimeout(() => ringAlarm(title, kind), 5 * 60000);
    });
  }
  PX.on('minute', (d) => {
    const now = PX.pad(d.getHours()) + ':' + PX.pad(d.getMinutes());
    alarms.get().forEach((a) => { if (a.on && a.time === now && a.last !== d.toDateString() + now) { a.last = d.toDateString() + now; alarms.set(alarms.get()); ringAlarm(a.label || PX.fmtTime(d), '時計(アラーム)'); } });
  });
  PX.on('coll:alarms', () => PX.renderStatus());
  const sw = { run: false, base: 0, start: 0, laps: [] };
  const tm = { end: 0, left: 0, run: false, total: 300 };
  PX.on('tick', () => {
    if (tm.run && Date.now() >= tm.end) { tm.run = false; tm.left = 0; ringAlarm(PX.t('タイマー終了'), '時計(タイマー)'); }
  });
  function clockTab(host, k) {
    host.textContent = '';
    let raf = 0;
    if (k === 'world') {
      const r = rows();
      const draw = () => {
        r.textContent = '';
        cities.get().forEach((tz, i) => {
          let time = '—', date = '';
          try { const n = PX.now(); time = n.toLocaleTimeString(PX.S.lang === 'en' ? 'en-US' : PX.S.lang, { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: !PX.S.h24 }); date = n.toLocaleDateString(PX.S.lang, { timeZone: tz, month: 'short', day: 'numeric', weekday: 'short' }); } catch (e) {}
          r.append(el('div.row.tall', {}, el('span.lbl', {}, tz.split('/').pop().replace(/_/g, ' '), el('small', { text: date })), el('span', { text: time, style: { fontSize: '26px', fontWeight: 300 } }), el('button', { text: '✕', style: { marginLeft: '10px', opacity: 0.6 }, onclick: () => { const l = cities.get().slice(); l.splice(i, 1); cities.set(l); draw(); } })));
        });
        r.append(el('button.row', { onclick: async () => { const c = await PX.choose(PX.t('都市を追加'), CITY_LIST.map((x) => ({ label: x.replace(/_/g, ' '), value: x }))); if (c) { cities.set(cities.get().concat(c)); draw(); } } }, el('span.lbl', { text: '＋ ' + PX.t('都市を追加') })));
      };
      draw(); host.append(r);
      const off = PX.on('minute', () => host.isConnected ? draw() : off());
    }
    if (k === 'alarm') {
      const r = rows();
      const draw = () => {
        r.textContent = '';
        const list = alarms.get();
        if (!list.length) r.append(empty('アラームはありません'));
        list.forEach((a, i) => {
          const s = el('i.sw' + (a.on ? '.on' : ''));
          const [h, m] = a.time.split(':').map(Number); const d = new Date(); d.setHours(h, m);
          r.append(el('div.row.tall', {},
            el('span.lbl', { onclick: () => edit(i) }, el('span', { text: PX.fmtTime(d), style: { fontSize: '30px', fontWeight: 300 } }), el('small', { text: (a.label || PX.t('アラーム')) + ' · ' + PX.t('毎日') })),
            el('button', { onclick: () => { const l = alarms.get().slice(); l[i] = Object.assign({}, a, { on: !a.on }); alarms.set(l); draw(); } }, s)));
        });
        r.append(el('button.row', { onclick: () => edit(-1) }, el('span.lbl', { text: '＋ ' + PX.t('追加') })));
      };
      const edit = async (i) => {
        const a = i >= 0 ? alarms.get()[i] : { time: '07:00', on: true, label: '' };
        const t = el('input.field', { type: 'time', value: a.time, style: { width: '270px', colorScheme: 'dark', fontSize: '24px', height: '54px' } });
        const l = el('input.field', { placeholder: PX.t('ラベル'), value: a.label || '', style: { width: '270px' } });
        const btns = [{ label: PX.t('キャンセル'), value: 0 }, { label: PX.t('保存'), value: 1, kind: 'primary' }];
        if (i >= 0) btns.splice(1, 0, { label: PX.t('削除'), value: 2, kind: 'danger' });
        const r2 = await PX.dialog({ title: PX.t('アラーム'), content: el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } }, t, l), buttons: btns });
        const list = alarms.get().slice();
        if (r2 === 2) list.splice(i, 1);
        else if (r2 === 1 && t.value) { const rec = { id: a.id || PX.uid(), time: t.value, label: l.value.trim(), on: true }; if (i >= 0) list[i] = rec; else list.push(rec); list.sort((x, y) => x.time.localeCompare(y.time)); }
        else return;
        alarms.set(list); draw();
      };
      draw(); host.append(r);
    }
    if (k === 'sw') {
      const disp = el('div.big-time', { text: '00:00.00' });
      const laps = rows();
      const elapsed = () => sw.base + (sw.run ? Date.now() - sw.start : 0);
      const f = (ms) => PX.pad(Math.floor(ms / 60000)) + ':' + PX.pad(Math.floor(ms / 1000) % 60) + '.' + PX.pad(Math.floor(ms / 10) % 100);
      const b1 = el('button.btn.gray'), b2 = el('button.btn');
      const sync = () => { b1.textContent = PX.t(sw.run ? 'ラップ' : 'リセット'); b2.textContent = PX.t(sw.run ? '停止' : elapsed() ? '再開' : '開始'); b2.className = 'btn' + (sw.run ? '.red' : '').replace('.', ' '); laps.textContent = ''; sw.laps.forEach((l, i) => laps.prepend(el('div.row', {}, el('span.lbl', { text: PX.t('ラップ') + ' ' + (i + 1) }), el('span.val', { text: f(l) })))); };
      b1.onclick = () => { if (sw.run) sw.laps.push(elapsed()); else { sw.base = 0; sw.laps = []; disp.textContent = f(0); } sync(); };
      b2.onclick = () => { if (sw.run) { sw.base = elapsed(); sw.run = false; } else { sw.start = Date.now(); sw.run = true; } sync(); };
      const loop = () => { if (!host.isConnected || !disp.isConnected) return; disp.textContent = f(elapsed()); raf = requestAnimationFrame(loop); };
      host.append(disp, el('div.btn-row', {}, b1, b2), laps); sync(); loop();
    }
    if (k === 'timer') {
      const disp = el('div.big-time');
      const pick = el('div.btn-row', {}, [1, 3, 5, 10, 30].map((m) => el('button.btn.gray', { text: m + PX.t('分'), onclick: () => { if (!tm.run) { tm.total = m * 60; tm.left = 0; draw(); } } })));
      const custom = el('input.field', { type: 'number', min: 1, max: 999, placeholder: PX.t('分'), style: { width: '120px', textAlign: 'center' } });
      custom.addEventListener('change', () => { const v = parseInt(custom.value, 10); if (v > 0 && !tm.run) { tm.total = v * 60; tm.left = 0; draw(); } });
      const b1 = el('button.btn.gray', { text: PX.t('リセット'), onclick: () => { tm.run = false; tm.left = 0; draw(); } });
      const b2 = el('button.btn');
      b2.onclick = () => { if (tm.run) { tm.left = Math.max(0, (tm.end - Date.now()) / 1000); tm.run = false; } else { tm.end = Date.now() + (tm.left || tm.total) * 1000; tm.run = true; } draw(); };
      const draw = () => {
        const s = Math.ceil(tm.run ? Math.max(0, (tm.end - Date.now()) / 1000) : tm.left || tm.total);
        disp.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + PX.pad(Math.floor(s / 60) % 60) + ':' + PX.pad(s % 60);
        b2.textContent = PX.t(tm.run ? '一時停止' : tm.left ? '再開' : '開始');
      };
      host.append(disp, pick, el('div', { style: { textAlign: 'center', margin: '8px' } }, custom), el('div.btn-row', {}, b1, b2)); draw();
      const off = PX.on('tick', () => (host.isConnected && disp.isConnected ? draw() : off()));
    }
  }
  PX.registerApp('clock', {
    build(w, arg) {
      let tab = (arg && arg.tab) || 'world';
      w.root((v) => { const host = el('div'); v.append(seg([['world', '世界時計'], ['alarm', 'アラーム'], ['sw', 'ストップウォッチ'], ['timer', 'タイマー']], tab, (k) => { tab = k; clockTab(host, k); }), host); clockTab(host, tab); });
    },
  });

  /* ================= calendar ================= */
  const events = PX.coll('events', []);
  PX.on('minute', (d) => {
    const key = `${d.getFullYear()}-${PX.pad(d.getMonth() + 1)}-${PX.pad(d.getDate())}`; const hm = PX.pad(d.getHours()) + ':' + PX.pad(d.getMinutes());
    events.get().forEach((e) => { if (e.date === key && e.time === hm) PX.notify({ app: 'calendar', kind: 'カレンダー', title: e.title, text: PX.fmtTime(d) }); });
  });
  PX.registerApp('calendar', {
    build(w) {
      const n = PX.now(); let y = n.getFullYear(), m = n.getMonth(), sel = n.getDate();
      w.root((v, entry) => {
        const today = PX.now();
        const loc = { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-CN' }[PX.S.lang];
        const first = new Date(y, m, 1); const days = new Date(y, m + 1, 0).getDate();
        const key = (d) => `${y}-${PX.pad(m + 1)}-${PX.pad(d)}`;
        const has = new Set(events.get().map((e) => e.date));
        const grid = el('div.cal-grid');
        for (let i = 0; i < 7; i++) grid.append(el('div.cal-wd' + (i === 0 ? '.sun' : i === 6 ? '.sat' : ''), { text: new Date(2023, 0, 1 + i).toLocaleDateString(loc, { weekday: 'narrow' }) }));
        for (let i = 0; i < first.getDay(); i++) grid.append(el('div'));
        for (let d = 1; d <= days; d++) {
          const isToday = y === today.getFullYear() && m === today.getMonth() && d === today.getDate();
          const wd = (first.getDay() + d - 1) % 7;
          grid.append(el('button.cal-d' + (isToday ? '.today' : '') + (d === sel ? '.sel' : '') + (wd === 0 ? '.sun' : wd === 6 ? '.sat' : ''), { onclick: () => { sel = d; entry.refresh(); } }, el('span', { text: d }), has.has(key(d)) ? el('i') : null));
        }
        const list = events.get().filter((e) => e.date === key(sel)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        const r = rows();
        if (!list.length) r.append(empty('予定はありません'));
        list.forEach((e) => r.append(el('div.row', {}, el('span.lbl', { text: (e.time ? e.time + '  ' : '') + e.title }), el('button', { text: '✕', style: { opacity: 0.6 }, onclick: () => { events.set(events.get().filter((x) => x.id !== e.id)); entry.refresh(); } }))));
        v.append(el('div.cal-head', {},
          el('button', { text: '〈', 'aria-label': 'prev', onclick: () => { m--; if (m < 0) { m = 11; y--; } sel = 1; entry.refresh(); } }),
          el('b', { text: first.toLocaleDateString(loc, { year: 'numeric', month: 'long' }) }),
          el('button', { text: '〉', 'aria-label': 'next', onclick: () => { m++; if (m > 11) { m = 0; y++; } sel = 1; entry.refresh(); } })),
          grid, el('div.row.head', { text: new Date(y, m, sel).toLocaleDateString(loc, { month: 'long', day: 'numeric', weekday: 'long' }) }), r);
      }, [{ label: '今日', onClick: () => { const t = PX.now(); y = t.getFullYear(); m = t.getMonth(); sel = t.getDate(); w.top().refresh(); } }, { label: '＋', raw: true, onClick: async () => {
        const ti = el('input.field', { placeholder: PX.t('タイトル'), style: { width: '270px' } });
        const tt = el('input.field', { type: 'time', style: { width: '270px', colorScheme: 'dark' } });
        const ok = await PX.dialog({ title: PX.t('予定を追加'), text: new Date(y, m, sel).toLocaleDateString(), content: el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' } }, ti, tt), buttons: [{ label: PX.t('キャンセル'), value: false }, { label: PX.t('保存'), value: true, kind: 'primary' }] });
        if (ok && ti.value.trim()) { events.set(events.get().concat({ id: PX.uid(), date: `${y}-${PX.pad(m + 1)}-${PX.pad(sel)}`, time: tt.value, title: ti.value.trim() })); w.top().refresh(); }
      } }]);
    },
  });

  /* ================= memo ================= */
  const memos = PX.coll('memos', []);
  function memoEdit(w, id) {
    const m = memos.get().find((x) => x.id === id);
    w.push('メモ', (v, entry) => {
      const ta = el('textarea.memo-ta', { placeholder: PX.t('新規メモ') });
      ta.value = m ? m.text : '';
      let mid = id;
      const save = () => {
        const text = ta.value; const list = memos.get().slice(); const i = list.findIndex((x) => x.id === mid);
        if (!text.trim()) { if (i >= 0) { list.splice(i, 1); memos.set(list); } return; }
        const rec = { id: mid || (mid = PX.uid()), text, time: Date.now() };
        if (i >= 0) list.splice(i, 1);
        list.unshift(rec); memos.set(list);
      };
      let t = 0; ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(save, 400); });
      entry.onPop = () => { clearTimeout(t); save(); const r = w.stack[0]; if (r) setTimeout(() => r.refresh(), 0); };
      v.append(ta); setTimeout(() => ta.focus(), 350);
    }, [{ label: '削除', onClick: async () => { if (await PX.confirm(PX.t('削除') + '?', null, PX.t('削除'), true)) { const top = w.top(); const ta = $('textarea', top.view); ta.value = ''; w.pop(); } } }]);
  }
  PX.registerApp('memo', {
    build(w) {
      w.root((v) => {
        const list = memos.get();
        if (!list.length) v.append(empty('メモはありません'));
        const r = rows();
        list.forEach((m) => { const [first, ...rest] = m.text.trim().split('\n'); r.append(el('button.row.tall', { onclick: () => memoEdit(w, m.id) }, el('span.lbl', {}, first.slice(0, 40), el('small', { text: fmtDT(m.time) + '  ' + rest.join(' ').slice(0, 40) })))); });
        v.append(r);
      }, [{ label: '＋', raw: true, onClick: () => memoEdit(w, null) }]);
    },
  });

  /* ================= store ================= */
  PX.registerApp('store', {
    build(w) {
      w.root((v, entry) => {
        const inst = PX.installed();
        const r = rows();
        PX.allApps().forEach((id) => {
          const sys = PX.SYSTEM_APPS.includes(id); const on = inst.includes(id);
          r.append(el('div.row.tall', {}, el('img.ico', { src: A.apps[id].icon, alt: '' }), el('span.lbl', {}, PX.appName(id), el('small', { text: sys ? PX.t('システムアプリ') : on ? PX.t('インストール済み') : '' })),
            sys ? null : el('button.btn' + (on ? '.gray' : ''), { text: PX.t(on ? 'アンインストール' : 'インストール'), style: { height: '32px', fontSize: '13px', padding: '0 12px' }, onclick: async () => { if (on) { if (await PX.confirm(PX.appName(id), PX.t('アンインストール'), PX.t('アンインストール'), true)) PX.uninstall(id); } else { PX.install(id); PX.toast(PX.appName(id) + ' — ' + PX.t('インストール済み')); } entry.refresh(); } })));
        });
        v.append(r);
      });
    },
  });
})();
