import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackupParts, readBackupFile } from '../src/backup-file.ts';
import { blankEntry, mergeBackup } from '../src/journal.ts';

const entry = {
  ...blankEntry('2026-12-08'), id: 'fixture-1',
  title: 'Título fictício', body: 'Anotação inventada.',
};
const backup = JSON.stringify({ version: 1, entries: [entry] });

test('aceita backup UTF-8 com acento e BOM e rejeita byte corrompido em texto', async () => {
  assert.deepEqual(await readBackupFile(new Blob(['\uFEFF', backup])), [entry]);
  const corrupted = backup.replace(entry.body, 'MARCADOR');
  const [prefix, suffix] = corrupted.split('MARCADOR');
  await assert.rejects(readBackupFile(new Blob([prefix, Uint8Array.of(0xc3), suffix])), /UTF-8 válido/);
});

test('distingue falha de leitura e não lê arquivos acima do limite', async () => {
  const unreadable = {
    size: 5_000_000,
    async arrayBuffer(): Promise<ArrayBuffer> { throw new Error('fixture privada'); },
  };
  await assert.rejects(readBackupFile(unreadable), /^Error: Não foi possível ler o backup\.$/);
  let read = false;
  await assert.rejects(readBackupFile({
    size: 5_000_001,
    async arrayBuffer() { read = true; return new ArrayBuffer(0); },
  }), /limite de 5 MB/);
  assert.equal(read, false);
});

test('mantém a validação de versão do backup', async () => {
  await assert.rejects(readBackupFile(new Blob(['{"version":2,"entries":[]}'])), /versão 1/);
});

test('partes de um backup grande cabem no limite em bytes e restauram todos os registros', async () => {
  const largeEntries = Array.from({ length: 112 }, (_, i) => ({
    ...entry, id: 'lote-' + i, body: '界'.repeat(15_000),
  }));
  const parts = buildBackupParts(largeEntries);
  assert.equal(parts.length, 2);
  assert.ok(parts.every(part => new Blob([part]).size <= 5_000_000));
  const parsed = await Promise.all(parts.map(part => readBackupFile(new Blob([part]))));
  const restored = parsed.reduce(mergeBackup, []);
  assert.deepEqual(restored, largeEntries);
  assert.deepEqual(mergeBackup(restored, parsed[0]), largeEntries);
});

test('preserva o arquivo JSON formatado de um backup que cabe e aceita o limite exato', async () => {
  assert.deepEqual(buildBackupParts([entry]), [JSON.stringify({ version: 1, entries: [entry] }, null, 2)]);
  assert.deepEqual(await readBackupFile(new Blob(buildBackupParts([]))), []);

  const many = Array.from({ length: 111 }, (_, i) => ({
    ...entry, id: 'lote-' + i, body: 'a'.repeat(15_000),
  }));
  const asciiSize = new Blob([JSON.stringify({ version: 1, entries: many })]).size;
  const capacity = 5_000_000 - asciiSize;
  const extraPerEntry = Math.floor(capacity / (many.length * 2));
  let remaining = capacity - many.length * extraPerEntry * 2;
  for (const item of many) {
    item.body = '界'.repeat(extraPerEntry) + 'a'.repeat(15_000 - extraPerEntry);
    if (remaining > 0) {
      const size = Math.min(remaining, 15_000 - extraPerEntry);
      item.body = item.body.slice(0, -size) + 'é'.repeat(size);
      remaining -= size;
    }
  }
  assert.equal(remaining, 0);
  const [exact, ...overflow] = buildBackupParts(many);
  assert.equal(overflow.length, 0);
  assert.equal(new Blob([exact]).size, 5_000_000);
  assert.deepEqual(await readBackupFile(new Blob([exact])), many);
});
