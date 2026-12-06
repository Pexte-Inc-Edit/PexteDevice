(function installPexteNativeCamera(Scratch) {
  'use strict';
  /* PEXTE_CAMERA_HELPERS */
  const runtime = Scratch.vm?.runtime;
  if (!runtime?.on) return;

  let timer;
  let overlay;
  let reticle;
  let status;
  let activeVideo;
  let detector;
  let sample;
  let detecting = false;
  let runningFocus = false;
  let focusRequest;
  let holdUntil = 0;
  let generation = 0;
  let previousPoint;

  function preview() {
    const stage = runtime.getTargetForStage?.();
    const app = stage?.lookupVariableByNameAndType?.('App名', '')?.value;
    const renderer = runtime.renderer;
    const canvas = renderer?.canvas;
    const target = runtime.getSpriteTargetByName?.('カメラ//カメラ');
    const device = runtime.ioDevices?.video;
    const video = device?.provider?.video;
    if (document.hidden || app !== 'カメラ' || !canvas || !target?.visible || !video?.videoWidth || video.readyState < 2) return null;
    let bounds;
    try { bounds = renderer.getBounds(target.drawableID); } catch { return null; }
    const { stageWidth, stageHeight } = runtime;
    const area = {
      x: 0.5 + bounds.left / stageWidth,
      y: 0.5 - bounds.top / stageHeight,
      w: (bounds.right - bounds.left) / stageWidth,
      h: (bounds.top - bounds.bottom) / stageHeight,
    };
    if (!Object.values(area).every(Number.isFinite) || area.w <= 0 || area.h <= 0) return null;
    const tracks = new Set([
      ...video.srcObject?.getVideoTracks?.() ?? [],
      ...runtime.ext_CameraSensingPlusSP?.mediaStream?.getVideoTracks?.() ?? [],
    ].filter(track => track.readyState === 'live'));
    if (!tracks.size) return null;
    return { canvas, video, tracks, area, mirrored: device.mirror === true };
  }

  function coordinates(canvas) {
    const rect = canvas.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = canvas;
    if (!width || !height || !rect.width || !rect.height) return null;
    // Account for the canvas and ancestor transforms, including editor rotation.
    let matrix = new DOMMatrix();
    for (let element = canvas; element; element = element.parentElement) {
      const transform = getComputedStyle(element).transform;
      if (transform && transform !== 'none') matrix = new DOMMatrix(transform).multiply(matrix);
    }
    const x = [matrix.a * width, matrix.b * width];
    const y = [matrix.c * height, matrix.d * height];
    const left = rect.left - Math.min(0, x[0], y[0], x[0] + y[0]);
    const top = rect.top - Math.min(0, x[1], y[1], x[1] + y[1]);
    const determinant = x[0] * y[1] - x[1] * y[0];
    if (!determinant) return null;
    return {
      fromPage(pageX, pageY) {
        const dx = pageX - left;
        const dy = pageY - top;
        return { x: (y[1] * dx - y[0] * dy) / determinant, y: (x[0] * dy - x[1] * dx) / determinant };
      },
      toPage(pointX, pointY) {
        return { x: left + x[0] * pointX + y[0] * pointY, y: top + x[1] * pointX + y[1] * pointY };
      },
    };
  }

  function hideOverlay() {
    overlay?.remove();
    overlay = reticle = status = activeVideo = detector = previousPoint = focusRequest = null;
    generation++;
    holdUntil = 0;
  }

  function showFocus(view, point, manual, animate = true) {
    const map = coordinates(view.canvas);
    if (!map) return;
    const { area } = view;
    const x = view.mirrored ? 1 - point.x : point.x;
    const position = map.toPage(area.x + x * area.w, area.y + point.y * area.h);
    if (position.x < 0 || position.y < 0 || position.x > innerWidth || position.y > innerHeight) return;
    if (!overlay) {
      overlay = document.createElement('div');
      Object.assign(overlay.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '2000' });
      reticle = document.createElement('div');
      Object.assign(reticle.style, {
        position: 'absolute', border: '2px solid #b9f7ad', borderRadius: '8px',
        width: '50px', height: '50px', boxSizing: 'border-box', transform: 'translate(-50%, -50%)',
      });
      status = document.createElement('div');
      status.setAttribute('role', 'status');
      Object.assign(status.style, {
        position: 'absolute', color: '#fff', background: '#142724dc', borderRadius: '6px',
        font: '12px system-ui, sans-serif', padding: '6px 8px', maxWidth: '190px',
      });
      overlay.append(reticle, status);
      document.body?.append(overlay);
    }
    reticle.style.left = position.x + 'px';
    reticle.style.top = position.y + 'px';
    reticle.style.borderColor = manual ? '#ffd479' : '#b9f7ad';
    status.style.left = Math.max(6, Math.min(position.x - 70, innerWidth - 208)) + 'px';
    status.style.top = Math.max(6, Math.min(position.y + 30, innerHeight - 56)) + 'px';
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reticle.getAnimations?.().forEach(animation => animation.cancel());
      reticle.animate?.([
        { transform: 'translate(-50%, -50%) scale(1.25)', opacity: 0.45 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      ], { duration: 220, easing: 'ease-out' });
    }
  }

  async function runFocus() {
    if (runningFocus) return;
    runningFocus = true;
    try {
      while (focusRequest) {
        const { view, point, manual, detected, ticket } = focusRequest;
        focusRequest = null;
        const results = await Promise.all([...view.tracks].map(track => applyFocus(track, point, manual).catch(() => 'preview')));
        if (ticket !== generation || focusRequest || !status) continue;
        const state = results.includes('region') ? '位置を設定しました。'
          : results.includes('continuous') ? '連続オートフォーカスが有効です。'
          : results.includes('requested') ? 'カメラにフォーカスを要求しました。'
          : '位置のみ表示しています。';
        status.textContent = (manual ? 'タップフォーカス。' : detected ? '被写体候補を検出。' : '中央。') + state;
      }
    } finally {
      runningFocus = false;
    }
  }

  function select(view, point, manual, detected) {
    showFocus(view, point, manual);
    focusRequest = { view, point, manual, detected, ticket: ++generation };
    void runFocus();
  }

  async function sampleFocus() {
    const view = preview();
    if (!view) {
      if (overlay || activeVideo) hideOverlay();
      return;
    }
    if (activeVideo !== view.video) {
      hideOverlay();
      activeVideo = view.video;
      detector = newDetector();
    }
    if (runningFocus || detecting || performance.now() < holdUntil) return;
    detecting = true;
    const ticket = generation;
    try {
      let point;
      if (detector) {
        try {
          const face = (await detector.detect(view.video)).sort((a, b) =>
            b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height)[0]?.boundingBox;
          if (face) point = {
            x: clamp((face.x + face.width / 2) / view.video.videoWidth),
            y: clamp((face.y + face.height / 2) / view.video.videoHeight),
          };
        } catch { detector = null; }
      }
      if (activeVideo !== view.video || generation !== ticket) return;
      if (!sample) {
        const canvas = document.createElement('canvas');
        canvas.width = 72;
        canvas.height = 60;
        sample = canvas.getContext('2d', { willReadFrequently: true });
      }
      point ??= contrastSubject(sample, view.video);
      const selected = point ?? center;
      if (previousPoint && Math.hypot(previousPoint.x - selected.x, previousPoint.y - selected.y) < 0.1) {
        showFocus(view, previousPoint, false, false);
        return;
      }
      previousPoint = selected;
      select(view, selected, false, Boolean(point));
    } catch {} finally {
      detecting = false;
    }
  }

  function tap(event) {
    if (event.button !== 0) return;
    const view = preview();
    const page = view && coordinates(view.canvas)?.fromPage(event.clientX, event.clientY);
    if (!page) return;
    const { area } = view;
    let x = (page.x - area.x) / area.w;
    const y = (page.y - area.y) / area.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (view.mirrored) x = 1 - x;
    holdUntil = performance.now() + tapHold;
    previousPoint = null;
    select(view, { x, y }, true, true);
  }

  runtime.on('PROJECT_START', () => {
    clearInterval(timer);
    timer = setInterval(() => void sampleFocus(), focusInterval);
  });
  runtime.on('PROJECT_STOP_ALL', () => {
    clearInterval(timer);
    hideOverlay();
  });
  window.addEventListener('pointerup', tap, { passive: true });
})(Scratch);
