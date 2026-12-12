// PextePhone クラウド変数サーバー v2（今の pextephone-cloud と互換）
// 今の Worker（2026-11-26 版）と同じ形（ROOMS バインディング・CloudRoom・vars テーブル）のまま、守りを足した版。
// 端末側（.pmp・パッケージ）は何も変えずに動く。
// 足したもの:
//  1. Origin の確認（ブラウザから知らないサイト経由でつながれるのを断る）
//  2. 同じ IP からの同時接続を MAX_PER_IP まで
//  3. 全体の上限を 5000 → 1500 に下げる（料金の天井を低くする）
//  4. 何も送ってこない接続を IDLE_MS で切る
//  5. 大事な変数（アップデート・プロダクトキーなど）は、管理キーを持つ接続だけが書ける
//     → env.ADMIN_KEY を `wrangler secret put ADMIN_KEY` で登録したときだけ有効。未登録なら今と同じ動き。
//        キーは公開する HTML や GitHub には絶対に置かない。
//  6. ☁ ストア一覧 も管理キーを持つ接続だけが書ける（5と同じく ADMIN_KEY 登録後に有効）
//  7. ☁ 端末レポート・☁ 通信ログ・☁ データ通信利用者 は、端末から書けるが、ほかの端末には配らない
//     （管理キーを持つ接続にだけ届く。ADMIN_KEY の登録に関係なく常に有効）
//  8. RELAY_MODE（変数）: 電話・メッセージ（☁ 受信・☁ 音声データ・☁ メッセージ送信）の中継
//     "off" にすると中継を止める。未設定か "broadcast" なら今と同じ動き。
//     "number": 端末番号（☁ 端末登録 → ☁ 端末番号）を持つ端末どうしは宛先の番号にだけ届け、送信元を確かめる。
//               番号を持たない古い版は、古い版どうしでだけ今までどおり中継。電話・メッセージは保存しない。
//     "strict": number と同じだが、番号を持たない古い版の電話・メッセージは捨てる。
//     "direct"（試験用）: ☁ メッセージ送信 だけ、宛先の IP の端末にだけ届け、送信元の IP が本物か確かめる。
//  9. HTTP の API（下の「HTTP の入口」）
//     GET  /update/manifest?channel=normal|beta|major  署名付きのアップデート情報（端末向け）
//     POST /key/check        プロダクトキーの照合（キーは配らず、合っているかだけ返す。1分に5回まで）
//     POST /admin/manifest   アップデート情報の登録（管理キー）
//     POST /admin/set        変数を書く（管理キー）
//     POST /admin/reset      変数を消す・初期値に戻す（管理キー）
//     GET  /admin/snapshots  毎日の写しの一覧（管理キー）
//     POST /admin/restore    写しの日に戻す（管理キー）
//     GET  /admin/stats      接続数など（管理キー）
//     管理キーは「Authorization: Bearer <ADMIN_KEY>」で送る。

const MAX_VALUE = 100000;
const MAX_VARS = 300;
const MAX_MSG_PER_SEC = 20;
const MAX_CONN = 1500;
const MAX_PER_IP = 8;
const IDLE_MS = 10 * 60 * 1000;
const ALLOWED_PROJECTS = /^pextephone/i;
// パッケージ版を file:// で開くと Origin は "null"。必要なら ALLOWED_ORIGINS（カンマ区切り）で上書きできる
const DEFAULT_ORIGINS = 'null,file://,https://studio.penguinmod.com,https://penguinmod.com,https://turbowarp.org,https://packager.turbowarp.org';

// 管理キーを持つ接続だけが書ける変数（名前に含まれる文字で判定）
const PROTECTED = [/アップデート/, /プロダクトキー/, /ダウングレード/, /対応な/, /通信業者/, /キャリア/, /データ通信強度/, /データ通信の回線/, /データ通信のコード/, /通信データ/, /ストア一覧/, /緊急地震速報/];
const isProtected = (name) => PROTECTED.some((r) => r.test(name)) && name !== '☁ 適用回数(クラウド)';
// 端末から書けるが、管理キーを持つ接続にしか配らない変数（個人情報・診断が入るもの）
const ADMIN_READ = [/端末レポート/, /通信ログ/, /データ通信利用者/];
const isAdminRead = (name) => ADMIN_READ.some((r) => r.test(name));
// 端末が「入力と比べる」ための秘密の値。管理キーの接続にだけ配る。端末は POST /check で正しいかだけを聞く
const SECRET_READ = [/^☁ データ通信のコード\(/, /^☁ ダウングレード認証\(/, /プロダクトキー/];
const isSecretRead = (name) => SECRET_READ.some((r) => r.test(name));
const isHidden = (name) => isAdminRead(name) || isSecretRead(name);
const CHECK_NAMES = { datacode: '☁ データ通信のコード(クラウド)', downgrade: '☁ ダウングレード認証(クラウド)' };
const MAIN_PROJECT = 'pextephone-@mineos.sb3';
// 電話・メッセージの中継（RELAY_MODE=off で止める）
const RELAY = [/^☁ 受信\(/, /^☁ 音声データ\(/, /^☁ メッセージ送信\(/];
const isRelay = (name) => RELAY.some((r) => r.test(name));
// 端末番号（RELAY_MODE=number / strict）
//  端末は「☁ 端末登録(クラウド)」に、端末の中だけで作った30桁の秘密の数字（後ろに何桁か足してよい）を書く。
//  サーバーは秘密から番号（0183 + 7桁）を決め、その接続にだけ「☁ 端末番号(クラウド)」で返す。番号は IP ではない。
//  秘密は保存も中継もしない。同じ秘密なら、どの回線からでも同じ番号になる。
const REG_NAME = '☁ 端末登録(クラウド)';
const NUM_NAME = '☁ 端末番号(クラウド)';
const SECRET_LEN = 30;
const MAX_SECRETS_PER_CONN = 2;

// 管理キーの比較（長さ以外の違いで時間が変わらないように）
function sameKey(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(request, env) {
    if (request.headers.get('Upgrade') !== 'websocket') return httpEntry(request, env);
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim());
    if (!allowed.includes(origin)) return new Response('forbidden', { status: 403 });
    const url = new URL(request.url);
    const admin = !!env.ADMIN_KEY && sameKey(url.searchParams.get('k'), env.ADMIN_KEY);
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const headers = new Headers(request.headers);
    headers.set('X-Pexte-Admin', admin ? '1' : '0');
    headers.set('X-Pexte-Ip', ip);
    headers.set('X-Pexte-Lock', env.ADMIN_KEY ? '1' : '0');
    try {
      return await env.ROOMS.get(env.ROOMS.idFromName('main')).fetch(new Request(request, { headers }));
    } catch (e) {
      return new Response('temporarily unavailable', { status: 503, headers: { 'Retry-After': '120' } });
    }
  }
};

// ---- HTTP の入口 ----
const room = (env) => env.ROOMS.get(env.ROOMS.idFromName('main'));
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });

async function httpEntry(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  }
  const fwd = async (extra, maxBytes) => {
    const body = request.method === 'POST' ? await request.text() : undefined;
    if (body && new TextEncoder().encode(body).byteLength > maxBytes) return json({ error: 'too large' }, 413);
    const h = new Headers();
    h.set('Content-Type', 'application/json');
    h.set('X-Pexte-Ip', request.headers.get('CF-Connecting-IP') || '');
    for (const [k, v] of Object.entries(extra || {})) h.set(k, v);
    return room(env).fetch(new Request(url.toString(), { method: request.method, headers: h, body }));
  };
  try {
    if (path === '/health') return await fwd({}, 0);
    if (path === '/update/manifest' && request.method === 'GET') return await fwd({}, 0);
    if (path === '/key/check' && request.method === 'POST') return await fwd({}, 1024);
    if (path === '/check' && request.method === 'POST') return await fwd({}, 1024);
    if (path.startsWith('/admin/')) {
      const auth = request.headers.get('Authorization') || '';
      if (!env.ADMIN_KEY || !sameKey(auth.startsWith('Bearer ') ? auth.slice(7) : '', env.ADMIN_KEY)) return json({ error: 'unauthorized' }, 401);
      return await fwd({ 'X-Pexte-Admin': '1' }, 200000);
    }
  } catch (e) {
    // 無料枠の上限など。時間をおいて再試行
    return json({ error: 'temporarily unavailable', detail: path === '/health' ? String(e && e.message || e).slice(0, 200) : undefined }, 503);
  }
  return new Response('PextePhone cloud server', { status: 200 });
}

// 数値化（Numerical Encoding V2）を文字に戻す。1〜8 以外の文字があれば ''。
function decodeNum(str) {
  str = String(str || '');
  if (!/^[1-8]*$/.test(str)) return '';
  const v = Array.from(str, (c) => c.charCodeAt(0) - 49);
  const n = Math.floor((v.length * 3) / 8);
  const out = new Uint8Array(n);
  let p = 0, i = 0;
  for (; i + 8 <= v.length; i += 8) {
    const [a, b, c, d, e, f, g, h] = v.slice(i, i + 8);
    out[p++] = (a << 5) | (b << 2) | (c >> 1);
    out[p++] = ((c & 1) << 7) | (d << 4) | (e << 1) | (f >> 2);
    out[p++] = ((f & 3) << 6) | (g << 3) | h;
  }
  if (n - p >= 1) out[p++] = (v[i] << 5) | (v[i + 1] << 2) | (v[i + 2] >> 1);
  if (n - p >= 1) out[p++] = ((v[i + 2] & 1) << 7) | (v[i + 3] << 4) | (v[i + 4] << 1) | (v[i + 5] >> 2);
  return new TextDecoder().decode(out);
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha256hex = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const validValue = (value) => value.length <= MAX_VALUE && /^-?[0-9.e+]*$/i.test(value);
const validName = (name) => name.startsWith('☁ ') && name.length <= 200;
const SNAP_DAYS = 7;
// 秘密 → 番号（0183 + 7桁）。NUMBER_PEPPER（シークレット）を混ぜるので、外で総当たりして他人の番号を作れない
async function deviceNumber(secret, env) {
  const pepper = String(env.NUMBER_PEPPER || '');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('pexte-number:' + pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(secret)));
  let n = 0;
  for (let i = 0; i < 6; i++) n = n * 256 + mac[i];
  return '0183' + String(n % 10000000).padStart(7, '0');
}

export class CloudRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env || {};
    this.sql = state.storage.sql;
    this.initError = '';
    this.extraReady = false;
    // 起動で失敗すると全部の接続が止まるので、ここでは例外を外に出さない
    try {
      this.sql.exec('CREATE TABLE IF NOT EXISTS vars (project TEXT, name TEXT, value TEXT, PRIMARY KEY (project, name))');
    } catch (e) {
      this.initError = String(e && e.message || e).slice(0, 200);
    }
  }
  // 新しい機能（署名・キー照合・写し）用の表は、使うときに作る
  ensureExtra() {
    if (this.extraReady) return true;
    try {
      this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS snaps (day TEXT, project TEXT, name TEXT, value TEXT, PRIMARY KEY (day, project, name))');
      this.sql.exec('CREATE TABLE IF NOT EXISTS tries (ip TEXT PRIMARY KEY, minute INTEGER, n INTEGER)');
      this.extraReady = true;
    } catch (e) {
      this.initError = String(e && e.message || e).slice(0, 200);
    }
    return this.extraReady;
  }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return this.http(request);
    const [client, server] = Object.values(new WebSocketPair());
    const ip = request.headers.get('X-Pexte-Ip') || '';
    const all = this.state.getWebSockets();
    const sameIp = ip ? all.filter((w) => { const a = w.deserializeAttachment(); return a && a.ip === ip; }).length : 0;
    if (all.length >= MAX_CONN || sameIp >= MAX_PER_IP) { server.accept(); server.close(4003, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ p: '', t: 0, n: 0, ip, a: request.headers.get('X-Pexte-Admin') === '1', l: request.headers.get('X-Pexte-Lock') === '1', last: Date.now() });
    if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(Date.now() + 60000);
    return new Response(null, { status: 101, webSocket: client });
  }
  async alarm() {
    const now = Date.now();
    try { if (this.ensureExtra()) this.snapshot(now); } catch (e) { /* 写しに失敗しても接続の管理は続ける */ }
    const list = this.state.getWebSockets();
    for (const w of list) { const a = w.deserializeAttachment(); if (a && now - (a.last || 0) > IDLE_MS) { try { w.close(4000, 'idle'); } catch (e) { /* 切れた */ } } }
    if (this.state.getWebSockets().length) await this.state.storage.setAlarm(now + 60000);
  }
  async webSocketMessage(ws, data) {
    const att = ws.deserializeAttachment() || { p: '', t: 0, n: 0 };
    const now = Date.now();
    att.last = now;
    if (now - att.t > 1000) { att.t = now; att.n = 0; }
    for (const line of String(data).split('\n')) {
      if (!line) continue;
      if (++att.n > MAX_MSG_PER_SEC) { ws.close(4004, 'too fast'); return; }
      let m; try { m = JSON.parse(line); } catch (e) { continue; }
      if (m.method === 'handshake') {
        const pid = String(m.project_id || '');
        if (!ALLOWED_PROJECTS.test(pid) || pid.length > 100) { ws.close(4002, 'project not allowed'); return; }
        att.p = pid;
        let rows = [];
        try { rows = this.sql.exec('SELECT name, value FROM vars WHERE project = ?', pid).toArray().filter((r) => (att.a || !isHidden(r.name)) &&!(isRelay(r.name) && /^(number|strict)$/.test(String(this.env.RELAY_MODE || '')))); } catch (e) { /* 読めなくても接続は続ける */ }
        if (rows.length) ws.send(rows.map((r) => JSON.stringify({ method: 'set', name: r.name, value: r.value })).join('\n'));
      } else if (m.method === 'set' && att.p) {
        const name = String(m.name || ''), value = String(m.value ?? '');
        if (!name.startsWith('☁ ') || name.length > 200) continue;
        if (value.length > MAX_VALUE || !/^-?[0-9.e+]*$/i.test(value)) continue;
        if (att.l && !att.a && isProtected(name)) continue; // 管理キーなしでは大事な変数を書けない
        const mode = String(this.env.RELAY_MODE || 'broadcast');
        if (name === NUM_NAME) continue; // 番号はサーバーだけが配る
        if (name === REG_NAME) { if (await this.register(ws, att, value) === 'close') return; continue; } // 秘密は保存も中継もしない
        if (isRelay(name) && mode === 'off') continue; // 中継を止めている
        if (isRelay(name) && (mode === 'number' || mode === 'strict')) { this.routeByNumber(ws, att, name, value, mode); continue; }
        if (mode === 'direct' && /^☁ メッセージ送信\(/.test(name)) { this.directMessage(ws, att, name, value); continue; }
        const adminOnly = isHidden(name);
        try {
          const exists = this.sql.exec('SELECT 1 FROM vars WHERE project = ? AND name = ?', att.p, name).toArray().length > 0;
          if (!exists && this.sql.exec('SELECT COUNT(*) AS c FROM vars WHERE project = ?', att.p).one().c >= MAX_VARS) continue;
          this.sql.exec('INSERT INTO vars (project, name, value) VALUES (?, ?, ?) ON CONFLICT(project, name) DO UPDATE SET value = excluded.value', att.p, name, value);
        } catch (e) {
          // 無料枠の書き込み上限などで保存できなくても、中継だけは続ける（端末を止めない）
        }
        const out = JSON.stringify({ method: 'set', name, value });
        for (const other of this.state.getWebSockets()) {
          if (other === ws) continue;
          const oa = other.deserializeAttachment();
          if (oa && oa.p === att.p && (!adminOnly || oa.a)) { try { other.send(out); } catch (e) { /* 切れた */ } }
        }
      }
    }
    ws.serializeAttachment(att);
  }
  // ---- 端末番号の登録 ----
  async register(ws, att, value) {
    if (!/^[1-9][0-9]*$/.test(value) || value.length < SECRET_LEN || value.length > SECRET_LEN + 20) return;
    const secret = value.slice(0, SECRET_LEN);
    const tag = (await sha256hex('tag:' + secret)).slice(0, 16);
    att.secrets = att.secrets || [];
    if (!att.secrets.includes(tag)) {
      // 1つの接続で何通りも試して、ほかの人の番号を探すのを防ぐ
      if (att.secrets.length >= MAX_SECRETS_PER_CONN) { ws.close(4005, 'too many registrations'); return 'close'; }
      att.secrets.push(tag);
    }
    const num = await deviceNumber(secret, this.env);
    if (att.num !== num) { att.num = num; att.peer = ''; }
    try { ws.send(JSON.stringify({ method: 'set', name: NUM_NAME, value: num })); } catch (e) { /* 切れた */ }
  }

  // ---- 番号で宛先だけに届ける（RELAY_MODE=number / strict） ----
  //  ☁ 受信:        「<相手> to <自分>」/ 応答「[!]<相手> to <自分>」（相手側が書く）/ 切る "0"
  //  ☁ 音声データ:   「<録音>|<相手>」/ 切る "0"
  //  ☁ メッセージ送信:「(<宛先>)<本文>[<自分>]」
  //  中身は数値化（Numerical Encoding V2）された文字。運営者（管理キーの接続）にも配らない。保存もしない。
  routeByNumber(ws, att, name, value, mode) {
    if (!att.num) {
      // 番号を持たない古い版: number では古い版どうしだけで今までどおり中継、strict では捨てる
      if (mode === 'strict') return;
      return this.sendTo(ws, att, name, value, (oa) => !oa.num && !oa.a);
    }
    if (value === '0') { // 切る
      if (att.peer && !/^☁ メッセージ送信\(/.test(name)) { const peer = att.peer; this.sendTo(ws, att, name, value, (oa) => oa.num === peer); }
      if (/^☁ 受信\(/.test(name)) att.peer = '';
      return;
    }
    const text = decodeNum(value);
    if (!text) return;
    let to = '';
    if (/^☁ メッセージ送信\(/.test(name)) {
      const m = /^\(([0-9]{1,20})\)[\s\S]*\[([0-9]{1,20})\]$/.exec(text);
      if (!m || m[2] !== att.num) return; // 送信元の名乗りかえ
      to = m[1];
    } else if (/^☁ 受信\(/.test(name)) {
      const answer = text.startsWith('[!]');
      const m = /^([0-9]{1,20}) to ([0-9]{1,20})$/.exec(answer ? text.slice(3) : text);
      if (!m) return;
      const callee = m[1], caller = m[2];
      if (answer ? callee !== att.num : caller !== att.num) return; // 名乗りかえ
      to = answer ? caller : callee;
      att.peer = to;
    } else { // 音声データ
      const i = text.lastIndexOf('|');
      if (i < 0) return;
      to = text.slice(i + 1);
      if (!/^[0-9]{1,20}$/.test(to) || (att.peer && to !== att.peer)) return; // 通話の相手にだけ
    }
    if (!to || to === att.num) return;
    this.sendTo(ws, att, name, value, (oa) => oa.num === to);
  }

  sendTo(ws, att, name, value, pick) {
    const out = JSON.stringify({ method: 'set', name, value });
    for (const other of this.state.getWebSockets()) {
      if (other === ws) continue;
      const oa = other.deserializeAttachment();
      if (oa && oa.p === att.p && pick(oa)) { try { other.send(out); } catch (e) { /* 切れた */ } }
    }
  }

  // ---- 宛先だけに届ける（RELAY_MODE=direct、試験用） ----
  // 中身は「(宛先の番号)本文[送信元の番号]」を数値化したもの。今の番号は ipify で取った IP アドレス。
  directMessage(ws, att, name, value) {
    const text = decodeNum(value);
    const m = /^\(([^()]{1,64})\)[\s\S]*\[([^\[\]]{1,64})\]$/.exec(text);
    if (!m) return;
    const to = m[1].trim(), from = m[2].trim();
    if (att.ip && from !== att.ip) return; // 送信元を名乗りかえている
    const out = JSON.stringify({ method: 'set', name, value });
    for (const other of this.state.getWebSockets()) {
      if (other === ws) continue;
      const oa = other.deserializeAttachment();
      if (oa && oa.p === att.p && (oa.ip === to || oa.a)) { try { other.send(out); } catch (e) { /* 切れた */ } }
    }
  }

  // ---- 毎日の写し（UTC の日付ごと、7日分） ----
  snapshot(now) {
    const day = new Date(now).toISOString().slice(0, 10);
    if (this.sql.exec('SELECT 1 FROM snaps WHERE day = ? LIMIT 1', day).toArray().length) return;
    // 個人情報・診断の変数（端末レポートなど）は写さない
    for (const r of this.sql.exec('SELECT project, name, value FROM vars').toArray()) {
      if (isAdminRead(r.name)) continue;
      this.sql.exec('INSERT OR REPLACE INTO snaps (day, project, name, value) VALUES (?, ?, ?, ?)', day, r.project, r.name, r.value);
    }
    const cutoff = new Date(now - SNAP_DAYS * 86400000).toISOString().slice(0, 10);
    this.sql.exec('DELETE FROM snaps WHERE day < ?', cutoff);
  }

  broadcastSet(project, name, value) {
    const out = JSON.stringify({ method: 'set', name, value });
    for (const other of this.state.getWebSockets()) {
      const oa = other.deserializeAttachment();
      if (oa && oa.p === project && (!isHidden(name) || oa.a)) { try { other.send(out); } catch (e) { /* 切れた */ } }
    }
  }

  // ---- HTTP ----
  async http(request) {
    try {
      return await this.httpInner(request);
    } catch (e) {
      return json({ error: 'temporarily unavailable' }, 503);
    }
  }

  async httpInner(request) {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      const extra = this.ensureExtra();
      let sqlOk = true;
      try { this.sql.exec('SELECT COUNT(*) AS c FROM vars').one(); } catch (e) { sqlOk = false; }
      return json({ ok: sqlOk && extra && !this.initError, sqlOk, extraTables: extra, error: this.initError || undefined, sockets: this.state.getWebSockets().length, relayMode: String(this.env.RELAY_MODE || 'broadcast'), numberPepper: !!this.env.NUMBER_PEPPER });
    }
    if (!this.ensureExtra()) return json({ error: 'temporarily unavailable' }, 503);
    const path = url.pathname;
    const admin = request.headers.get('X-Pexte-Admin') === '1';
    let body = {};
    if (request.method === 'POST') { try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400); } }
    if (!body || typeof body !== 'object') body = {};

    if (path === '/update/manifest') return this.manifest(url.searchParams.get('channel') || 'normal');
    if (path === '/key/check') return this.keyCheck(request.headers.get('X-Pexte-Ip') || '', body);
    if (path === '/check') return this.secretCheck(request.headers.get('X-Pexte-Ip') || '', body);
    if (!admin) return json({ error: 'unauthorized' }, 401);

    const project = String(body.project || url.searchParams.get('project') || 'pextephone-@mineos.sb3');
    if (!ALLOWED_PROJECTS.test(project) || project.length > 100) return json({ error: 'bad project' }, 400);

    if (path === '/admin/manifest') return this.saveManifest(body);

    if (path === '/admin/set') {
      const name = String(body.name || ''), value = String(body.value ?? '');
      if (!validName(name) || !validValue(value)) return json({ error: 'bad name or value' }, 400);
      this.sql.exec('INSERT INTO vars (project, name, value) VALUES (?, ?, ?) ON CONFLICT(project, name) DO UPDATE SET value = excluded.value', project, name, value);
      this.broadcastSet(project, name, value);
      return json({ ok: true });
    }

    if (path === '/admin/reset') {
      // only: 戻す変数の名前の一覧（無ければ全部）。defaults: { 名前: 値 }（無い変数は消して "0" を配る）
      const only = Array.isArray(body.only) ? body.only.map(String) : null;
      const defaults = body.defaults && typeof body.defaults === 'object' ? body.defaults : {};
      const rows = this.sql.exec('SELECT name FROM vars WHERE project = ?', project).toArray();
      let n = 0;
      for (const { name } of rows) {
        if (only && !only.includes(name)) continue;
        if (Object.prototype.hasOwnProperty.call(defaults, name) && validValue(String(defaults[name]))) {
          this.sql.exec('UPDATE vars SET value = ? WHERE project = ? AND name = ?', String(defaults[name]), project, name);
          this.broadcastSet(project, name, String(defaults[name]));
        } else {
          this.sql.exec('DELETE FROM vars WHERE project = ? AND name = ?', project, name);
          this.broadcastSet(project, name, '0');
        }
        n++;
      }
      return json({ ok: true, changed: n });
    }

    if (path === '/admin/snapshots') {
      return json({ days: this.sql.exec('SELECT day, COUNT(*) AS vars FROM snaps WHERE project = ? GROUP BY day ORDER BY day DESC', project).toArray() });
    }

    if (path === '/admin/restore') {
      const day = String(body.day || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return json({ error: 'bad day' }, 400);
      const rows = this.sql.exec('SELECT name, value FROM snaps WHERE day = ? AND project = ?', day, project).toArray();
      if (!rows.length) return json({ error: 'no snapshot' }, 404);
      this.snapshot(Date.now()); // 戻す前の今日の写しが無ければ取っておく
      this.sql.exec('DELETE FROM vars WHERE project = ?', project);
      for (const r of rows) {
        this.sql.exec('INSERT INTO vars (project, name, value) VALUES (?, ?, ?)', project, r.name, r.value);
        this.broadcastSet(project, r.name, r.value);
      }
      return json({ ok: true, restored: rows.length });
    }

    if (path === '/admin/stats') {
      const projects = this.sql.exec('SELECT project, COUNT(*) AS vars FROM vars GROUP BY project').toArray();
      return json({ sockets: this.state.getWebSockets().length, projects });
    }
    return json({ error: 'not found' }, 404);
  }

  // アップデート情報: URL は https で UPDATE_HOSTS のホストだけ。期限付き。
  saveManifest(body) {
    const { channel, url, version, build, sha256, expiresDays } = body;
    if (!/^(normal|beta|major)$/.test(String(channel || ''))) return json({ error: 'bad channel' }, 400);
    let u;
    try { u = new URL(String(url)); } catch (e) { return json({ error: 'bad url' }, 400); }
    const hosts = String(this.env.UPDATE_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean);
    if (u.protocol !== 'https:' || !hosts.includes(u.hostname)) return json({ error: 'host not allowed (UPDATE_HOSTS)' }, 400);
    if (!/^[0-9]+(\.[0-9]+){1,3}$/.test(String(version || '')) || !/^[0-9]{8}$/.test(String(build || ''))) return json({ error: 'bad version or build' }, 400);
    if (sha256 !== undefined && sha256 !== '' && !/^[0-9a-f]{64}$/.test(String(sha256))) return json({ error: 'bad sha256' }, 400);
    const days = Math.min(Math.max(Number(expiresDays) || 30, 1), 365);
    const payload = JSON.stringify({ channel, url: u.href, version: String(version), build: String(build), sha256: sha256 || '', issuedAt: Date.now(), expiresAt: Date.now() + days * 86400000 });
    this.sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', 'manifest:' + channel, payload);
    return json({ ok: true, payload });
  }

  async manifest(channel) {
    if (!/^(normal|beta|major)$/.test(channel)) return json({ error: 'bad channel' }, 400);
    const row = this.sql.exec('SELECT v FROM kv WHERE k = ?', 'manifest:' + channel).toArray()[0];
    if (!row) return json({ error: 'no manifest' }, 404);
    if (!this.env.UPDATE_SIGNING_KEY) return json({ error: 'signing key not set' }, 503);
    const key = await crypto.subtle.importKey('pkcs8', fromB64(this.env.UPDATE_SIGNING_KEY), { name: 'Ed25519' }, false, ['sign']);
    const sig = await crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(row.v));
    return json({ payload: row.v, sig: b64(sig) });
  }

  // プロダクトキー: PRODUCT_KEYS（シークレット）に {"1":["SHA-256の16進",...],"2":[...],"3":[...]} を入れておく
  // IP ごとに1分5回まで（/key/check と /check で共通）
  tooMany(ip) {
    const minute = Math.floor(Date.now() / 60000);
    const t = this.sql.exec('SELECT minute, n FROM tries WHERE ip = ?', ip).toArray()[0];
    const n = t && t.minute === minute ? t.n + 1 : 1;
    this.sql.exec('INSERT INTO tries (ip, minute, n) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET minute = excluded.minute, n = excluded.n', ip, minute, n);
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM tries WHERE minute < ?', minute - 60);
    return n > 5;
  }

  // 端末の入力を、保存してある秘密の値と比べる。返すのは {ok} だけ（値は返さない）
  //  kind: datacode（データ通信のコード）/ downgrade（「|DG機種@シリアル@版@ビルドDG|」が許可の一覧にあるか）
  secretCheck(ip, body) {
    if (this.tooMany(ip)) return json({ error: 'too many tries' }, 429);
    const kind = String(body.kind || ''), value = String(body.value ?? '').trim();
    const project = String(body.project || MAIN_PROJECT);
    if (!ALLOWED_PROJECTS.test(project) || project.length > 100) return json({ ok: false });
    if (!Object.prototype.hasOwnProperty.call(CHECK_NAMES, kind) || !value || value.length > 300) return json({ ok: false });
    const row = this.sql.exec('SELECT value FROM vars WHERE project = ? AND name = ?', project, CHECK_NAMES[kind]).toArray()[0];
    const stored = row ? String(row.value) : '';
    if (!stored || stored === '0') return json({ ok: false });
    if (kind === 'datacode') {
      // そのままの数字か、数値化された文字のどちらでも合う
      const dec = decodeNum(stored);
      const a = sameKey(value, stored), b = !!dec && sameKey(value, dec);
      return json({ ok: a || b });
    }
    if (!/^\|DG[^|]{1,250}DG\|$/.test(value)) return json({ ok: false });
    const list = (decodeNum(stored) || '').match(/\|DG[^|]{1,250}?DG\|/g) || [];
    let ok = false;
    for (const e of list) ok = sameKey(e, value) || ok;
    return json({ ok });
  }

  async keyCheck(ip, body) {
    if (this.tooMany(ip)) return json({ error: 'too many tries' }, 429);
    const level = String(body.level || ''), key = String(body.key || '').trim();
    if (!/^[123]$/.test(level) || !key || key.length > 100) return json({ ok: false });
    let table = {};
    try { table = JSON.parse(this.env.PRODUCT_KEYS || '{}'); } catch (e) { return json({ error: 'server not configured' }, 503); }
    const list = Array.isArray(table[level]) ? table[level] : [];
    const h = await sha256hex(key);
    return json({ ok: list.some((x) => sameKey(String(x).toLowerCase(), h)) });
  }

  async webSocketClose(ws) { try { ws.close(); } catch (e) { /* なし */ } }
}
