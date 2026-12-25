import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { dateKey, monthDays } from './dates.ts';
import { download } from './download.ts';
import { buildBackupParts, readBackupFile } from './backup-file.ts';
import { blankEntry, cleanThemes, collectThemes, filterEntries, isDate, isEntry, isValidDatePeriod, mergeBackup, parseStoredEntries, previewBackup, resolveThemeFilter, toPassagesMarkdown, toMarkdown } from './journal.ts';
import type { Entry, EntryOrder } from './journal.ts';
import { useLocalState } from './storage.ts';

export default function App() {
  const today = dateKey();
  const [entries, setEntries, storageError, storageBlocked, restoreStorage] =
    useLocalState<Entry[]>('devocional-v1', [], parseStoredEntries);
  const [draft, setDraft] = useState(() => blankEntry(today));
  const [rawThemes, setThemes] = useState('');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<EntryOrder>('newest');
  const searchField = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [favorites, setFavorites] = useState(false);
  const [missingPassage, setMissingPassage] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState('');
  const [pendingBackup, setPendingBackup] = useState<Entry[] | null>(null);
  const backupRead = useRef(0);
  const [backupParts, setBackupParts] = useState<{ snapshot: Entry[]; parts: string[] } | null>(null);
  const preview = useMemo(() => pendingBackup && previewBackup(entries, pendingBackup), [entries, pendingBackup]);
  const themes = collectThemes(entries);
  const activeTheme = resolveThemeFilter(themes, theme);
  const period = { from, to };
  const periodError = !isValidDatePeriod(period);
  const hasFilters = Boolean(query.trim() || activeTheme || day || favorites || missingPassage || from || to);
  const shown = filterEntries(entries, query, activeTheme, day, favorites, period, order, missingPassage);

  useEffect(() => {
    if (activeTheme !== theme) setTheme(activeTheme);
  }, [activeTheme, theme]);
  const dates = monthDays(month);
  const offset = (new Date(dates[0] + 'T12:00:00').getDay() + 6) % 7;
  const markedDates = new Set(entries.map(entry => entry.date));

  function clearFilters() {
    setQuery('');
    setTheme('');
    setDay('');
    setFavorites(false);
    setMissingPassage(false);
    setFrom('');
    setTo('');
    searchField.current?.focus();
  }

  function edit(entry: Entry) {
    setDraft(entry);
    setThemes(entry.themes.join(', '));
    setError('');
    setStatus('');
    setRemoving('');
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.body.trim() || !isDate(draft.date)) {
      setError('Preencha o título, o texto e uma data válida.');
      return;
    }
    const entry = { ...draft, id: draft.id || crypto.randomUUID(), title: draft.title.trim(), themes: cleanThemes(rawThemes) };
    if (!isEntry(entry)) {
      setError('Revise os limites dos campos e os caracteres Unicode antes de salvar.');
      return;
    }
    setEntries(previous => [...previous.filter(item => item.id !== entry.id), entry]);
    setDraft(entry);
    setMonth(entry.date.slice(0, 7));
    setDay('');
    setError('');
    setStatus('Registro atualizado.');
  }

  function favorite(entry: Entry) {
    setEntries(previous => previous.map(item => item.id === entry.id ? { ...item, favorite: !item.favorite } : item));
    if (draft.id === entry.id) setDraft(previous => ({ ...previous, favorite: !entry.favorite }));
  }

  function prepareBackup() {
    setBackupParts(null);
    setError('');
    try {
      const parts = buildBackupParts(entries);
      if (parts.length === 1) download('devocional-backup.json', parts[0], 'application/json');
      else setBackupParts({ snapshot: entries, parts });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível preparar o backup.');
    }
  }

  async function readBackup(file: File | undefined) {
    if (!file) return;
    const read = ++backupRead.current;
    setPendingBackup(null);
    setError('');
    setStatus('');
    try {
      const restored = await readBackupFile(file);
      if (read === backupRead.current) setPendingBackup(restored);
    } catch (cause) {
      if (read === backupRead.current) {
        setError(cause instanceof Error ? cause.message : 'Não foi possível ler o backup.');
      }
    }
  }

  function applyBackup() {
    if (!pendingBackup?.length || (!preview?.added.length && !storageBlocked)) return;
    if (storageBlocked) {
      if (!window.confirm('Substituir os dados locais ilegíveis por este backup?')) return;
      restoreStorage();
    }
    setEntries(previous => mergeBackup(previous, pendingBackup));
    setPendingBackup(null);
    setError('');
    setStatus(preview?.added.length
      ? 'Registros inéditos adicionados à lista. As versões locais foram preservadas.'
      : 'As versões locais em memória foram preservadas. Nenhum registro inédito foi adicionado.');
  }

  return <div className="split">
    <section className="panel stack" id="editor" tabIndex={-1}>
      <div className="row between">
        <h2>{draft.id ? 'Editar registro' : 'Novo registro'}</h2>
        {draft.id && <button onClick={() => edit(blankEntry(today))}>Novo registro</button>}
      </div>
      <form className="form" onSubmit={save}>
        <div className="two collapse">
          <label>Título<input required maxLength={100} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
          <label>Data<input type="date" required value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} /></label>
        </div>
        <label>Referência bíblica<input maxLength={160} value={draft.passage} onChange={e => setDraft({ ...draft, passage: e.target.value })} /></label>
        <label>Temas separados por vírgula<input maxLength={400} value={rawThemes} onChange={e => setThemes(e.target.value)} /></label>
        <label>Anotação<textarea className="journal-body" required maxLength={15000} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} /></label>
        <button className="primary">Salvar registro</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {storageError && <p role="alert" className="error">{storageError}</p>}
      {status && <p role="status">{status}</p>}
      <details>
        <summary>Exportação e backup</summary>
        <div className="stack">
          <p className="muted">O Markdown completo e o backup contêm anotações. A opção de referências não inclui esse texto. A restauração adiciona somente registros inéditos.</p>
          <div className="row">
            <button disabled={!shown.length} onClick={() => download('devocional.md', toMarkdown(shown), 'text/markdown')}>Exportar resultados em Markdown</button>
            <button disabled={!shown.some(entry => entry.passage.trim())} onClick={() => download('referencias-devocionais.md', toPassagesMarkdown(shown), 'text/markdown')}>Exportar só referências bíblicas</button>
            <button onClick={prepareBackup}>Baixar backup</button>
          </div>
          {backupParts?.snapshot === entries && <section aria-label="Partes do backup">
            <p>Este backup excede 5 MB. Baixe todas as partes e confirme a restauração de cada arquivo separadamente. Mantenha uma cópia dos arquivos: a gravação depende do espaço disponível no navegador.</p>
            <ul>{backupParts.parts.map((part, index) => <li key={index}>
              <button type="button" onClick={() => download(
                `devocional-backup-parte-${index + 1}-de-${backupParts.parts.length}.json`,
                part, 'application/json',
              )}>Baixar parte {index + 1} de {backupParts.parts.length}</button>
            </li>)}</ul>
          </section>}
          <label>Restaurar backup JSON<input type="file" accept=".json,application/json" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void readBackup(file);
          }} /></label>
          {preview && <section className="subtle stack" aria-label="Prévia do backup">
            <p role="status">Inéditos: {preview.added.length} · Cópias idênticas: {preview.identical} · Versões divergentes: {preview.conflicts}</p>
            {preview.conflicts > 0 && <p>As versões da lista atual serão mantidas. As versões divergentes continuam no arquivo de backup.</p>}
            {storageBlocked && !pendingBackup?.length && <p>Use um backup com pelo menos um registro para restaurar.</p>}
            <div className="row">
              <button type="button" disabled={!preview.added.length && !(storageBlocked && pendingBackup?.length)} onClick={applyBackup}>Confirmar restauração</button>
              <button type="button" onClick={() => { setPendingBackup(null); setError(''); }}>Cancelar restauração</button>
            </div>
          </section>}
        </div>
      </details>
    </section>
    <aside className="stack">
      <section className="panel stack" id="calendario" tabIndex={-1}>
        <label>Mês dos registros<input type="month" value={month} onChange={e => {
          if (/^\d{4}-\d{2}$/.test(e.target.value)) {
            setMonth(e.target.value);
            setDay('');
          }
        }} /></label>
        <div className="calendar" aria-label="Calendário do diário">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(label => <small key={label}>{label}</small>)}
          {Array.from({ length: offset }, (_, index) => <span key={index} />)}
          {dates.map(date => <button key={date} className={markedDates.has(date) ? 'marked-day' : ''}
            aria-label={date + (markedDates.has(date) ? ', com registro' : '')} aria-pressed={day === date} onClick={() => setDay(day === date ? '' : date)}>{Number(date.slice(-2))}</button>)}
        </div>
        {day && <button onClick={() => setDay('')}>Limpar filtro de data</button>}
      </section>
      <section className="panel stack" id="registros" tabIndex={-1}>
        <h2>Registros</h2>
        <label>Pesquisar<input ref={searchField} type="search" placeholder="Título, tema, passagem ou anotação" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label>Filtrar tema<select value={activeTheme} onChange={e => setTheme(e.target.value)}>
          <option value="">Todos os temas</option>{themes.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <div className="two collapse">
          <label>Data inicial<input type="date" value={from} onChange={e => setFrom(e.target.value)}
            aria-invalid={periodError || undefined} aria-describedby={periodError ? 'period-error' : undefined} /></label>
          <label>Data final<input type="date" value={to} onChange={e => setTo(e.target.value)}
            aria-invalid={periodError || undefined} aria-describedby={periodError ? 'period-error' : undefined} /></label>
        </div>
        {periodError && <p id="period-error" role="alert" className="error">Informe datas válidas. A data inicial não pode ser posterior à final.</p>}
        <label className="check"><input type="checkbox" checked={favorites} onChange={e => setFavorites(e.target.checked)} /> Somente favoritos</label>
        <label className="check"><input type="checkbox" checked={missingPassage} onChange={e => setMissingPassage(e.target.checked)} /> Sem referência bíblica</label>
        <label>Ordenar por data<select value={order} onChange={e => setOrder(e.target.value === 'oldest' ? 'oldest' : 'newest')}>
          <option value="newest">Mais recentes primeiro</option>
          <option value="oldest">Mais antigos primeiro</option>
        </select></label>
        {hasFilters && <button type="button" onClick={clearFilters}>Limpar todos os filtros</button>}
        {!shown.length && !periodError && <p className="muted">Nenhum registro para os filtros atuais.</p>}
        <ul className="list">{shown.map(entry => <li className="subtle stack" key={entry.id}>
          <div><strong>{entry.title}</strong><p className="muted">{entry.date.split('-').reverse().join('/')} {entry.passage && '· ' + entry.passage}</p></div>
          {entry.themes.length > 0 && <div className="tags">{entry.themes.map(tag => <span className="tag" key={tag}>{tag}</span>)}</div>}
          <p>{entry.body.length > 180 ? entry.body.slice(0, 180) + '…' : entry.body}</p>
          <div className="row">
            <button onClick={() => edit(entry)}>Editar</button>
            <button aria-pressed={entry.favorite} onClick={() => favorite(entry)}>Favorito</button>
            {removing === entry.id ? <>
              <button className="danger" onClick={() => {
                setEntries(previous => previous.filter(item => item.id !== entry.id));
                if (draft.id === entry.id) edit(blankEntry(today));
                setRemoving('');
              }}>Confirmar exclusão</button>
              <button onClick={() => setRemoving('')}>Cancelar</button>
            </> : <button className="quiet danger" onClick={() => setRemoving(entry.id)}>Excluir</button>}
          </div>
        </li>)}</ul>
      </section>
    </aside>
  </div>;
}
