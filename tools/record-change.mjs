import { randomUUID } from 'node:crypto';
import { open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { parseDevelopmentHistory, validateDevelopmentChange } from '../web/history.js';

const historyFile = new URL('../web/development-history.json', import.meta.url);
const lockFile = new URL('../web/.development-history.lock', import.meta.url);

async function acquireLock() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      return await open(lockFile, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await wait(100);
    }
  }
  throw new Error('別の処理が変更履歴を書き込んでいます。');
}

async function readRecords() {
  try {
    return parseDevelopmentHistory(JSON.parse(await readFile(historyFile, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function storeRecord(record) {
  const lock = await acquireLock();
  const temporary = new URL('../web/.development-history-' + record.id + '.tmp', import.meta.url);
  try {
    const entries = await readRecords();
    entries.push(record);
    await writeFile(temporary, JSON.stringify({ schemaVersion: 1, entries }, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, historyFile);
  } finally {
    await lock.close();
    await Promise.all([rm(lockFile, { force: true }), rm(temporary, { force: true })]);
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      stage: { type: 'string' },
      changed: { type: 'string' },
      fixed: { type: 'string' },
      unchanged: { type: 'string' },
      todo: { type: 'string' },
      device: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('node tools/record-change.mjs --stage "開発セクション" [--changed "変更"] [--fixed "修正"] [--unchanged "維持"] [--todo "課題"] [--device A]');
    return;
  }
  if (values.device !== undefined) {
    values.device = values.device.toUpperCase();
    if (!['A', 'B', 'C'].includes(values.device)) throw new Error('機種は A、B、C のいずれかを指定してください。');
  }
  const record = validateDevelopmentChange({
    id: randomUUID(),
    source: 'ai',
    createdAt: new Date().toISOString(),
    ...values,
  });
  await storeRecord(record);
  console.log('開発履歴を記録しました。 ' + record.id);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
