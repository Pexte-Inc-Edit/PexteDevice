const focusInterval = 750;
const tapHold = 3200;
const center = { x: 0.5, y: 0.5 };
const clamp = value => Math.min(1, Math.max(0, value));

function cameraCoordinates(view, video, point, toVideo) {
  const { width, height } = view.getBoundingClientRect();
  if (!width || !height || !video.videoWidth || !video.videoHeight) return point;

  // The preview is object-fit: cover. Adjust for the cropped edges in either orientation.
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const imageWidth = video.videoWidth * scale;
  const imageHeight = video.videoHeight * scale;
  const offsetX = (imageWidth - width) / 2;
  const offsetY = (imageHeight - height) / 2;
  return toVideo
    ? { x: clamp((point.x * width + offsetX) / imageWidth), y: clamp((point.y * height + offsetY) / imageHeight) }
    : { x: (point.x * imageWidth - offsetX) / width, y: (point.y * imageHeight - offsetY) / height };
}

function contrastSubject(context, video) {
  if (!context) return null;
  const { width, height } = context.canvas;
  context.drawImage(video, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const light = (x, y) => {
    const index = (y * width + x) * 4;
    return (pixels[index] * 2 + pixels[index + 1] * 5 + pixels[index + 2]) / 8;
  };
  const step = 12;
  let best = 0;
  let subject = null;
  for (let y = 0; y + step < height; y += step) {
    for (let x = 0; x + step < width; x += step) {
      let texture = 0;
      for (let row = y; row < y + step; row += 2) {
        for (let column = x; column < x + step; column += 2) {
          const value = light(column, row);
          texture += Math.abs(value - light(column + 2, row)) + Math.abs(value - light(column, row + 2));
        }
      }
      const point = { x: (x + step / 2) / width, y: (y + step / 2) / height };
      const score = (texture / 36) * (1 - Math.hypot(point.x - 0.5, point.y - 0.5) * 0.55);
      if (score > best && score > 13) {
        best = score;
        subject = point;
      }
    }
  }
  return subject;
}

async function applyFocus(track, point, selection) {
  const capabilities = track.getCapabilities?.() ?? {};
  const current = track.getSettings?.() ?? {};
  const modes = Array.isArray(capabilities.focusMode) ? capabilities.focusMode : [];
  const supported = navigator.mediaDevices.getSupportedConstraints?.() ?? {};
  const usePoint = (selection || !modes.includes('continuous')) &&
    Boolean(capabilities.pointsOfInterest || supported.pointsOfInterest || current.pointsOfInterest);
  const mode = selection && modes.includes('single-shot') ? 'single-shot'
    : modes.includes('continuous') ? 'continuous'
    : modes.includes('single-shot') ? 'single-shot' : null;
  const requested = {};
  if (mode) requested.focusMode = mode;
  if (usePoint) requested.pointsOfInterest = [point];
  if ((!mode && !usePoint) || !track.applyConstraints) return 'preview';

  try {
    const existing = track.getConstraints?.() ?? {};
    await track.applyConstraints({ ...existing, advanced: [...(existing.advanced ?? []).map(entry => {
      const clean = { ...entry };
      delete clean.focusMode;
      delete clean.pointsOfInterest;
      return clean;
    }), requested] });
  } catch {
    return 'preview';
  }
  const settings = track.getSettings?.() ?? {};
  const reported = settings.pointsOfInterest?.[0];
  if (usePoint && reported && Math.hypot(reported.x - point.x, reported.y - point.y) < 0.05) return 'region';
  if (mode === 'continuous' && settings.focusMode === 'continuous') return 'continuous';
  return 'requested';
}

function cameraFailure(error) {
  if (error.name === 'NotAllowedError') return 'ブラウザーでカメラの利用を許可してください。';
  if (error.name === 'NotFoundError') return '利用できるカメラが見つかりません。';
  if (error.name === 'NotReadableError') return 'カメラを読み取れません。他のアプリで使用中か確認してください。';
  return 'カメラを起動できませんでした。';
}

function newDetector() {
  try {
    return typeof window.FaceDetector === 'function' ? new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }) : null;
  } catch {
    return null;
  }
}

export function mountCamera(container, { deviceId = '' } = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  const root = document.createElement('section');
  root.className = 'pex-camera';
  root.setAttribute('aria-label', 'カメラ操作');
  root.innerHTML = `
    <div class="pex-camera-view">
      <video autoplay muted playsinline aria-label="カメラ映像"></video>
      <span class="pex-camera-placeholder">カメラは停止中です</span>
      <button class="pex-camera-focus" type="button" aria-label="中央にフォーカスする" disabled></button>
      <span class="pex-camera-reticle" aria-hidden="true" hidden></span>
    </div>
    <div class="pex-camera-controls">
      <button class="pex-camera-power" type="button">カメラを起動</button>
      <button class="pex-camera-shutter" type="button" disabled>撮影</button>
      <a class="pex-camera-save" download hidden>JPEGを保存</a>
      <p class="pex-camera-status" role="status">起動後に画面をタップすると、フォーカス位置を選べます。</p>
    </div>`;
  const view = root.querySelector('.pex-camera-view');
  const video = root.querySelector('video');
  const focusButton = root.querySelector('.pex-camera-focus');
  const reticle = root.querySelector('.pex-camera-reticle');
  const placeholder = root.querySelector('.pex-camera-placeholder');
  const power = root.querySelector('.pex-camera-power');
  const shutter = root.querySelector('.pex-camera-shutter');
  const save = root.querySelector('.pex-camera-save');
  const status = root.querySelector('.pex-camera-status');
  const sample = document.createElement('canvas');
  sample.width = 72;
  sample.height = 60;
  const sampleContext = sample.getContext('2d', { willReadFrequently: true });
  let active = null;
  let photoURL = null;

  function say(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function showFocus(point, selected) {
    reticle.hidden = false;
    reticle.dataset.selected = String(selected);
    reticle.style.left = (4 + clamp(point.x) * 92) + '%';
    reticle.style.top = (4 + clamp(point.y) * 92) + '%';
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reticle.getAnimations?.().forEach(animation => animation.cancel());
      reticle.animate?.([
        { transform: 'translate(-50%, -50%) scale(1.32)', opacity: 0.45 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }
      ], { duration: 240, easing: 'ease-out' });
    }
  }

  async function flushFocus(session) {
    if (session.focusing) return;
    session.focusing = true;
    try {
      while (active === session && session.pending) {
        const { point, selected, subject } = session.pending;
        session.pending = null;
        const result = await applyFocus(session.track, point, selected).catch(() => 'preview');
        if (active !== session || session.pending) continue;
        const message = {
          region: 'カメラがフォーカス位置を受け付けました。',
          continuous: 'カメラの連続オートフォーカスが有効です。',
          requested: 'カメラにフォーカスを要求しました。',
          preview: '位置を表示しています。カメラのピント制御は利用できません。'
        };
        say((selected ? 'タップフォーカス。' : subject + '。') + message[result]);
      }
    } finally {
      session.focusing = false;
    }
  }

  function requestFocus(session, point, selected, subject) {
    session.pending = { point, selected, subject };
    void flushFocus(session);
  }

  async function autoFocus(session) {
    if (active !== session || session.scanning || performance.now() < session.holdUntil || video.readyState < 2) return;
    session.scanning = true;
    let subject = '中央';
    let point = center;
    try {
      let face;
      if (session.detector) {
        try {
          const faces = await session.detector.detect(video);
          face = faces.map(item => item.boundingBox).sort((a, b) => b.width * b.height - a.width * a.height)[0];
        } catch {
          session.detector = null;
        }
      }
      if (active !== session || performance.now() < session.holdUntil) return;
      if (face) {
        point = { x: clamp((face.x + face.width / 2) / video.videoWidth), y: clamp((face.y + face.height / 2) / video.videoHeight) };
        subject = '顔を検出';
      } else {
        const contrast = contrastSubject(sampleContext, video);
        if (contrast) {
          point = contrast;
          subject = '輪郭から被写体候補を検出';
        }
      }
    } catch {
      // An unreadable frame still permits ordinary continuous autofocus.
    } finally {
      session.scanning = false;
    }
    const visible = cameraCoordinates(view, video, point, false);
    if (visible.x < 0 || visible.x > 1 || visible.y < 0 || visible.y > 1) {
      subject = '中央';
      point = center;
    }
    if (session.last && session.subject === subject &&
        Math.hypot(session.last.x - point.x, session.last.y - point.y) < 0.11) return;
    session.last = point;
    session.subject = subject;
    showFocus(cameraCoordinates(view, video, point, false), false);
    requestFocus(session, point, false, subject);
  }

  function stop(message = 'カメラを停止しました。') {
    const previous = active;
    active = null;
    clearInterval(previous?.timer);
    previous?.stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    placeholder.hidden = false;
    focusButton.disabled = true;
    shutter.disabled = true;
    reticle.hidden = true;
    power.textContent = 'カメラを起動';
    say(message);
  }

  async function start() {
    if (active) return stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      return say('このブラウザーではカメラを利用できません。HTTPS または localhost で開いてください。');
    }
    const session = { detector: newDetector(), holdUntil: 0, stream: null, track: null };
    active = session;
    power.textContent = '起動をキャンセル';
    say('カメラの使用許可を確認しています。');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (active !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      session.track = stream.getVideoTracks()[0];
      if (!session.track) throw new Error('No video track');
      session.track.addEventListener('ended', () => {
        if (active === session) stop('カメラへの接続が切断されました。');
      }, { signal, once: true });
      video.srcObject = stream;
      await video.play();
      if (active !== session) return;
      placeholder.hidden = true;
      focusButton.disabled = false;
      shutter.disabled = false;
      power.textContent = 'カメラを停止';
      say('オートフォーカスを起動しました。');
      session.timer = setInterval(() => { void autoFocus(session); }, focusInterval);
      void autoFocus(session);
    } catch (error) {
      if (active === session) stop(cameraFailure(error));
    }
  }

  power.addEventListener('click', () => { void start(); }, { signal });
  focusButton.addEventListener('click', event => {
    const session = active;
    if (!session?.track) return;
    const bounds = view.getBoundingClientRect();
    const position = event.detail && bounds.width && bounds.height ? {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height)
    } : center;
    session.holdUntil = performance.now() + tapHold;
    session.last = null;
    showFocus(position, true);
    requestFocus(session, cameraCoordinates(view, video, position, true), true, '');
  }, { signal });
  shutter.addEventListener('click', () => {
    const session = active;
    if (!session?.track || !video.videoWidth) return;
    const photo = document.createElement('canvas');
    photo.width = video.videoWidth;
    photo.height = video.videoHeight;
    shutter.disabled = true;
    function reportFailure() {
      shutter.disabled = false;
      say('写真を保存できませんでした。');
    }
    try {
      photo.getContext('2d').drawImage(video, 0, 0);
      photo.toBlob(blob => {
        if (active !== session) return;
        if (!blob) return reportFailure();
        if (photoURL) URL.revokeObjectURL(photoURL);
        photoURL = URL.createObjectURL(blob);
        save.href = photoURL;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        save.download = 'Pexte' + (deviceId ? '-' + deviceId : '') + '-' + stamp + '.jpg';
        save.hidden = false;
        shutter.disabled = false;
        say('撮影しました。「JPEGを保存」からダウンロードできます。');
      }, 'image/jpeg', 0.92);
    } catch {
      reportFailure();
    }
  }, { signal });
  container.append(root);

  return () => {
    controller.abort();
    stop();
    if (photoURL) URL.revokeObjectURL(photoURL);
    root.remove();
  };
}
