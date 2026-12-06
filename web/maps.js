const radius = 500;
const freshnessLimit = 10_000;
const earthRadius = 6_371_000;
const radians = Math.PI / 180;
const timestampFormat = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

const roads = [
  [[-490, 0], [490, 0]], [[-490, 136], [490, 136]],
  [[-490, -154], [490, -154]], [[-490, 275], [355, 275]],
  [[-490, -278], [490, -278]], [[-375, -355], [-375, 355]],
  [[-138, -355], [-138, 355]], [[119, -355], [119, 355]],
  [[355, -355], [355, 355]], [[119, -154], [355, -278]],
];

const destinations = [
  { name: '中央駅', points: [[-240, 0], [-138, 0], [-138, 136], [119, 136], [119, 275]], turns: ['中央通りを進む', '中央通りから左折', '駅前通りを進む', '駅へ向かって北上'] },
  { name: '水辺公園', points: [[-240, 0], [-138, 0], [-138, -154], [119, -154], [355, -278]], turns: ['中央通りを進む', '中央通りから右折', '公園通りを進む', '川沿いの入口へ向かう'] },
  { name: '市立図書館', points: [[-240, 0], [-375, 0], [-375, 136], [-138, 136]], turns: ['中央通りを西へ進む', '図書館通りから右折', '図書館へ向かう'] },
];

const demoCars = [
  { id: 'D01', label: '乗用車', speedKmh: 30, offset: 0.28, path: [[-375, 0], [355, 0], [355, 136], [-375, 136], [-375, 0]] },
  { id: 'D02', label: '路線バス', speedKmh: 23, offset: 0.37, path: [[-375, 136], [355, 136], [355, -154], [-375, -154], [-375, 136]] },
  { id: 'D03', label: '配送車', speedKmh: 35, offset: 0.18, path: [[-138, 275], [-138, -278], [119, -278], [119, 275], [-138, 275]] },
  { id: 'D04', label: '乗用車', speedKmh: 41, offset: 0.17, path: [[355, -278], [355, 275], [119, 275], [119, -278], [355, -278]] },
];

function pathLength(points) {
  return points.slice(1).reduce((sum, [x, y], index) => sum + Math.hypot(x - points[index][0], y - points[index][1]), 0);
}

function samplePath(points, distance) {
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = points[index - 1];
    const [endX, endY] = points[index];
    const dx = endX - x;
    const dy = endY - y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    if (distance <= length || index === points.length - 1) {
      const portion = Math.min(distance / length, 1);
      return { point: [x + portion * dx, y + portion * dy], heading: Math.atan2(dx, dy), segment: index - 1 };
    }
    distance -= length;
  }
  return { point: points[0], heading: 0, segment: 0 };
}

function coordinates(value) {
  if (!value || !Number.isFinite(value.lat) || !Number.isFinite(value.lng)) return null;
  if (Math.abs(value.lat) > 90 || Math.abs(value.lng) > 180) return null;
  return { lat: value.lat, lng: value.lng };
}

function horizontalRadians(point, origin) {
  return (((point.lng - origin.lng + 540) % 360) - 180) * radians;
}

function localPoint(point, origin) {
  return [
    horizontalRadians(point, origin) * earthRadius * Math.cos(origin.lat * radians),
    (point.lat - origin.lat) * radians * earthRadius,
  ];
}

function distanceMeters(point, origin) {
  const latitude = (point.lat - origin.lat) * radians;
  const longitude = horizontalRadians(point, origin);
  const square = Math.sin(latitude / 2) ** 2
    + Math.cos(origin.lat * radians) * Math.cos(point.lat * radians) * Math.sin(longitude / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(Math.min(1, square)));
}

/**
 * Each SSE message is a complete snapshot. Timestamp is UTC ISO-8601 or epoch milliseconds.
 * {timestamp, position?:{lat,lng}, vehicles:[{id,lat,lng,label?,speedKmh?,heading?}],
 *  route?:{name?,instruction?,points:[{lat,lng}]}}
 * Heading is clockwise from true north. The browser does not send position to the feed.
 */
function parseSnapshot(payload) {
  if (typeof payload !== 'string' || payload.length > 250_000) return null;
  let raw;
  try { raw = JSON.parse(payload); } catch { return null; }
  const reported = typeof raw?.timestamp === 'string' ? Date.parse(raw.timestamp) : raw?.timestamp;
  const received = Date.now();
  if (!Number.isFinite(reported) || reported > received + 30_000 || !Array.isArray(raw.vehicles)) return null;
  const vehicles = new Map();
  for (const item of raw.vehicles.slice(0, 500)) {
    const point = coordinates(item);
    if (!point || typeof item.id !== 'string' || !item.id.trim() || item.id.length > 80 || vehicles.has(item.id)) continue;
    vehicles.set(item.id, {
      ...point,
      id: item.id,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 60) : item.id,
      speedKmh: Number.isFinite(item.speedKmh) && item.speedKmh >= 0 ? item.speedKmh : null,
      heading: Number.isFinite(item.heading) ? item.heading * radians : 0,
    });
  }
  const points = Array.isArray(raw.route?.points) ? raw.route.points.slice(0, 1_000).map(coordinates).filter(Boolean) : [];
  return {
    reported, received, position: coordinates(raw.position), vehicles: [...vehicles.values()], points,
    name: typeof raw.route?.name === 'string' ? raw.route.name.slice(0, 70) : '',
    instruction: typeof raw.route?.instruction === 'string' ? raw.route.instruction.slice(0, 120) : '',
  };
}

function validEndpoint(value) {
  try {
    const url = new URL(value, window.location.href);
    if (url.username || url.password || url.hash) return null;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === window.location.origin)) {
      return url.href;
    }
  } catch {}
  return null;
}

function line(context, points, toScreen, color, width) {
  if (!points.length) return;
  context.beginPath();
  points.forEach((point, index) => {
    const [x, y] = toScreen(point);
    if (index) context.lineTo(x, y);
    else context.moveTo(x, y);
  });
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function fillArea(context, points, toScreen, fill) {
  context.beginPath();
  points.forEach((point, index) => {
    const [x, y] = toScreen(point);
    if (index) context.lineTo(x, y);
    else context.moveTo(x, y);
  });
  context.fillStyle = fill;
  context.fill();
}

function marker(context, point, toScreen, heading, fill) {
  const [x, y] = toScreen(point);
  context.save();
  context.translate(x, y);
  context.rotate(heading);
  context.beginPath();
  context.moveTo(0, -8);
  context.lineTo(5.8, 5);
  context.lineTo(0, 3);
  context.lineTo(-5.8, 5);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.strokeStyle = '#fff';
  context.lineWidth = 1.25;
  context.stroke();
  context.restore();
}

function dot(context, point, toScreen, color, size) {
  const [x, y] = toScreen(point);
  context.beginPath();
  context.arc(x, y, size, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
  context.strokeStyle = '#fff';
  context.lineWidth = 1.25;
  context.stroke();
}

function draw(canvas, view) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const pixelRatio = Math.min(devicePixelRatio || 1, 2);
  const canvasWidth = Math.round(width * pixelRatio);
  const canvasHeight = Math.round(height * pixelRatio);
  if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
  }
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.fillStyle = '#e8eee9';
  context.fillRect(0, 0, width, height);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const scale = view.demo
    ? Math.min(width / 950, height / 710)
    : Math.min(width, height) / 1110;
  const toScreen = ([x, y]) => [width / 2 + x * scale, height / 2 - y * scale];

  if (view.demo) {
    fillArea(context, [[170, -360], [170, -186], [230, -180], [290, -214], [450, -350]], toScreen, '#abc9b3');
    fillArea(context, [[-472, -240], [-446, -177], [-390, -180], [-399, -246]], toScreen, '#b7d3bb');
    line(context, [[195, -360], [285, -282], [480, -320], [580, -210]], toScreen, '#a7c9d2', 19);
    for (const road of roads) line(context, road, toScreen, '#cbd5ca', 9);
    for (const road of roads) line(context, road, toScreen, '#fbfcf7', 6);
    context.font = '10px system-ui';
    context.fillStyle = '#4e6b5a';
    for (const [label, coordinates] of [['駅前', [165, 271]], ['図書館', [-325, 160]], ['水辺公園', [230, -235]]]) {
      const [x, y] = toScreen(coordinates);
      context.fillText(label, x, y);
    }
  } else {
    for (let step = -700; step <= 700; step += 100) {
      line(context, [[step, -700], [step, 700]], toScreen, '#c9d7ce', 1);
      line(context, [[-700, step], [700, step]], toScreen, '#c9d7ce', 1);
    }
    if (view.position) {
      context.beginPath();
      context.arc(width / 2, height / 2, radius * scale, 0, Math.PI * 2);
      context.strokeStyle = '#718b7b';
      context.lineWidth = 1;
      context.setLineDash([3, 4]);
      context.stroke();
      context.setLineDash([]);
    }
  }

  if (view.route.length > 1) {
    line(context, view.route, toScreen, '#fafcff', 9);
    line(context, view.route, toScreen, '#2864b8', 5);
    dot(context, view.route.at(-1), toScreen, '#245aa5', 5);
  }
  view.vehicles.forEach(vehicle => marker(context, vehicle.point, toScreen, vehicle.heading, '#c35731'));
  if (view.position) dot(context, view.position, toScreen, '#0f6be7', 6);
}

export function mountMaps(container, { deviceId = 'A', storage = globalThis.localStorage, endpoint: initialEndpoint = '' } = {}) {
  const root = document.createElement('section');
  root.className = 'pexte-maps';
  root.innerHTML = `
    <div class="pexte-maps__layout">
      <div class="pexte-maps__main">
        <div class="pexte-maps__frame">
          <canvas role="img" aria-label="現在地、案内経路、周辺車両の地図"></canvas>
          <span class="pexte-maps__mode">デモ地図</span>
          <div class="pexte-maps__legend"><span>● 現在地</span><span>▲ 周辺車両</span></div>
        </div>
        <p class="pexte-maps__instruction"></p>
      </div>
      <div class="pexte-maps__controls">
        <div class="pexte-maps__route">
          <label>目的地
            <select>
              <option value="0">中央駅</option>
              <option value="1">水辺公園</option>
              <option value="2">市立図書館</option>
            </select>
          </label>
          <button type="button" class="pexte-maps__navigate">ナビ開始</button>
        </div>
        <section class="pexte-maps__traffic" aria-label="周辺車両">
          <div class="pexte-maps__traffic-title"><h2>周辺車両</h2><span>半径 500 m</span></div>
          <p class="pexte-maps__state" role="status"></p>
          <p class="pexte-maps__fresh" hidden></p>
          <ul aria-label="周辺車両一覧"></ul>
        </section>
        <details class="pexte-maps__source">
          <summary>車両データの接続設定</summary>
          <form>
            <label>ライブ配信 URL
              <input type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="/vehicles/events">
            </label>
            <div class="pexte-maps__buttons">
              <button type="submit">ライブを選択</button>
              <button type="button" class="pexte-maps__demo">デモに戻る</button>
            </div>
            <p class="pexte-maps__error" role="alert" hidden></p>
          </form>
          <button type="button" class="pexte-maps__position" hidden>端末の現在地を使う</button>
          <p class="pexte-maps__location" role="status" hidden></p>
        </details>
      </div>
    </div>`;
  container.append(root);

  const canvas = root.querySelector('canvas');
  const mode = root.querySelector('.pexte-maps__mode');
  const instruction = root.querySelector('.pexte-maps__instruction');
  const select = root.querySelector('select');
  const navigate = root.querySelector('.pexte-maps__navigate');
  const status = root.querySelector('.pexte-maps__state');
  const lastReceived = root.querySelector('.pexte-maps__fresh');
  const list = root.querySelector('ul');
  const form = root.querySelector('form');
  const field = root.querySelector('input');
  const error = root.querySelector('.pexte-maps__error');
  const positionButton = root.querySelector('.pexte-maps__position');
  const locationText = root.querySelector('.pexte-maps__location');
  const storedEndpointKey = `pexte-map-endpoint-${deviceId}`;
  const carLengths = demoCars.map(car => pathLength(car.path));
  const routeLengths = destinations.map(destination => pathLength(destination.points));
  let endpoint = null;
  let source = null;
  let connectionState = 'opening';
  let snapshot = null;
  let navigating = false;
  let startedAt = 0;
  let watch = null;
  let locationGeneration = 0;
  let devicePosition = null;

  try { field.value = initialEndpoint || storage?.getItem(storedEndpointKey) || ''; } catch {}
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

  function vehicleList(vehicles) {
    list.replaceChildren(...vehicles.slice(0, 8).map(vehicle => {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = vehicle.label;
      const details = document.createElement('span');
      const speed = vehicle.speedKmh === null ? '速度不明' : `${Math.round(vehicle.speedKmh)} km/h`;
      details.textContent = `${Math.round(vehicle.distance)} m · ${speed}`;
      row.append(name, details);
      return row;
    }));
  }

  function prepareDemo(now) {
    const index = Number(select.value);
    const route = destinations[index];
    const travelled = navigating ? (now - startedAt) / 150 : 0;
    const sample = samplePath(route.points, travelled);
    const position = sample.point;
    const vehicles = navigating ? demoCars.map((car, candidate) => {
      const metres = ((now - startedAt) / 1000 * car.speedKmh / 3.6 + carLengths[candidate] * car.offset) % carLengths[candidate];
      const { point, heading } = samplePath(car.path, metres);
      return { ...car, point, heading, distance: Math.hypot(point[0] - position[0], point[1] - position[1]) };
    }).filter(vehicle => vehicle.distance <= radius).sort((a, b) => a.distance - b.distance) : [];
    return {
      demo: true, position, route: route.points, vehicles,
      text: !navigating ? `${route.name}を目的地に設定` : travelled >= routeLengths[index]
        ? `${route.name}に到着しました` : route.turns[sample.segment],
      status: navigating ? `デモ車両 ${vehicles.length} 台` : 'ナビを開始すると周辺車両を表示します。',
    };
  }

  function prepareLive(now) {
    const stale = snapshot && (now - snapshot.received > freshnessLimit || now - snapshot.reported > freshnessLimit);
    const origin = devicePosition || (!stale && snapshot?.position);
    const route = origin && snapshot ? snapshot.points.map(point => localPoint(point, origin)) : [];
    const vehicles = origin && snapshot && !stale && navigating ? snapshot.vehicles.map(vehicle => ({
      ...vehicle, point: localPoint(vehicle, origin), distance: distanceMeters(vehicle, origin),
    })).filter(vehicle => vehicle.distance <= radius).sort((a, b) => a.distance - b.distance) : [];
    let message;
    if (!navigating) message = 'ナビを開始すると配信に接続します。';
    else if (stale) message = '位置情報の更新が途切れました。';
    else if (!snapshot && connectionState === 'invalid') message = '配信データの形式を確認してください。';
    else if (!snapshot && connectionState === 'error') message = 'ライブ配信に接続できません。';
    else if (!snapshot) message = '車両の位置情報を待っています。';
    else if (!origin) message = '配信または端末の現在地が必要です。';
    else message = vehicles.length ? `周辺に ${vehicles.length} 台` : '半径 500 m に車両はありません。';
    return {
      demo: false, position: origin ? [0, 0] : null,
      route: navigating && !stale ? route : [], vehicles,
      text: navigating && !stale && snapshot
        ? snapshot.instruction || snapshot.name || 'ライブ配信の位置を表示しています。'
        : '配信の経路と車両の位置を表示します。',
      status: message,
    };
  }

  let data = null;
  function update() {
    data = endpoint ? prepareLive(Date.now()) : prepareDemo(Date.now());
    setText(mode, endpoint ? 'ライブ位置図' : 'デモ地図');
    setText(instruction, data.text);
    setText(status, data.status);
    lastReceived.hidden = !endpoint || !navigating || !snapshot;
    if (!lastReceived.hidden) setText(lastReceived, `最終受信 ${timestampFormat.format(snapshot.received)}`);
    vehicleList(data.vehicles);
    draw(canvas, data);
  }

  function startSource() {
    source?.close();
    source = null;
    snapshot = null;
    connectionState = 'opening';
    if (!endpoint || !navigating) return;
    try {
      const connection = new EventSource(endpoint);
      source = connection;
      connection.addEventListener('open', () => {
        if (source === connection) connectionState = 'online';
      });
      connection.addEventListener('message', event => {
        if (source !== connection) return;
        const next = parseSnapshot(event.data);
        if (next && (!snapshot || next.reported >= snapshot.reported)) {
          snapshot = next;
          connectionState = 'online';
        } else if (!snapshot) connectionState = 'invalid';
        update();
      });
      connection.addEventListener('error', () => {
        if (source !== connection) return;
        connectionState = 'error';
        update();
      });
    } catch { connectionState = 'error'; }
  }

  function chooseFeed(url) {
    endpoint = url;
    if (!endpoint) stopPosition();
    select.closest('label').hidden = Boolean(endpoint);
    positionButton.hidden = !endpoint;
    startSource();
    update();
  }

  function stopPosition() {
    if (watch !== null) navigator.geolocation?.clearWatch(watch);
    watch = null;
    locationGeneration += 1;
    devicePosition = null;
    locationText.hidden = true;
    setText(positionButton, '端末の現在地を使う');
  }

  function toggleNavigation() {
    navigating = !navigating;
    startedAt = Date.now();
    if (!navigating) stopPosition();
    setText(navigate, navigating ? 'ナビ終了' : 'ナビ開始');
    startSource();
    update();
  }

  navigate.addEventListener('click', toggleNavigation);
  select.addEventListener('change', () => { startedAt = Date.now(); update(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = field.value.trim() && validEndpoint(field.value.trim());
    error.hidden = Boolean(url);
    if (!url) {
      setText(error, '同じサイトの URL か HTTPS の URL を入力してください。');
      return;
    }
    try { storage?.setItem(storedEndpointKey, url); } catch {}
    chooseFeed(url);
  });
  root.querySelector('.pexte-maps__demo').addEventListener('click', () => {
    error.hidden = true;
    try { storage?.removeItem(storedEndpointKey); } catch {}
    field.value = '';
    chooseFeed(null);
  });
  positionButton.addEventListener('click', () => {
    if (watch !== null) { stopPosition(); update(); return; }
    locationText.hidden = false;
    if (!navigator.geolocation) {
      setText(locationText, 'このブラウザーは現在地を利用できません。');
      return;
    }
    const generation = ++locationGeneration;
    setText(positionButton, '現在地の使用を停止');
    setText(locationText, '端末の現在地を取得中です。');
    watch = navigator.geolocation.watchPosition(sample => {
      if (generation !== locationGeneration) return;
      devicePosition = coordinates({ lat: sample.coords.latitude, lng: sample.coords.longitude });
      setText(locationText, '端末の現在地を地図に表示しています。');
      update();
    }, problem => {
      if (generation !== locationGeneration) return;
      stopPosition();
      locationText.hidden = false;
      setText(locationText, problem.code === 1 ? '現在地の利用許可が必要です。' : '現在地を取得できません。');
      update();
    }, { enableHighAccuracy: false, maximumAge: 5_000, timeout: 10_000 });
  });

  const resize = new ResizeObserver(() => { if (data) draw(canvas, data); });
  resize.observe(canvas);
  let animation = 0;
  function animate(now) {
    if (!endpoint && navigating && data && now - lastDraw >= 60) {
      lastDraw = now;
      draw(canvas, prepareDemo(Date.now()));
    }
    animation = requestAnimationFrame(animate);
  }
  let lastDraw = 0;
  const clock = setInterval(update, 1000);
  update();
  animation = requestAnimationFrame(animate);

  return () => {
    clearInterval(clock);
    cancelAnimationFrame(animation);
    stopPosition();
    const connection = source;
    source = null;
    connection?.close();
    resize.disconnect();
    root.remove();
  };
}
