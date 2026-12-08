import { parseBackup } from './journal.ts';

const MAX_BACKUP_BYTES = 5_000_000;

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
