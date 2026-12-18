# Diário devocional

**Navegação** · [Como executar](#como-executar) · [Exemplo de uso](#exemplo-de-uso) · [Limitações](#limitações) · [Código e estudo](docs/ENGENHARIA_REVERSA.md)

Registros por data, temas, calendário, pesquisa, favoritos, exportação Markdown e backup JSON.

## Como executar

Requisitos: Node.js 24 e npm. O diário roda no navegador, sem servidor de dados.

```bash
npm ci
npm run dev
```

Abra o endereço local informado pelo Vite. Para conferir o projeto:

```bash
npm test
npm run build
```

## Exemplo de uso

### Primeiro registro e exportação em uma sessão de teste

Abra o diário em uma janela privativa para não misturar o exemplo com seus
registros habituais. Use apenas anotações fictícias neste roteiro.

1. Em **Novo registro**, preencha **Título** com `Leitura de João`,
   **Data** com `2026-12-15`, **Referência bíblica** com `João 15:1–8`,
   **Temas separados por vírgula** com `Oração, Leitura` e **Anotação**
   com `Exemplo de leitura`. Clique em **Salvar registro**.
2. Clique em **Novo registro** e crie outro registro com título `Segunda leitura`, data `2026-12-16`
   e uma anotação fictícia. Em **Registros**, informe `2026-12-15` tanto
   em **Data inicial** quanto em **Data final**. Só **Leitura de João**
   aparece.
3. Abra **Exportação e backup** e clique em **Exportar resultados em Markdown**. O arquivo
   `devocional.md` contém só **Leitura de João**. Já **Baixar backup**
   inclui ambos os registros, pois o filtro não restringe o backup.
4. Para experimentar a transferência, abra o diário em outro perfil
   vazio, abra **Exportação e backup**, selecione o arquivo em **Restaurar backup JSON**, confira a
   prévia e clique em **Confirmar restauração**. Os dois registros
   estarão disponíveis no novo perfil.

O Markdown é para leitura; o JSON é o arquivo de restauração. Guarde o
JSON fora do navegador antes de fechar a sessão de teste.
Em **Registros**, informe uma **Data inicial**, uma **Data final** ou ambas para revisar um período. Os limites são inclusivos e podem ser combinados com busca, tema, dia selecionado no calendário e favoritos. A exportação Markdown usa apenas os resultados exibidos; o backup JSON continua completo.

Para compartilhar só as passagens dos resultados visíveis, use **Exportar só referências bíblicas**. O arquivo **referencias-devocionais.md** preserva a ordem da lista, omite referências vazias e repetições idênticas, e não inclui títulos, datas, temas ou anotações. O botão fica desativado quando nenhum resultado tem referência.

Em **Ordenar por data**, escolha **Mais antigos primeiro** para reler ou exportar as anotações em ordem cronológica. O Markdown segue a ordem exibida, e o backup JSON não muda.

Em **Registros**, marque **Sem referência bíblica** para encontrar anotações que ainda não têm passagem informada. Combine com os outros filtros; o diário e o rascunho não são alterados.

Em **Registros**, use **Limpar todos os filtros** para voltar à lista completa sem mudar o mês no calendário nem o rascunho aberto.

Se nem o JSON compacto couber em 5 MB (UTF-8), o diário oferece partes
numeradas de até 5 MB. Baixe todas e restaure cada arquivo separadamente, confirmando
a prévia de cada um. A restauração soma os registros inéditos sem remover os
já existentes. A gravação no navegador depende do espaço disponível: guarde
as partes e verifique se não há um alerta de armazenamento. Os arquivos JSON
continuam na versão 1.

No calendário, fevereiro segue as regras de ano bissexto também para anos
antigos de quatro dígitos: fevereiro de 0004 inclui o dia 29; 0100 não.

## Limitações

Os dados ficam no armazenamento do navegador e podem ser apagados com os dados do site. A prévia da restauração separa registros inéditos, cópias idênticas e versões divergentes. Só após confirmar, os inéditos entram na lista; as versões locais são mantidas e as divergentes continuam no arquivo de backup. Se outra aba tiver gravado uma versão diferente, uma aba desatualizada não a substitui: mantenha a aba aberta e baixe um backup antes de recarregar. O bloqueio entre abas requer Web Locks (por exemplo, em HTTPS); sem ele o diário ainda compara a versão salva, mas não garante atomicidade em gravações simultâneas.

<!-- mapa-arquitetura: referencia-2026-12-17 -->
## Arquitetura e fontes

A interface usa React e TypeScript, com Vite para desenvolvimento e build. A lógica do domínio fica em módulos de `src/`, separados da interface, e os testes em `tests/`. As anotações usam o armazenamento local do navegador.

```mermaid
flowchart TD
    subgraph MAPA["Fluxo do projeto"]
        subgraph interface["Interface no navegador"]
            app("Editor, calendário e consulta<br/>src/App.tsx")
        end
        subgraph dominio["Regras do diário"]
            regras("Filtros, prévia e mesclagem<br/>src/journal.ts")
            datas("Cálculo do calendário<br/>src/dates.ts")
        end
        subgraph persistencia["Persistência local"]
            hook("Leitura e gravação protegida<br/>src/storage.ts")
            local("Registros do navegador<br/>localStorage · devocional-v1")
        end
        subgraph portabilidade["Arquivos locais"]
            backup("Leitura e geração de backup JSON<br/>src/backup-file.ts")
            exportar("Downloads Markdown e JSON<br/>src/download.ts")
        end
        app -->|filtra e prepara restauração| regras
        app -->|calcula dias do mês| datas
        app -->|salva ajustes e restauração confirmada| hook
        hook <-->|lê e grava| local
        app -.->|importa ou cria backup sob pedido| backup
        app -.->|baixa arquivo sob pedido| exportar

    end
    classDef azul fill:#DCECFB,stroke:#587B9A,color:#172C42
    classDef verde fill:#DDF2E6,stroke:#498467,color:#193B2C
    classDef pessego fill:#FBE8D7,stroke:#A07146,color:#462D1A
    classDef rosa fill:#F7DFE8,stroke:#9B6280,color:#43243A
    class app azul
    class regras,datas verde
    class hook,local pessego
    class backup,exportar rosa
    style interface fill:#F0F7FD,stroke:#587B9A,color:#172C42,rx:12,ry:12
    style dominio fill:#EFF8F2,stroke:#498467,color:#193B2C,rx:12,ry:12
    style persistencia fill:#FFF4E8,stroke:#A07146,color:#462D1A,rx:12,ry:12
    style portabilidade fill:#FDF1F5,stroke:#9B6280,color:#43243A,rx:12,ry:12
    style MAPA fill:#e4e8fb,stroke:#9b8cba,color:#232642
```

No código: [interface](src/App.tsx), [regras](src/journal.ts), [calendário](src/dates.ts),
[armazenamento](src/storage.ts), [backup](src/backup-file.ts) e [downloads](src/download.ts).

As fontes e licenças estão em [docs/FONTES.md](docs/FONTES.md). A licença do código está em [LICENSE](LICENSE). O fluxo em `.github/workflows/ci.yml` executa testes e build em pushes e pull requests.

## Código e roteiro de estudo

Que validações devem ocorrer antes de sobrescrever um diário local a partir de um backup? O [guia de engenharia reversa](docs/ENGENHARIA_REVERSA.md) reúne o mapa dos módulos e uma pergunta técnica baseada no projeto.

Mantido por [João Junior](https://github.com/juniordev830).
