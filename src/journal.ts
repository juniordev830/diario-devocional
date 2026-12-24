export type Entry = {
  id: string; date: string; title: string; passage: string; themes: string[]; body: string; favorite: boolean;
};

export const blankEntry = (date: string): Entry => ({ id: '', date, title: '', passage: '', themes: [], body: '', favorite: false });
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLocaleLowerCase('pt-BR').trim();

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}

function uniqueThemes(themes: string[]): string[] {
  const byName = new Map<string, string>();
  for (const theme of themes) {
    const key = normalize(theme);
    if (key && !byName.has(key)) byName.set(key, theme);
  }
  return [...byName.values()];
}

export function cleanThemes(text: string): string[] {
  const themes = text.split(',').map(part => {
    const trimmed = part.trim();
    const limited = trimmed.slice(0, 40);
    // Do not split a surrogate pair when applying the backup length limit.
    return limited.length < trimmed.length && /[\uD800-\uDBFF]$/.test(limited)
      ? limited.slice(0, -1).trimEnd()
      : limited;
  });
  return uniqueThemes(themes).slice(0, 12);
}

export function collectThemes(entries: Entry[]): string[] {
  return uniqueThemes(entries.flatMap(entry => entry.themes))
    .sort((left, right) => left.localeCompare(right, 'pt-BR'));
}

export function resolveThemeFilter(themes: string[], selected: string): string {
  const key = normalize(selected);
  return key ? themes.find(theme => normalize(theme) === key) ?? '' : '';
}

// In Unicode regex mode valid surrogate pairs form one code point.
const validUnicodeText = (value: unknown): value is string =>
  typeof value === 'string' && !/[\uD800-\uDFFF]/u.test(value);

export function isEntry(value: unknown): value is Entry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'string' && /^[a-zA-Z0-9_-]{1,75}$/.test(entry.id)
    && typeof entry.date === 'string' && isDate(entry.date)
    && validUnicodeText(entry.title) && entry.title.trim().length > 0 && entry.title.length <= 100
    && validUnicodeText(entry.passage) && entry.passage.length <= 160
    && validUnicodeText(entry.body) && entry.body.trim().length > 0 && entry.body.length <= 15000
    && typeof entry.favorite === 'boolean' && Array.isArray(entry.themes)
    && entry.themes.length <= 12 && entry.themes.every(theme => validUnicodeText(theme) && theme.trim().length && theme.length <= 40);
}

export function parseStoredEntries(source: string): Entry[] {
  const value: unknown = JSON.parse(source);
  if (!Array.isArray(value) || !value.every(isEntry) ||
      new Set(value.map(entry => entry.id)).size !== value.length) {
    throw new Error('Os registros locais do diário têm um formato inválido.');
  }
  return value;
}

export function parseBackup(source: string): Entry[] {
  if (source.length > 5_000_000) throw new Error('O arquivo excede o limite de 5 MB.');
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error('O arquivo não contém JSON válido.');
  }
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 ||
    !('entries' in value) || !Array.isArray(value.entries) || !value.entries.every(isEntry)) {
    throw new Error('O conteúdo não corresponde a um backup do diário (versão 1).');
  }
  const entries: Entry[] = value.entries;
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Há identificadores repetidos no backup.');
  return entries.map(({ id, date, title, passage, themes, body, favorite }) => ({ id, date, title, passage, themes, body, favorite }));
}

function sameEntryContent(left: Entry, right: Entry): boolean {
  return left.date === right.date && left.title === right.title && left.passage === right.passage &&
    left.body === right.body && left.favorite === right.favorite &&
    left.themes.length === right.themes.length &&
    left.themes.every((theme, index) => theme === right.themes[index]);
}

export function previewBackup(current: Entry[], restored: Entry[]) {
  const byId = new Map(current.map(entry => [entry.id, entry]));
  const added: Entry[] = [];
  let identical = 0;
  let conflicts = 0;
  for (const entry of restored) {
    const existing = byId.get(entry.id);
    if (!existing) {
      added.push(entry);
      byId.set(entry.id, entry);
    }
    else if (sameEntryContent(existing, entry)) identical++;
    else conflicts++;
  }
  return { added, identical, conflicts };
}

export function mergeBackup(current: Entry[], restored: Entry[]) {
  const { added } = previewBackup(current, restored);
  return added.length ? [...current, ...added] : current;
}

type DatePeriod = { from?: string; to?: string };
export type EntryOrder = 'newest' | 'oldest';

export function isValidDatePeriod({ from = '', to = '' }: DatePeriod) {
  return (!from || isDate(from)) && (!to || isDate(to)) && (!from || !to || from <= to);
}

export function filterEntries(entries: Entry[], query = '', theme = '', day = '', favorites = false, period: DatePeriod = {}, order: EntryOrder = 'newest', missingPassage = false) {
  if (!isValidDatePeriod(period)) return [];
  const { from = '', to = '' } = period;
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return entries.filter(entry => {
    const text = normalize([entry.title, entry.body, entry.passage, ...entry.themes].join(' '));
    return (!day || entry.date === day) && (!favorites || entry.favorite)
      && (!missingPassage || entry.passage.trim() === '')
      && (!from || entry.date >= from) && (!to || entry.date <= to)
      && (!theme || entry.themes.some(item => normalize(item) === normalize(theme)))
      && tokens.every(token => text.includes(token));
  }).sort((a, b) => (order === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))
    || a.title.localeCompare(b.title, 'pt-BR'));
}

const escapeMarkdownLine = (input: string) => input.replace(/[\r\n]+/g, ' ').replace(/[\\`*_{}\[\]<>#+!|]/g, '\\$&');

export function toMarkdown(entries: Entry[]) {
  return '# Diário devocional\n\n' + entries.map(entry => [
    '## ' + escapeMarkdownLine(entry.title), entry.date, entry.passage && '**Passagem:** ' + escapeMarkdownLine(entry.passage),
    entry.themes.length && '**Temas:** ' + entry.themes.map(escapeMarkdownLine).join(', '), entry.body,
  ].filter(Boolean).join('\n\n')).join('\n\n---\n\n') + '\n';
}

export function toPassagesMarkdown(entries: Entry[]): string {
  const passages = new Set(entries.map(entry => entry.passage.trim()).filter(Boolean));
  return ['# Referências bíblicas', '', ...[...passages].map(passage => '- ' + escapeMarkdownLine(passage)), ''].join('\n');
}
