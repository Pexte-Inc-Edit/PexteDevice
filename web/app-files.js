export const appFileLimit = 256 * 1024;
const maxFiles = 12;
const extension = /\.html?$/i;
const encode = new TextEncoder();

function validFile(file) {
  return file && typeof file.id === 'string' && /^[\w-]{1,100}$/.test(file.id)
    && typeof file.name === 'string' && extension.test(file.name)
    && typeof file.html === 'string' && encode.encode(file.html).length <= appFileLimit;
}

export function createAppFiles(storage, deviceId) {
  const legacyKey = 'pexte:device:' + deviceId + ':app-files';
  const prefix = legacyKey + ':';

  function legacyRecords() {
    try {
      const records = JSON.parse(storage.getItem(legacyKey) ?? '[]');
      return Array.isArray(records) ? records.filter(validFile) : [];
    } catch {
      return [];
    }
  }

  function list() {
    const records = new Map(legacyRecords().map(file => [file.id, file]));
    for (const key of Object.keys(storage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const file = JSON.parse(storage.getItem(key));
        if (validFile(file) && key === prefix + file.id) records.set(file.id, file);
      } catch {
        // A bad item need not affect other files.
      }
    }
    return [...records.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  function write(action) {
    return navigator.locks ? navigator.locks.request(legacyKey, action) : Promise.resolve().then(action);
  }

  return {
    list,
    async add(name, html) {
      const cleaned = name.trim();
      if (!cleaned || cleaned.length > 100 || /[/\\\x00-\x1f]/.test(cleaned)) {
        throw Error('100文字以内のファイル名を入力してください。');
      }
      if (encode.encode(html).length > appFileLimit) throw Error('各アプリファイルは256 KBまでです。');
      return write(() => {
        if (list().length >= maxFiles) throw Error('保存できるアプリファイルは12個までです。');
        const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('');
        const file = { id, name: extension.test(cleaned) ? cleaned : cleaned + '.html', html, createdAt: new Date().toISOString() };
        storage.setItem(prefix + id, JSON.stringify(file));
        return file;
      });
    },
    remove(id) {
      return write(() => {
        const legacy = legacyRecords();
        if (legacy.some(file => file.id === id)) storage.setItem(legacyKey, JSON.stringify(legacy.filter(file => file.id !== id)));
        storage.removeItem(prefix + id);
      });
    }
  };
}

export function createAppFrame(file, nonce) {
  const frame = document.createElement('iframe');
  frame.title = file.name;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'";
  const pulse = '(()=>{let last=-Infinity;function frame(t){if(t-last>=250){last=t;parent.postMessage({type:"pexte-app-frame",nonce:' +
    JSON.stringify(nonce) + '},"*")}requestAnimationFrame(frame)}requestAnimationFrame(frame)})()';
  frame.srcdoc = '<!doctype html><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>html{overflow-wrap:anywhere}body{margin:12px;font:16px system-ui}img,video,canvas{max-width:100%;height:auto}</style>' +
    '<script>' + pulse + '</script>' + file.html.replace(/^\s*<!doctype html\s*>/i, '');
  return frame;
}
