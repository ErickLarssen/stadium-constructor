# CLAUDE.md — Construtor de Estádios (nome provisório)

Instruções para o agente (Claude Code) que trabalha neste repositório. Leia este arquivo e a pasta `docs/` antes de qualquer tarefa.

## O que é o projeto

Construtor 3D de estádios **fictícios** no navegador, no estilo caixa de areia (sem orçamento, sem metas obrigatórias). O usuário monta arquibancadas em volta de um campo, empilha anéis, adiciona cobertura, escolhe as cores do clube e compartilha o resultado por link.

- Visão e escopo: `docs/VISAO.md`
- Arquitetura e modelo de dados: `docs/ARQUITETURA.md`
- Fases de desenvolvimento: `docs/ROADMAP.md`

## Stack

- React + Vite + TypeScript (`strict: true`)
- three.js via `@react-three/fiber` e `@react-three/drei`
- Estado: `zustand`
- Validação do arquivo do estádio: `zod`
- Compartilhamento por link: `lz-string`
- Testes: `vitest` (obrigatório para funções puras: geometria, capacidade, validação)
- Linter: `oxlint` (padrão do modelo atual do Vite; substitui o ESLint, decisão de 2026-12-04)

Não adicione outras dependências sem perguntar antes e explicar por quê.

## Regras de trabalho (obrigatórias)

1. **Uma fase do `docs/ROADMAP.md` por vez.** Não adiante funcionalidades de fases futuras.
2. **Antes de codar, apresente um plano curto** (arquivos que vai criar ou alterar e por quê) e espere aprovação.
3. **Mudanças pequenas.** Prefira vários passos verificáveis a um passo gigante.
4. **Explique o que fez** em linguagem simples ao final de cada tarefa: o dono do projeto tem nível básico/intermediário e precisa entender o código para mantê-lo.
5. Ao terminar uma fase: rode `npm run build`, `npm run test` e `npm run lint`, e marque a fase como concluída no `ROADMAP.md`.
6. Se uma decisão contrariar `docs/ARQUITETURA.md`, pare e pergunte. Se a decisão for aprovada, atualize o documento.

## Princípio central: dados primeiro

O estádio inteiro é descrito por **um objeto `StadiumSpec`** (ver `docs/ARQUITETURA.md`).

- A cena 3D **só lê** o `StadiumSpec` e desenha. Ela nunca guarda estado próprio do estádio.
- O painel de edição **só altera** o `StadiumSpec` pela store.
- Cálculos (capacidade, posições das cadeiras, geometria) ficam em **funções puras** em `src/core/`, sem React e sem three.js quando possível, e com testes.

## Regras de desempenho (o notebook de desenvolvimento tem GPU integrada e 8 GB de RAM)

- Cadeiras e qualquer objeto repetido: **sempre `InstancedMesh`**, nunca um mesh por cadeira.
- Geometria da arquibancada: gerada por código (perfil de degrau extrudado), **sem modelos 3D externos** no MVP.
- Sombras desligadas por padrão. No máximo uma luz direcional com sombra, e só no modo foto (fase futura).
- `dpr={[1, 1.5]}` no `<Canvas>`.
- Recalcular geometria **só quando o `StadiumSpec` mudar** (`useMemo` com dependências corretas) e descartar geometrias antigas (`dispose`).
- Meta: 60 fps com um estádio de 60 mil lugares no notebook de desenvolvimento. Se cair abaixo de 30 fps, avise.

## Convenções

- Código, nomes de variáveis e commits em **inglês**. Interface (textos na tela) em **português do Brasil**.
- Unidades em **metros**. Eixo Y para cima, centro do campo em (0, 0, 0), comprimento do campo no eixo X.
- Componentes React em `PascalCase.tsx`, funções puras em `camelCase.ts`.
- Commits pequenos, no formato `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`.

## Comandos

```bash
npm install
npm run dev      # servidor local
npm run build
npm run test
npm run lint
```
