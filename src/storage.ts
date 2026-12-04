import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { saveUnchangedSnapshot } from './storage-snapshot.ts';

const initialError = 'Não foi possível abrir os registros locais. Os dados anteriores foram preservados e novas anotações ficam nesta sessão até restaurar um backup.';
const conflictError = 'Os registros salvos mudaram em outra aba. Para não sobrescrevê-los, as alterações desta aba ficaram só nesta sessão. Baixe um backup antes de recarregar.';
const writeError = 'O navegador impediu o armazenamento. As alterações podem se perder ao fechar a página.';

export function useLocalState<T>(key: string, fallback: T, decode: (raw: string) => T): [T, Dispatch<SetStateAction<T>>, string, boolean, () => void] {
  const [initial] = useState(() => {
    let raw: string | null | undefined;
    try {
      raw = localStorage.getItem(key);
      return { value: raw === null ? fallback : decode(raw), raw, error: '' };
    } catch {
      return { value: fallback, raw, error: initialError };
    }
  });
  const [state, setState] = useState(initial.value);
  const saved = useRef({ raw: initial.raw, value: initial.value });
  const [error, setError] = useState(initial.error);
  const [blocked, setBlocked] = useState(Boolean(initial.error));

  useEffect(() => {
    if (blocked || Object.is(saved.current.value, state)) return;
    let cancelled = false;
    function persist() {
      if (cancelled) return;
      const raw = saved.current.raw;
      if (raw === undefined) {
        setError(writeError);
        return;
      }
      const next = JSON.stringify(state);
      if (!saveUnchangedSnapshot(localStorage, key, raw, next)) {
        setError(conflictError);
        return;
      }
      saved.current = { raw: next, value: state };
      setError('');
    }
    // Serialize check + write across tabs when Web Locks are available.
    async function persistSafely() {
      try {
        if (navigator.locks) await navigator.locks.request('diario-devocional:' + key, persist);
        else persist();
      } catch {
        if (!cancelled) setError(writeError);
      }
    }
    void persistSafely();
    return () => { cancelled = true; };
  }, [blocked, key, state]);

  return [state, setState, error, blocked, () => setBlocked(false)];
}
