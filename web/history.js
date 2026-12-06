const fields = {
  changed: '変更した内容',
  fixed: '修正した箇所',
  unchanged: '維持した箇所',
  todo: '今後の課題',
};
const stageLimit = 80;
const commentLimit = 1000;
const identifier = /^[a-zA-Z0-9-]{1,80}$/;
const formatDate = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tokyo',
});

export function validateDevelopmentChange(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError('コメントの形式が正しくありません。');
  }
  const { id, stage, createdAt, source, device } = record;
  if (typeof id !== 'string' || !identifier.test(id) ||
      typeof stage !== 'string' || !stage.trim() || stage.trim().length > stageLimit ||
      typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt)) ||
      !['ai', 'user'].includes(source) ||
      (device !== undefined && (typeof device !== 'string' || !identifier.test(device)))) {
    throw new TypeError('ステージ名と必須項目を確認してください。');
  }
  const comments = {};
  for (const [key, label] of Object.entries(fields)) {
    const value = record[key] ?? '';
    if (typeof value !== 'string' || value.trim().length > commentLimit) {
      throw new TypeError(label + 'は1000文字以内で入力してください。');
    }
    comments[key] = value.trim();
  }
  if (!Object.values(comments).some(Boolean)) {
    throw new TypeError('コメントを1つ以上入力してください。');
  }
  return {
    id, stage: stage.trim(), createdAt: new Date(createdAt).toISOString(), source,
    ...(device === undefined ? {} : { device }),
    ...comments,
  };
}

export function parseDevelopmentHistory(document) {
  if (document?.schemaVersion !== 1 || !Array.isArray(document.entries)) {
    throw new TypeError('変更履歴のファイル形式が正しくありません。');
  }
  const entries = document.entries.map(validateDevelopmentChange);
  if (new Set(entries.map(({ id }) => id)).size !== entries.length) {
    throw new TypeError('変更履歴に重複した識別子があります。');
  }
  return entries;
}

function prefix(deviceId) {
  return 'pexte:' + encodeURIComponent(deviceId) + ':development-history:';
}

function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), number =>
    number.toString(16).padStart(2, '0')).join('');
}

export function appendDevelopmentChange({ deviceId, storage = localStorage, ...entry }) {
  const record = validateDevelopmentChange({
    id: newId(),
    createdAt: new Date().toISOString(),
    source: 'ai',
    ...entry,
  });
  const key = prefix(deviceId) + record.id;
  if (storage.getItem(key) !== null) throw new Error('同じ識別子の履歴が既にあります。');
  storage.setItem(key, JSON.stringify(record));
  window.dispatchEvent(new Event('pexte-development-history'));
  return record;
}

function node(tag, content = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
}

function button(label, action, className = '') {
  const element = node('button', label, className);
  element.type = 'button';
  if (action) element.addEventListener('click', action);
  return element;
}

export function mountHistory(container, { deviceId, storage = localStorage }) {
  const localPrefix = prefix(deviceId);
  const lifetime = new AbortController();
  let authored = [];
  let editing = null;

  const section = node('section', '', 'pexte-history');
  const toolbar = node('div', '', 'pexte-history__toolbar');
  const add = button('コメントを追加', () => showForm(), 'pexte-history__primary');
  const status = node('p', '', 'pexte-history__status');
  status.setAttribute('role', 'status');
  toolbar.append(add, status);
  const form = node('form', '', 'pexte-history__form');
  form.hidden = true;
  const title = node('h2');
  const stage = node('input');
  stage.required = true;
  stage.maxLength = stageLimit;
  const stageLabel = node('label', 'ステージ・開発セクション');
  stageLabel.append(stage);
  const editors = {};
  form.append(title, stageLabel);
  for (const [key, text] of Object.entries(fields)) {
    const label = node('label', text);
    const editor = node('textarea');
    editor.rows = 2;
    editor.maxLength = commentLimit;
    label.append(editor);
    form.append(label);
    editors[key] = editor;
  }
  const actions = node('div', '', 'pexte-history__toolbar');
  const save = button('保存', undefined, 'pexte-history__primary');
  save.type = 'submit';
  const error = node('p', '', 'pexte-history__error');
  error.setAttribute('role', 'alert');
  actions.append(save, button('キャンセル', hideForm));
  form.append(actions, error);

  const recordList = node('div', '', 'pexte-history__records');
  section.append(toolbar, form, recordList);
  container.append(section);

  function showForm(record = null, stageName = '') {
    editing = record;
    title.textContent = record ? 'コメントを編集' : '新しいコメント';
    stage.value = record?.stage ?? stageName;
    for (const key of Object.keys(fields)) editors[key].value = record?.[key] ?? '';
    error.textContent = '';
    form.hidden = false;
    stage.focus();
  }

  function hideForm() {
    form.hidden = true;
    editing = null;
    add.focus();
  }

  function getLocalRecords() {
    const records = [];
    try {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(localPrefix)) continue;
        try {
          const record = validateDevelopmentChange(JSON.parse(storage.getItem(key)));
          if (key === localPrefix + record.id) records.push(record);
        } catch {
          // A malformed saved record must leave other comments visible.
        }
      }
    } catch {
      status.textContent = '端末に保存したコメントを読み込めませんでした。';
    }
    return records;
  }

  function showRecord(record, local) {
    const item = node('article', '', 'pexte-history__record');
    const header = node('header', '', 'pexte-history__toolbar');
    const label = record.source === 'ai' ? 'AI' : '端末のコメント';
    const info = node('span', label + ' · ' + formatDate.format(new Date(record.createdAt)));
    if (local && record.source === 'user') header.append(info, button('編集', () => showForm(record)));
    else header.append(info);
    const details = node('dl');
    for (const [key, labelText] of Object.entries(fields)) {
      if (!record[key]) continue;
      details.append(node('dt', labelText), node('dd', record[key]));
    }
    item.append(header, details);
    return item;
  }

  function renderRecords() {
    const groups = new Map();
    const local = getLocalRecords();
    const records = [
      ...authored.filter(({ device }) => !device || device.toUpperCase() === String(deviceId).toUpperCase())
        .map(record => ({ record, local: false })),
      ...local.map(record => ({ record, local: true })),
    ].sort((a, b) => b.record.createdAt.localeCompare(a.record.createdAt));
    for (const { record, local: isLocal } of records) {
      if (!groups.has(record.stage)) {
        const group = node('section', '', 'pexte-history__stage');
        const header = node('header', '', 'pexte-history__toolbar');
        const stageName = record.stage;
        const stageAdd = button('コメント', () => showForm(null, stageName));
        stageAdd.setAttribute('aria-label', stageName + 'にコメントを追加');
        header.append(node('h2', stageName), stageAdd);
        group.append(header);
        groups.set(stageName, group);
      }
      groups.get(record.stage).append(showRecord(record, isLocal));
    }
    recordList.replaceChildren(...groups.values());
    if (!recordList.firstChild) recordList.append(node('p', '履歴はまだありません。', 'pexte-history__status'));
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const record = validateDevelopmentChange({
        id: editing?.id ?? newId(),
        createdAt: editing?.createdAt ?? new Date().toISOString(),
        source: 'user',
        stage: stage.value,
        ...Object.fromEntries(Object.entries(editors).map(([key, editor]) => [key, editor.value])),
      });
      storage.setItem(localPrefix + record.id, JSON.stringify(record));
      hideForm();
      renderRecords();
      status.textContent = 'コメントを保存しました。';
    } catch (problem) {
      error.textContent = problem instanceof TypeError ? problem.message : 'コメントを保存できませんでした。';
    }
  });
  window.addEventListener('storage', event => {
    if (event.key === null || event.key?.startsWith(localPrefix)) renderRecords();
  }, { signal: lifetime.signal });
  window.addEventListener('pexte-development-history', renderRecords, { signal: lifetime.signal });
  renderRecords();
  status.textContent = 'AIの変更履歴を読み込み中…';
  fetch(new URL('./development-history.json', import.meta.url), { signal: lifetime.signal })
    .then(response => {
      if (!response.ok) throw new Error('History fetch failed');
      return response.json();
    })
    .then(data => {
      authored = parseDevelopmentHistory(data);
      if (status.textContent === 'AIの変更履歴を読み込み中…') status.textContent = '';
      renderRecords();
    })
    .catch(() => {
      if (!lifetime.signal.aborted && status.textContent === 'AIの変更履歴を読み込み中…') {
        status.textContent = 'AIの変更履歴を読み込めませんでした。';
      }
    });

  return () => {
    lifetime.abort();
    section.remove();
  };
}
