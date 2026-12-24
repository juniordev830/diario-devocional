import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankEntry, cleanThemes, collectThemes, filterEntries, isDate, mergeBackup, previewBackup, parseBackup, parseStoredEntries, resolveThemeFilter, toPassagesMarkdown, toMarkdown } from '../src/journal.ts';

const entry = { ...blankEntry('2026-11-14'), id: 'estudo-1', title: 'Oração', body: 'Crescer em comunidade.', passage: 'Atos 2', themes: ['Comunhão'], favorite: true };
const wrap = (entries: unknown[]) => JSON.stringify({ version: 1, entries });

test('busca ignora acentos e combina filtros de tema, data e favoritos', () => {
  assert.deepEqual(filterEntries([entry], 'oracao comunidade', 'comunhao', '2026-11-14', true), [entry]);
  assert.equal(filterEntries([entry], '', '', '2026-11-13').length, 0);
  assert.equal(filterEntries([{ ...entry, favorite: false }], '', '', '', true).length, 0);
});
test('temas são limpos e deduplicados', () => assert.deepEqual(cleanThemes(' Comunhão, , comunhao, Fé '), ['Comunhão', 'Fé']));
test('filtro inclui temas de todos os registros e preserva nomes importados', () => {
  const labels = Array.from({ length: 12 }, (_, index) => 'Tema ' + (index + 1));
  const first = { ...entry, themes: labels };
  const last = { ...entry, id: 'estudo-2', themes: ['Tema 1', 'Fé, esperança', 'fe, esperanca'] };
  const themes = collectThemes([first, last]);
  assert.equal(themes.length, 13);
  assert.equal(themes[0], 'Fé, esperança');
  assert.deepEqual(filterEntries([first, last], '', themes[0]), [last]);
  assert.equal(cleanThemes([...labels, 'Fé'].join(',')).length, 12);
});
test('valida datas reais, incluindo ano bissexto', () => {
  assert.equal(isDate('2028-02-29'), true);
  assert.equal(isDate('2026-02-29'), false);
});
test('backup faz ida e volta e rejeita versão, JSON e campos inválidos', () => {
  assert.deepEqual(parseBackup(wrap([entry])), [entry]);
  assert.throws(() => parseBackup('{'), /JSON/);
  assert.throws(() => parseBackup('{"version":2,"entries":[]}'), /versão/);
  assert.throws(() => parseBackup(wrap([{ ...entry, date: '2026-02-31' }])), /versão/);
});
test('restauração rejeita IDs duplicados e preserva edição local em conflitos', () => {
  assert.throws(() => parseBackup(wrap([entry, entry])), /repetidos/);
  const other = { ...entry, id: 'estudo-2' };
  assert.deepEqual(mergeBackup([entry], [{ ...entry, title: 'Antigo' }, other]), [entry, other]);
});
test('Markdown inclui título, passagem, temas e conteúdo', () => {
  assert.match(toMarkdown([entry]), /## Oração[\s\S]+Atos 2[\s\S]+Comunhão[\s\S]+Crescer em comunidade/);
});

test('um registro local inválido pode ser detectado antes de renderizar o diário', () => {
  assert.deepEqual(parseStoredEntries('[]'), []);
  assert.throws(() => parseStoredEntries('{}'), /formato inválido/);
  assert.throws(() => parseStoredEntries('[{"id":"a"}]'), /formato inválido/);
  assert.throws(() => parseStoredEntries('['), SyntaxError);
});

test('o filtro acompanha a grafia do tema e deixa de filtrar se ele for removido', () => {
  assert.equal(resolveThemeFilter(['COMUNHAO', 'Fé'], 'Comunhão'), 'COMUNHAO');
  const current = [{ ...entry, themes: ['Gratidão'] }];
  const active = resolveThemeFilter(collectThemes(current), 'Comunhão');
  assert.equal(active, '');
  assert.deepEqual(filterEntries(current, '', active), current);
});

test('prévia separa inéditos, cópias e versões conflitantes sem alterar o diário', () => {
  const original = { ...entry, themes: ['Comunhão', 'Fé'] };
  const alternate = { ...original, id: 'outro' };
  const different = { ...original, id: 'terceiro', favorite: false };
  const newEntry = { ...original, id: 'inédito' };
  const current = [original, alternate, different];
  const restored = [
    { ...original, themes: [...original.themes] },
    { ...alternate, themes: ['Fé', 'Comunhão'] },
    { ...different, favorite: true },
    newEntry,
  ];
  assert.deepEqual(previewBackup(current, restored), { added: [newEntry], identical: 1, conflicts: 2 });
  assert.deepEqual(current, [original, alternate, different]);
  assert.strictEqual(mergeBackup(current, restored.slice(0, 3)), current);
  assert.deepEqual(mergeBackup(current, restored), [...current, newEntry]);
});

test('filtra um período inclusivo, preservando a ordem e os demais filtros', () => {
  const first = { ...entry, id: 'inicio', date: '2026-11-01' };
  const last = { ...entry, id: 'fim', date: '2026-11-30' };
  const before = { ...entry, id: 'antes', date: '2026-10-31' };
  const after = { ...entry, id: 'depois', date: '2026-12-01' };
  const notFavorite = { ...entry, id: 'sem-favorito', favorite: false };
  const entries = [first, before, after, last, notFavorite];
  const period = { from: '2026-11-01', to: '2026-11-30' };
  assert.deepEqual(filterEntries(entries, 'oração', 'comunhão', '', true, period), [last, first]);
  assert.deepEqual(filterEntries(entries, 'oração', '', '2026-11-30', true, period), [last]);
});

test('assegura limites independentes e não exporta resultados de um período inválido', () => {
  const next = { ...entry, id: 'proximo', date: '2026-11-15' };
  assert.deepEqual(filterEntries([entry, next], '', '', '', false, { from: next.date }), [next]);
  assert.deepEqual(filterEntries([entry, next], '', '', '', false, { to: entry.date }), [entry]);
  assert.deepEqual(filterEntries([entry, next], '', '', '', false, { from: next.date, to: entry.date }), []);
  assert.deepEqual(filterEntries([entry, next], '', '', '', false, { from: '2026-02-31' }), []);
});

test('ordena do mais antigo para o mais recente mantendo filtros e títulos no mesmo dia', () => {
  const first = { ...entry, id: 'inicio', title: 'A oração', date: '2026-11-01' };
  const sameDay = { ...first, id: 'mesmo-dia', title: 'B oração' };
  const last = { ...entry, id: 'fim', date: '2026-11-30' };
  const outside = { ...entry, id: 'fora', date: '2026-10-31' };
  const entries = [last, sameDay, outside, first];
  const period = { from: '2026-11-01', to: '2026-11-30' };
  const olderFirst = filterEntries(entries, 'oração', 'comunhão', '', true, period, 'oldest');
  assert.deepEqual(olderFirst, [first, sameDay, last]);
  assert.deepEqual(filterEntries(entries, 'oração', 'comunhão', '', true, period), [last, first, sameDay]);
  assert.deepEqual(entries, [last, sameDay, outside, first]);
  assert.match(toMarkdown(olderFirst), /## A oração[\s\S]+## B oração[\s\S]+## Oração/);
});

test('encontra registros sem referência e combina com favoritos sem alterar a lista', () => {
  const without = { ...entry, id: 'sem', passage: '   ' };
  const other = { ...without, id: 'outro', favorite: false };
  const items = [entry, without, other];
  assert.deepEqual(filterEntries(items, 'oração', '', '', true, {}, 'newest', true), [without]);
  assert.equal(items.length, 3);
});

test('limite de temas não divide um emoji no meio', () => {
  const letras = 'a'.repeat(38);
  assert.deepEqual(cleanThemes(letras + '🚲'), [letras + '🚲']);
  assert.deepEqual(cleanThemes(letras + 'a🚲'), [letras + 'a']);
  assert.deepEqual(cleanThemes(letras + ' 🚲'), [letras]);
});

test('exporta somente referências, em ordem e sem anotações ou duplicatas', () => {
  const base = { ...blankEntry('2026-12-15'), title: 'Título privado', body: 'Nota privada', themes: ['Tema privado'] };
  const result = toPassagesMarkdown([
    { ...base, passage: 'Lucas 15:1' },
    { ...base, passage: '' },
    { ...base, passage: 'Lucas 15:1' },
    { ...base, passage: '[João 1:1](exemplo)' },
  ]);
  assert.equal(result, '# Referências bíblicas\n\n- Lucas 15:1\n- \\[João 1:1\\](exemplo)\n');
});

test('backup e armazenamento recusam substitutos Unicode isolados, mesmo escapados em JSON', () => {
  for (const field of ['title', 'passage', 'body', 'themes'] as const) {
    for (const broken of ['\uD800', '\uDC00']) {
      const item = { ...entry, [field]: field === 'themes' ? ['Tema ' + broken] : 'Texto ' + broken };
      assert.throws(() => parseBackup(wrap([item])), /versão/);
      assert.throws(() => parseStoredEntries(JSON.stringify([item])), /formato inválido/);
    }
  }
  const valid = { ...entry, title: 'Título 🚲', body: 'Anotação 🚲\nLinha 2', themes: ['Tema 🚲'] };
  assert.deepEqual(parseBackup(wrap([valid])), [valid]);
});
