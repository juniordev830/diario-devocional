# Engenharia reversa e estudo — Diário devocional

## Objetivo e fluxo

Diário pessoal, pesquisa temática e exportação local. journal.ts valida entradas, temas e backups. App.tsx combina edição, calendário, favoritos e restauração, e download.ts atende às exportações.

**Tecnologias identificadas** · TypeScript, React, Vite, Node.js.

**Revisão de referência** · `77fbbddaa20c`.

## Mapa do código

| Caminho | Papel de leitura | Símbolos selecionados |
| --- | --- | --- |
| [src/App.tsx](../src/App.tsx) | Implementação | `App`, `edit`, `save`, `favorite`, `restore` |
| [src/dates.ts](../src/dates.ts) | Implementação | `dateKey`, `addDays`, `monthDays`, `part` |
| [src/download.ts](../src/download.ts) | Implementação | `download` |
| [src/journal.ts](../src/journal.ts) | Implementação | `isDate`, `uniqueThemes`, `cleanThemes`, `collectThemes`, `isEntry`, `parseStoredEntries`, `parseBackup`, `mergeBackup`, `filterEntries` |
| [src/main.tsx](../src/main.tsx) | Ponto de leitura para entrada ou composição | — |
| [src/storage.ts](../src/storage.ts) | Implementação | `useLocalState` |
| [vite.config.ts](../vite.config.ts) | Implementação | — |
| [index.html](../index.html) | Marcação ou estilos da interface | — |
| [src/style.css](../src/style.css) | Marcação ou estilos da interface | — |

## Configuração e referências

Ambiente e dependências: [package.json](../package.json).

## Roteiro de estudo e desenvolvimento

1. Comece pelo fluxo descrito acima e localize seus pontos de entrada no mapa. Acompanhe uma entrada válida até a transformação ou a resposta.
2. Abra um teste relacionado ao fluxo e descreva qual regra ele protege. Compare o tratamento esperado para entradas válidas, inválidas e nos limites.
3. Ao adicionar uma regra, determine qual módulo controla o dado e cubra o caso nesse nível. Em seguida, confira o efeito no comando, na API ou na interface de entrada.

**Pergunta de entrevista**

Que validações devem ocorrer antes de sobrescrever um diário local a partir de um backup?

## Testes versionados

Arquivos para começar a leitura dos cenários de teste: [tests/journal.test.ts](../tests/journal.test.ts).

Os comandos e versões de runtime usados no CI ficam em [.github/workflows/ci.yml](../.github/workflows/ci.yml).

[Voltar ao README](../README.md).
