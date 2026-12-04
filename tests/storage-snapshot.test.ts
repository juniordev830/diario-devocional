import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveUnchangedSnapshot } from '../src/storage-snapshot.ts';

function memory(raw: string | null) {
  return {
    getItem: () => raw,
    setItem: (_key: string, value: string) => { raw = value; },
  };
}

test('persiste os registros quando a versão aberta ainda é a atual', () => {
  const store = memory(null);
  assert.equal(saveUnchangedSnapshot(store, 'journal', null, '[]'), true);
  assert.equal(saveUnchangedSnapshot(store, 'journal', '[]', '[1]'), true);
  assert.equal(store.getItem(), '[1]');
});

test('preserva a edição já salva quando outra aba usa a versão anterior', () => {
  const store = memory('[]');
  assert.equal(saveUnchangedSnapshot(store, 'journal', '[]', '[1]'), true);
  assert.equal(saveUnchangedSnapshot(store, 'journal', '[]', '[2]'), false);
  assert.equal(store.getItem(), '[1]');
});

test('restaurar dados ilegíveis não sobrescreve uma recuperação feita em outra aba', () => {
  const store = memory('ilegível');
  assert.equal(saveUnchangedSnapshot(store, 'journal', 'ilegível', '[1]'), true);
  assert.equal(saveUnchangedSnapshot(store, 'journal', 'ilegível', '[2]'), false);
  assert.equal(store.getItem(), '[1]');
});

test('não recria os dados se o armazenamento foi limpo em outra aba', () => {
  const store = memory(null);
  assert.equal(saveUnchangedSnapshot(store, 'journal', '[1]', '[1,2]'), false);
  assert.equal(store.getItem(), null);
});
