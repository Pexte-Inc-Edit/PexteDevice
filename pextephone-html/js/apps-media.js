/* PextePhone HTML - music, gallery, video, camera, files, browser, weather */
(function () {
  const { $, $$, el } = PX;
  const A = PX.data.assets;
  PX.addWords([
    ['曲がありません', 'No songs', '노래 없음', '没有歌曲'], ['読み込む', 'Import', '가져오기', '导入'], ['内蔵サウンド', 'Built-in Sounds', '내장 사운드', '内置声音'],
    ['マイミュージック', 'My Music', '내 음악', '我的音乐'], ['再生中', 'Now Playing', '재생 중', '正在播放'], ['リピート', 'Repeat', '반복', '重复'], ['シャッフル', 'Shuffle', '셔플', '随机'],
    ['写真がありません', 'No photos', '사진 없음', '没有照片'], ['ビデオがありません', 'No videos', '동영상 없음', '没有视频'],
    ['ホーム壁紙に設定', 'Set as Home Wallpaper', '홈 배경화면으로 설정', '设为主屏幕壁纸'], ['ロック壁紙に設定', 'Set as Lock Wallpaper', '잠금 배경화면으로 설정', '设为锁屏壁纸'], ['ダウンロード', 'Download', '다운로드', '下载'],
    ['再生速度', 'Speed', '재생 속도', '播放速度'], ['ループ', 'Loop', '반복', '循环'], ['スクリーンショット', 'Screenshot', '스크린샷', '截图'], ['ギャラリーに保存しました', 'Saved to Gallery', '갤러리에 저장했습니다', '已保存到图库'],
    ['カメラを使用できません', 'Camera is not available', '카메라를 사용할 수 없습니다', '无法使用相机'], ['写真', 'Photo', '사진', '照片'], ['ビデオ', 'Video', '동영상', '视频'],
    ['ビデオに保存しました', 'Saved to Videos', '동영상에 저장했습니다', '已保存到视频'],
    ['画像', 'Images', '이미지', '图片'], ['動画', 'Videos', '동영상', '视频'], ['オーディオ', 'Audio', '오디오', '音频'], ['書類', 'Documents', '문서', '文档'], ['使用中', 'Used', '사용 중', '已使用'],
    ['URLまたは検索', 'Search or enter URL', 'URL 또는 검색', '搜索或输入网址'], ['外部で開く', 'Open Externally', '외부에서 열기', '在外部打开'],
    ['このページは埋め込み表示を許可していない場合があります。表示されないときは「外部で開く」を使ってください。', 'Some sites do not allow embedding. If the page stays blank, use "Open Externally".', '일부 사이트는 삽입 표시를 허용하지 않습니다. 표시되지 않으면 "외부에서 열기"를 사용하세요.', '部分网站不允许嵌入显示。若页面空白，请使用“在外部打开”。'],
    ['ブックマーク', 'Bookmarks', '북마크', '书签'],
    ['都市を検索', 'Search City', '도시 검색', '搜索城市'], ['現在地', 'Current Location', '현재 위치', '当前位置'], ['最高', 'High', '최고', '最高'], ['最低', 'Low', '최저', '最低'], ['風速', 'Wind', '풍속', '风速'], ['湿度', 'Humidity', '습도', '湿度'],
    ['天気を取得できませんでした', 'Could not get the weather', '날씨를 가져올 수 없습니다', '无法获取天气'], ['見つかりませんでした', 'Not found', '찾을 수 없습니다', '未找到'],
    ['気象データ: Open-Meteo', 'Weather data: Open-Meteo', '기상 데이터: Open-Meteo', '气象数据：Open-Meteo'],
  ]);
  const rows = (...r) => el('div.rows', {}, r);
  const empty = (s) => el('div.empty', { text: PX.t(s) });
  const stamp = () => { const d = new Date(); return d.getFullYear() + PX.pad(d.getMonth() + 1) + PX.pad(d.getDate()) + '_' + PX.pad(d.getHours()) + PX.pad(d.getMinutes()) + PX.pad(d.getSeconds()); };
  async function importTo(kind, accept) {
    const files = await PX.pickFiles(accept, true);
    for (const f of files) await PX.media.add(kind, f, f.name);
    return files.length;
  }

  /* ================= music (one global player) ================= */
  const audio = new Audio(); audio.preload = 'metadata';
  const M = { list: [], idx: -1, title: '', playing: false, repeat: 'off', shuffle: false, audio };
  PX.music = M;
  const setVol = () => { audio.volume = PX.clamp(PX.S.mediaVol / 100, 0, 1); };
  setVol(); PX.on('volume', setVol); PX.on('set:mediaVol', setVol);
  const changed = () => { M.playing = !audio.paused; PX.emit('music', M); if ('mediaSession' in navigator && M.title) try { navigator.mediaSession.metadata = new MediaMetadata({ title: M.title, artist: 'PextePhone' }); navigator.mediaSession.playbackState = M.playing ? 'playing' : 'paused'; } catch (e) {} };
  audio.addEventListener('play', changed); audio.addEventListener('pause', changed);
  audio.addEventListener('ended', () => { if (M.repeat === 'one') { audio.currentTime = 0; audio.play(); } else if (M.idx < M.list.length - 1 || M.repeat === 'all' || M.shuffle) M.next(); else { M.playing = false; changed(); } });
  let blobUrl = null;
  M.playAt = async function (list, i) {
    M.list = list; M.idx = i; const it = list[i]; if (!it) return;
    M.title = it.title;
    const oldUrl = blobUrl; blobUrl = it.src instanceof Blob ? URL.createObjectURL(it.src) : null;
    audio.src = blobUrl || it.src;
    if (oldUrl) URL.revokeObjectURL(oldUrl); /* one URL per imported song, not one per play */
    setVol();
    try { await audio.play(); } catch (e) {}
    changed();
  };
  M.toggle = () => { if (!M.title) return; if (audio.paused) audio.play().catch(() => {}); else audio.pause(); };
  M.next = () => { if (!M.list.length) return; const i = M.shuffle ? Math.floor(Math.random() * M.list.length) : (M.idx + 1) % M.list.length; M.playAt(M.list, i); };
  M.prev = () => { if (!M.list.length) return; if (audio.currentTime > 3) { audio.currentTime = 0; return; } M.playAt(M.list, (M.idx - 1 + M.list.length) % M.list.length); };
  M.stop = () => { audio.pause(); audio.removeAttribute('src'); if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; } M.title = ''; M.list = []; M.idx = -1; changed(); };
  if ('mediaSession' in navigator) try { navigator.mediaSession.setActionHandler('play', M.toggle); navigator.mediaSession.setActionHandler('pause', M.toggle); navigator.mediaSession.setActionHandler('nexttrack', M.next); navigator.mediaSession.setActionHandler('previoustrack', M.prev); } catch (e) {}
  let videoPlaying = false;
  PX.mediaActive = () => !audio.paused || videoPlaying;

  function nowPlaying(w) {
    w.push('再生中', (v, entry) => {
      v.classList.add('player');
      const t = el('div.p-title'); const seek = el('input', { type: 'range', min: 0, max: 1000, value: 0 }); const cur = el('span'); const dur = el('span');
      const play = el('button.p-main'); const rep = el('button.p-small'); const shu = el('button.p-small');
      let dragging = false;
      seek.addEventListener('input', () => { dragging = true; seek.style.setProperty('--p', seek.value / 10 + '%'); });
      seek.addEventListener('change', () => { if (audio.duration) audio.currentTime = (seek.value / 1000) * audio.duration; dragging = false; });
      const draw = () => {
        t.textContent = M.title || '—'; play.textContent = M.playing ? '⏸' : '▶';
        rep.textContent = M.repeat === 'one' ? '🔂' : '🔁'; rep.classList.toggle('on', M.repeat !== 'off'); shu.textContent = '🔀'; shu.classList.toggle('on', M.shuffle);
      };
      const tick = () => {
        if (!v.isConnected) return;
        const d = audio.duration || 0; cur.textContent = PX.fmtDur(audio.currentTime || 0); dur.textContent = PX.fmtDur(d);
        if (!dragging && d) { seek.value = Math.round((audio.currentTime / d) * 1000); seek.style.setProperty('--p', seek.value / 10 + '%'); }
        requestAnimationFrame(tick);
      };
      play.onclick = M.toggle;
      rep.onclick = () => { M.repeat = M.repeat === 'off' ? 'all' : M.repeat === 'all' ? 'one' : 'off'; draw(); };
      shu.onclick = () => { M.shuffle = !M.shuffle; draw(); };
      const off = PX.on('music', draw); entry.onPop = off;
      v.append(el('div.p-art', {}, el('img', { src: A.apps.music.icon, alt: '' })), t, el('div.p-seek', {}, seek, el('div.p-times', {}, cur, dur)),
        el('div.p-ctl', {}, shu, el('button.p-mid', { text: '⏮', onclick: M.prev }), play, el('button.p-mid', { text: '⏭', onclick: M.next }), rep),
        el('div.p-vol', {}, el('span', { text: '🔈' }), PX.rangeEl('mediaVol', 0, 100, () => PX.emit('volume')), el('span', { text: '🔊' })));
      draw(); tick();
    });
  }
  PX.registerApp('music', {
    build(w) {
      w.root(async (v, entry) => {
        const builtin = A.sounds.ring.concat(A.sounds.notify).map((s) => ({ title: s.name, src: PX.audioSrc(s.src) }));
        const mine = (await PX.media.list('audio')).map((r) => ({ title: r.name.replace(/\.[^.]+$/, ''), src: r.blob, id: r.id }));
        if (M.title) v.append(el('div.rows', {}, el('button.row', { onclick: () => nowPlaying(w) }, el('span.lbl', { text: '♪ ' + PX.t('再生中') + ': ' + M.title }), el('span.chev', { text: '〉' }))));
        v.append(el('div.row.head', { text: PX.t('マイミュージック') }));
        const r1 = rows();
        if (!mine.length) r1.append(el('div.empty', { text: PX.t('曲がありません') + ' — ＋ ' + PX.t('読み込む'), style: { padding: '14px' } }));
        mine.forEach((s, i) => r1.append(el('button.row', { onclick: () => { M.playAt(mine, i); nowPlaying(w); } }, el('span.lbl', { text: s.title }),
          el('span', { text: '✕', style: { opacity: 0.5, padding: '0 4px' }, onclick: async (e) => { e.stopPropagation(); if (await PX.confirm(s.title, PX.t('削除'), PX.t('削除'), true)) { await PX.media.remove(s.id, 'audio'); entry.refresh(); } } }))));
        v.append(r1, el('div.row.head', { text: PX.t('内蔵サウンド') }));
        const r2 = rows();
        builtin.forEach((s, i) => r2.append(el('button.row', { onclick: () => { M.playAt(builtin, i); nowPlaying(w); } }, el('span.lbl', { text: s.title }))));
        v.append(r2);
      }, [{ label: '＋', raw: true, onClick: async () => { if (await importTo('audio', 'audio/*')) w.top().refresh(); } }]);
    },
    onShow(w) { if (w.stack.length === 1) w.top().refresh(); },
  });

  /* ================= gallery ================= */
  function viewer(w, rec, onDel) {
    w.push(rec.name, (v) => {
      v.classList.add('viewer');
      v.append(el('img', { src: PX.media.url(rec), alt: rec.name }));
    }, [{ label: '⋯', raw: true, onClick: async () => {
      const c = await PX.choose(rec.name, [{ label: PX.t('ホーム壁紙に設定'), value: 'home' }, { label: PX.t('ロック壁紙に設定'), value: 'lock' }, { label: PX.t('ダウンロード'), value: 'dl' }, { label: PX.t('削除'), value: 'rm' }]);
      if (c === 'home') { PX.set('wallpaperHome', 'm:' + rec.id); PX.toast(PX.t('ホーム壁紙に設定')); }
      if (c === 'lock') { PX.set('wallpaperLock', 'm:' + rec.id); PX.toast(PX.t('ロック壁紙に設定')); }
      if (c === 'dl') PX.download(rec.blob, rec.name);
      if (c === 'rm' && (await PX.confirm(rec.name, PX.t('削除'), PX.t('削除'), true))) { await PX.media.remove(rec.id, rec.kind); w.pop(); if (onDel) onDel(); }
    } }]);
  }
  PX.registerApp('gallery', {
    build(w, arg) {
      w.root(async (v, entry) => {
        const list = await PX.media.list('image');
        if (!list.length) { v.append(empty('写真がありません')); return; }
        const g = el('div.thumbs');
        list.forEach((r) => g.append(el('button', { style: { backgroundImage: `url("${PX.media.url(r)}")` }, 'aria-label': r.name, onclick: () => viewer(w, r, () => entry.refresh()) })));
        v.append(g);
      }, [{ label: '＋', raw: true, onClick: async () => { if (await importTo('image', 'image/*')) w.top().refresh(); } }]);
      if (arg && arg.id) PX.media.get(arg.id).then((r) => r && viewer(w, r));
    },
    onArg(w, arg) { while (w.pop()); w.top().refresh(); if (arg && arg.id) PX.media.get(arg.id).then((r) => r && viewer(w, r)); },
    onShow(w) { if (w.stack.length === 1) w.top().refresh(); },
  });
  PX.on('media', (k) => { const w = PX.win('gallery'); if (k === 'image' && w && w.stack.length === 1) w.top().refresh(); });

  /* ================= video ================= */
  function videoPlayer(w, rec) {
    w.push(rec.name, (v, entry) => {
      v.classList.add('vplayer');
      const vid = el('video', { src: PX.media.url(rec), playsInline: true, preload: 'metadata' });
      vid.volume = PX.S.mediaVol / 100;
      const seek = el('input', { type: 'range', min: 0, max: 1000, value: 0 }); const time = el('div.v-time');
      const play = el('button.v-main', { text: '▶' });
      const speedB = el('button.v-chip', { text: '1x' }); const loopB = el('button.v-chip', { text: PX.t('ループ') });
      let dragging = false;
      const setP = () => seek.style.setProperty('--p', seek.value / 10 + '%');
      const sync = () => { play.textContent = vid.paused ? '▶' : '⏸'; videoPlaying = !vid.paused; };
      vid.addEventListener('play', sync); vid.addEventListener('pause', sync); vid.addEventListener('ended', sync);
      vid.addEventListener('timeupdate', () => { if (!dragging && vid.duration) { seek.value = Math.round((vid.currentTime / vid.duration) * 1000); setP(); } time.textContent = PX.fmtDur(vid.currentTime) + ' / ' + PX.fmtDur(vid.duration || 0); });
      seek.addEventListener('input', () => { dragging = true; setP(); });
      seek.addEventListener('change', () => { if (vid.duration) vid.currentTime = (seek.value / 1000) * vid.duration; dragging = false; });
      play.onclick = () => (vid.paused ? vid.play().catch(() => {}) : vid.pause());
      vid.onclick = play.onclick;
      const jump = (s) => { vid.currentTime = PX.clamp(vid.currentTime + s, 0, vid.duration || 0); };
      speedB.onclick = async () => { const c = await PX.choose(PX.t('再生速度'), [0.25, 0.5, 1, 1.5, 2].map((x) => ({ label: x + 'x', value: x })), vid.playbackRate); if (c) { vid.playbackRate = c; speedB.textContent = c + 'x'; } };
      loopB.onclick = () => { vid.loop = !vid.loop; loopB.classList.toggle('on', vid.loop); };
      const shot = el('button.v-chip', { text: '📷', 'aria-label': PX.t('スクリーンショット'), onclick: () => {
        const c = document.createElement('canvas'); c.width = vid.videoWidth; c.height = vid.videoHeight; if (!c.width) return;
        c.getContext('2d').drawImage(vid, 0, 0); c.toBlob(async (b) => { if (b) { await PX.media.add('image', b, 'Screenshot_' + stamp() + '.png'); PX.toast(PX.t('ギャラリーに保存しました')); } }, 'image/png');
      } });
      const volOff = PX.on('volume', () => (vid.volume = PX.S.mediaVol / 100));
      entry.onPop = () => { vid.pause(); videoPlaying = false; volOff(); };
      v.append(el('div.v-stage', {}, vid), el('div.v-bar', {}, seek, time),
        el('div.v-ctl', {}, el('button.v-mid', { text: '«10', onclick: () => jump(-10) }), play, el('button.v-mid', { text: '10»', onclick: () => jump(10) })),
        el('div.v-opts', {}, speedB, loopB, shot));
      vid.play().catch(() => {});
    });
  }
  PX.registerApp('video', {
    build(w, arg) {
      w.root(async (v, entry) => {
        const list = await PX.media.list('video');
        if (!list.length) { v.append(empty('ビデオがありません')); return; }
        const r = rows();
        list.forEach((rec) => r.append(el('button.row.tall', { onclick: () => videoPlayer(w, rec) }, el('span', { text: '🎬', style: { fontSize: '26px', marginRight: '10px' } }), el('span.lbl', {}, rec.name, el('small', { text: PX.fmtBytes(rec.size) + ' · ' + new Date(rec.time).toLocaleString() })),
          el('span', { text: '✕', style: { opacity: 0.5, padding: '0 4px' }, onclick: async (e) => { e.stopPropagation(); if (await PX.confirm(rec.name, PX.t('削除'), PX.t('削除'), true)) { await PX.media.remove(rec.id, 'video'); entry.refresh(); } } }))));
        v.append(r);
      }, [{ label: '＋', raw: true, onClick: async () => { if (await importTo('video', 'video/*')) w.top().refresh(); } }]);
      if (arg && arg.id) PX.media.get(arg.id).then((r) => r && videoPlayer(w, r));
    },
    onArg(w, arg) { while (w.pop()); w.top().refresh(); if (arg && arg.id) PX.media.get(arg.id).then((r) => r && videoPlayer(w, r)); },
    onHide(w) { $$('video', w.el).forEach((x) => x.pause()); videoPlaying = false; },
    onClose() { videoPlaying = false; },
  });

  /* ================= camera ================= */
  const cam = { stream: null, facing: 'environment', mode: 'photo', rec: null, chunks: [] };
  function stopCam() { if (cam.rec && cam.rec.state !== 'inactive') cam.rec.stop(); if (cam.stream) cam.stream.getTracks().forEach((t) => t.stop()); cam.stream = null; }
  async function startCam(w) {
    stopCam();
    const vid = $('video', w.body); const msg = $('.cam-msg', w.body);
    msg.textContent = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = PX.t('カメラを使用できません'); return; }
    try {
      cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: cam.facing }, audio: cam.mode === 'video' });
      vid.srcObject = cam.stream; vid.muted = true; await vid.play().catch(() => {});
      vid.classList.toggle('mirror', cam.facing === 'user');
    } catch (e) { msg.textContent = PX.t('カメラを使用できません') + '\n(' + e.name + ')'; }
  }
  PX.registerApp('camera', {
    noscroll: true, noHead: true,
    build(w) {
      const vid = el('video', { playsInline: true, autoplay: true });
      const thumb = el('button.cam-thumb', { onclick: async () => { const l = await PX.media.list(cam.mode === 'video' ? 'video' : 'image'); PX.openApp(cam.mode === 'video' ? 'video' : 'gallery', l[0] ? { id: l[0].id } : undefined); } });
      const shutter = el('button.cam-shutter', { 'aria-label': PX.t('写真') });
      const modes = PX.seg([['photo', '写真'], ['video', 'ビデオ']], cam.mode, (k) => { cam.mode = k; shutter.classList.toggle('video', k === 'video'); startCam(w); });
      const refreshThumb = async () => { const l = await PX.media.list('image'); thumb.style.backgroundImage = l[0] ? `url("${PX.media.url(l[0])}")` : ''; };
      shutter.onclick = () => {
        if (!cam.stream) { startCam(w); return; }
        if (cam.mode === 'photo') {
          const c = document.createElement('canvas'); c.width = vid.videoWidth; c.height = vid.videoHeight; if (!c.width) return;
          const g = c.getContext('2d'); if (cam.facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(vid, 0, 0);
          PX.click(); const fl = el('div.cam-flash'); w.body.append(fl); setTimeout(() => fl.remove(), 250);
          c.toBlob(async (b) => { if (b) { await PX.media.add('image', b, 'IMG_' + stamp() + '.jpg'); refreshThumb(); } }, 'image/jpeg', 0.92);
        } else {
          if (cam.rec && cam.rec.state === 'recording') { cam.rec.stop(); return; }
          if (!window.MediaRecorder) { PX.toast(PX.t('お使いのブラウザでは利用できません')); return; }
          cam.chunks = []; cam.rec = new MediaRecorder(cam.stream);
          cam.rec.ondataavailable = (e) => e.data.size && cam.chunks.push(e.data);
          cam.rec.onstop = async () => { shutter.classList.remove('rec'); const type = cam.rec.mimeType || 'video/webm'; const b = new Blob(cam.chunks, { type }); if (b.size) { await PX.media.add('video', b, 'VID_' + stamp() + (/mp4/i.test(type) ? '.mp4' : '.webm')); PX.toast(PX.t('ビデオに保存しました')); } };
          cam.rec.start(); shutter.classList.add('rec');
        }
      };
      w.body.append(el('div.cam', {}, vid, el('div.cam-msg'), el('div.cam-top', {}, el('button', { text: '✕', 'aria-label': PX.t('閉じる'), onclick: () => PX.goHome() })),
        el('div.cam-bottom', {}, modes, el('div.cam-row', {}, thumb, shutter, el('button.cam-flip', { text: '⟲', 'aria-label': 'flip', onclick: () => { cam.facing = cam.facing === 'user' ? 'environment' : 'user'; startCam(w); } })))));
      refreshThumb();
    },
    onShow(w) { startCam(w); },
    onHide() { stopCam(); },
    onClose() { stopCam(); },
  });
  PX.on('sleep', stopCam);

  /* ================= files ================= */
  PX.registerApp('files', {
    build(w) {
      w.root(async (v, entry) => {
        const all = await PX.media.list();
        const kinds = [['image', '画像'], ['video', '動画'], ['audio', 'オーディオ'], ['doc', '書類'], ['wall', '壁紙']];
        const total = all.reduce((s, r) => s + (r.size || 0), 0);
        v.append(el('div.note', { text: PX.t('使用中') + ': ' + PX.fmtBytes(total) + ' · ' + all.length + ' files' }));
        if (!all.length) v.append(empty('ファイルがありません'));
        kinds.forEach(([k, label]) => {
          const list = all.filter((r) => r.kind === k); if (!list.length) return;
          v.append(el('div.row.head', { text: PX.t(label) + ' (' + list.length + ')' }));
          const r = rows();
          list.forEach((rec) => r.append(el('button.row.tall', { onclick: async () => {
            const items = [{ label: PX.t('開く'), value: 'open' }, { label: PX.t('ダウンロード'), value: 'dl' }, { label: PX.t('名前を変更'), value: 'mv' }, { label: PX.t('削除'), value: 'rm' }];
            const c = await PX.choose(rec.name, items);
            if (c === 'open') { if (k === 'image' || k === 'wall') PX.openApp('gallery', { id: rec.id }); else if (k === 'video') PX.openApp('video', { id: rec.id }); else if (k === 'audio') { PX.music.playAt([{ title: rec.name, src: rec.blob }], 0); PX.openApp('music'); } else window.open(PX.media.url(rec), '_blank'); }
            if (c === 'dl') PX.download(rec.blob, rec.name);
            if (c === 'mv') { const n = await PX.prompt(PX.t('名前を変更'), '', { value: rec.name }); if (n) { rec.name = n; await PX.media.update(rec); entry.refresh(); } }
            if (c === 'rm' && (await PX.confirm(rec.name, PX.t('削除'), PX.t('削除'), true))) { await PX.media.remove(rec.id, rec.kind); entry.refresh(); }
          } }, el('span.lbl', {}, rec.name, el('small', { text: PX.fmtBytes(rec.size) + ' · ' + new Date(rec.time).toLocaleString() })))));
          v.append(r);
        });
      }, [{ label: '＋', raw: true, onClick: async () => {
        const files = await PX.pickFiles('', true);
        for (const f of files) { const k = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : 'doc'; await PX.media.add(k, f, f.name); }
        w.top().refresh();
      } }]);
    },
    onShow(w) { if (w.stack.length === 1) w.top().refresh(); },
  });
  PX.addWords([['開く', 'Open', '열기', '打开'], ['名前を変更', 'Rename', '이름 변경', '重命名']]);

  /* ================= browser ================= */
  const hist = PX.coll('browserHistory', []);
  const BOOKMARKS = [['Wikipedia', 'https://www.wikipedia.org/'], ['PenguinMod', 'https://penguinmod.com/'], ['DuckDuckGo', 'https://duckduckgo.com/'], ['Open-Meteo', 'https://open-meteo.com/']];
  PX.registerApp('browser', {
    noscroll: true,
    build(w) {
      const stack = []; let pos = -1;
      const url = el('input.field.b-url', { type: 'url', placeholder: PX.t('URLまたは検索'), autocomplete: 'off' });
      url.dataset.tp = 'URLまたは検索';
      const frame = el('iframe.b-frame', { referrerpolicy: 'no-referrer', allow: 'fullscreen' });
      const start = el('div.b-start');
      const msg = el('div.note.b-msg');
      const go = (input, push = true) => {
        let u = String(input || '').trim(); if (!u) return;
        if (!/^https?:\/\//i.test(u)) u = /^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(u) ? 'https://' + u : 'https://duckduckgo.com/?q=' + encodeURIComponent(u);
        if (!PX.online()) { start.hidden = false; frame.hidden = true; msg.textContent = PX.t('インターネットに接続できません') + '\n' + PX.t('ネットワークに接続してください。'); return; }
        url.value = u; start.hidden = true; frame.hidden = false; frame.src = u;
        msg.textContent = PX.t('このページは埋め込み表示を許可していない場合があります。表示されないときは「外部で開く」を使ってください。');
        if (push) { stack.splice(pos + 1); stack.push(u); pos = stack.length - 1; hist.set([{ u, t: Date.now() }].concat(hist.get().filter((h) => h.u !== u)).slice(0, 50)); }
      };
      const home = () => {
        frame.hidden = true; frame.removeAttribute('src'); start.hidden = false; start.textContent = ''; url.value = ''; msg.textContent = '';
        start.append(el('div.row.head', { text: PX.t('ブックマーク') }), el('div.rows', {}, BOOKMARKS.map(([n, u]) => el('button.row', { onclick: () => go(u) }, el('span.lbl', { text: n }), el('span.val', { text: u.replace(/^https:\/\//, '') })))));
        const h = hist.get();
        if (h.length) start.append(el('div.row.head', { text: PX.t('履歴') }), el('div.rows', {}, h.slice(0, 15).map((x) => el('button.row', { onclick: () => go(x.u) }, el('span.lbl', { text: x.u.replace(/^https?:\/\//, '') })))));
      };
      url.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { go(url.value); url.blur(); } });
      const bar = el('div.b-bar', {}, el('button', { text: '〈', 'aria-label': PX.t('戻る'), onclick: () => { if (pos > 0) { pos--; go(stack[pos], false); } else home(); } }),
        el('button', { text: '〉', 'aria-label': PX.t('次へ'), onclick: () => { if (pos < stack.length - 1) { pos++; go(stack[pos], false); } } }),
        el('button', { text: '⌂', 'aria-label': PX.t('ホーム画面'), onclick: home }),
        el('button', { text: '⟳', onclick: () => { if (stack[pos] && !frame.hidden) go(stack[pos], false); } }),
        el('button', { text: '↗', 'aria-label': PX.t('外部で開く'), onclick: () => { if (stack[pos] && !frame.hidden) window.open(stack[pos], '_blank', 'noopener'); } }));
      w.body.append(el('div.browser', {}, el('div.b-top', {}, url), start, frame, msg, bar));
      home();
    },
  });

  /* ================= weather (Open-Meteo, no key) ================= */
  const WCODE = { 0: ['☀', '快晴', 'Clear', '맑음', '晴'], 1: ['🌤', '晴れ', 'Mainly clear', '대체로 맑음', '晴间多云'], 2: ['⛅', '一部曇り', 'Partly cloudy', '구름 조금', '多云'], 3: ['☁', '曇り', 'Overcast', '흐림', '阴'], 45: ['🌫', '霧', 'Fog', '안개', '雾'], 48: ['🌫', '霧', 'Fog', '안개', '雾'], 51: ['🌦', '霧雨', 'Drizzle', '이슬비', '毛毛雨'], 53: ['🌦', '霧雨', 'Drizzle', '이슬비', '毛毛雨'], 55: ['🌦', '霧雨', 'Drizzle', '이슬비', '毛毛雨'], 61: ['🌧', '雨', 'Rain', '비', '雨'], 63: ['🌧', '雨', 'Rain', '비', '雨'], 65: ['🌧', '大雨', 'Heavy rain', '폭우', '大雨'], 66: ['🌧', '着氷性の雨', 'Freezing rain', '어는 비', '冻雨'], 67: ['🌧', '着氷性の雨', 'Freezing rain', '어는 비', '冻雨'], 71: ['🌨', '雪', 'Snow', '눈', '雪'], 73: ['🌨', '雪', 'Snow', '눈', '雪'], 75: ['❄', '大雪', 'Heavy snow', '폭설', '大雪'], 77: ['🌨', '雪', 'Snow', '눈', '雪'], 80: ['🌦', 'にわか雨', 'Showers', '소나기', '阵雨'], 81: ['🌦', 'にわか雨', 'Showers', '소나기', '阵雨'], 82: ['⛈', '激しいにわか雨', 'Violent showers', '강한 소나기', '强阵雨'], 85: ['🌨', 'にわか雪', 'Snow showers', '소낙눈', '阵雪'], 86: ['🌨', 'にわか雪', 'Snow showers', '소낙눈', '阵雪'], 95: ['⛈', '雷雨', 'Thunderstorm', '뇌우', '雷雨'], 96: ['⛈', '雷雨', 'Thunderstorm', '뇌우', '雷雨'], 99: ['⛈', '雷雨', 'Thunderstorm', '뇌우', '雷雨'] };
  const wc = (c) => { const e = WCODE[c] || ['?', '—', '—', '—', '—']; return { icon: e[0], label: e[{ ja: 1, en: 2, ko: 3, zh: 4 }[PX.S.lang]] }; };
  PX.registerApp('weather', {
    build(w) {
      w.root(async (v, entry) => {
        const place = PX.S.weatherPlace || { name: 'Tokyo', lat: 35.6895, lon: 139.6917 };
        if (!PX.online()) { v.append(empty('インターネットに接続できません')); return; }
        v.append(el('div.empty', { text: PX.t('しばらくお待ちください') + '…' }));
        try {
          const q = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`;
          const j = await (await fetch(q)).json();
          v.textContent = '';
          const c = j.current; const now = wc(c.weather_code);
          v.append(el('div.wx-now', {}, el('div.wx-place', { text: place.name }), el('div.wx-icon', { text: now.icon }), el('div.wx-temp', { text: Math.round(c.temperature_2m) + '°' }), el('div.wx-label', { text: now.label }),
            el('div.wx-sub', { text: `${PX.t('最高')} ${Math.round(j.daily.temperature_2m_max[0])}° / ${PX.t('最低')} ${Math.round(j.daily.temperature_2m_min[0])}°  ·  ${PX.t('湿度')} ${c.relative_humidity_2m}%  ·  ${PX.t('風速')} ${c.wind_speed_10m} km/h` })));
          const r = rows();
          const loc = { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-CN' }[PX.S.lang];
          j.daily.time.forEach((d, i) => { const x = wc(j.daily.weather_code[i]); r.append(el('div.row', {}, el('span.lbl', { text: i === 0 ? PX.t('今日') : new Date(d + 'T00:00').toLocaleDateString(loc, { weekday: 'short', month: 'numeric', day: 'numeric' }) }), el('span', { text: x.icon, style: { fontSize: '22px', width: '40px', textAlign: 'center' } }), el('span.val', { text: `${Math.round(j.daily.temperature_2m_max[i])}° / ${Math.round(j.daily.temperature_2m_min[i])}°`, style: { minWidth: '90px', textAlign: 'right' } }))); });
          v.append(r, el('div.note', { text: PX.t('気象データ: Open-Meteo'), style: { textAlign: 'center' } }));
        } catch (e) { v.textContent = ''; v.append(empty('天気を取得できませんでした')); }
      }, [{ label: '🔍', raw: true, onClick: async () => {
        const name = await PX.prompt(PX.t('都市を検索'), '', { placeholder: 'Tokyo / 大阪 / Seoul' });
        if (!name) return;
        try {
          const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=' + PX.S.lang + '&name=' + encodeURIComponent(name))).json();
          if (!j.results || !j.results.length) { PX.toast(PX.t('見つかりませんでした')); return; }
          const c = await PX.choose(PX.t('都市を検索'), j.results.map((r, i) => ({ label: [r.name, r.admin1, r.country].filter(Boolean).join(', '), value: i })));
          if (c == null) return;
          const r = j.results[c]; PX.set('weatherPlace', { name: r.name, lat: r.latitude, lon: r.longitude }); w.top().refresh();
        } catch (e) { PX.toast(PX.t('天気を取得できませんでした')); }
      } }, { label: '📍', raw: true, onClick: () => {
        if (!navigator.geolocation) { PX.toast(PX.t('お使いのブラウザでは利用できません')); return; }
        navigator.geolocation.getCurrentPosition((p) => { PX.set('weatherPlace', { name: PX.t('現在地'), lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }); w.top().refresh(); }, () => PX.toast(PX.t('天気を取得できませんでした')), { timeout: 10000 });
      } }]);
    },
  });
})();
