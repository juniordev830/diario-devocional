import { parseBackup } from './journal.ts';
import type { Entry } from './journal.ts';

const MAX_BACKUP_BYTES = 5_000_000;

const PREFIX = '{"version":1,"entries":[';
const SUFFIX = ']}';

export function buildBackupParts(entries: Entry[]): string[] {
  const encoder = new TextEncoder();
  const pretty = JSON.stringify({ version: 1, entries }, null, 2);
  if (encoder.encode(pretty).length <= MAX_BACKUP_BYTES) return [pretty];

  const parts: string[] = [];
  let rows: string[] = [];
  const overhead = PREFIX.length + SUFFIX.length;
  let bytes = overhead;
  for (const entry of entries) {
    const row = JSON.stringify(entry);
    const rowBytes = encoder.encode(row).length;
    if (overhead + rowBytes > MAX_BACKUP_BYTES) {
      throw new Error('Um registro excede o limite de 5 MB de um arquivo restaurável.');
    }
    if (bytes + rowBytes + Number(rows.length > 0) > MAX_BACKUP_BYTES) {
      parts.push(PREFIX + rows.join(',') + SUFFIX);
      rows = [];
      bytes = overhead;
    }
    bytes += rowBytes + Number(rows.length > 0);
    rows.push(row);
  }
  parts.push(PREFIX + rows.join(',') + SUFFIX);
  return parts;
}

export async function readBackupFile(file: Pick<Blob, 'size' | 'arrayBuffer'>) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error('O arquivo excede o limite de 5 MB.');

  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new Error('Não foi possível ler o backup.');
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('O backup precisa estar codificado em UTF-8 válido.');
  }

  return parseBackup(text);
}
