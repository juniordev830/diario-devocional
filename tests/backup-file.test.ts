import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBackupFile } from '../src/backup-file.ts';
import { blankEntry } from '../src/journal.ts';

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
