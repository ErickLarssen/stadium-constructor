# Construtor de Estádios

Monte em 3D o estádio de um clube **fictício**, direto no navegador: arquibancadas em volta do campo, até 3 anéis empilhados, cantos curvos, cobertura e as cores do clube. Compartilhe o resultado com um link.

Caixa de areia: sem orçamento, sem metas, só criar.

![Arena Vale Verde, um estádio de 67 mil lugares montado no construtor](docs/print.png)

**Experimente:** https://stadium-constructor.vercel.app/

## O que dá para fazer

- **Anéis:** até 3, empilhados; fileiras, inclinação, distância do campo e altura de cada um
- **Lados e cantos:** ligue ou desligue cada lateral, cada lado atrás do gol e cada canto curvo
- **Cobertura:** nenhuma, parcial (metade de trás) ou total, com a cor que quiser
- **Clube:** nome do estádio e do clube, cor primária (paredes de fora), secundária (mureta) e das cadeiras, inclusive por setor
- **Capacidade** calculada na hora, cadeira por cadeira
- **Desfazer/refazer** (Ctrl+Z / Ctrl+Y)
- **Salva sozinho** no navegador e **compartilha por link**: o estádio inteiro vai compactado no próprio link, sem servidor e sem cadastro

Estádios reais podem inspirar estilos, mas o projeto não traz réplicas, nomes ou escudos de clubes reais.

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org/) 20 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
```

Outros comandos:

```bash
npm run build    # gera o site pronto em dist/
npm run test     # testes (vitest)
npm run lint     # verificação do código (oxlint)
```

O site tem duas páginas: a apresentação em `/` e o construtor em `/construtor`. Links compartilhados (`#s=...`) abrem direto o construtor, inclusive os antigos (`/#s=...`).

Em modo de desenvolvimento, `http://localhost:5173/?estadio=grande` abre um estádio de teste com cerca de 67 mil lugares (para medir desempenho), sem salvar por cima do seu.

## Como o código é organizado

O estádio inteiro é descrito por um único objeto de dados, o `StadiumSpec`. A cena 3D só lê esse objeto e desenha; o painel só o altera pela store. Os cálculos (capacidade, posição das cadeiras, geometria) são funções puras com testes.

```
src/
  core/         cálculos puros: spec, capacidade, geometria, cadeiras
  store/        estado (zustand) com desfazer/refazer
  scene/        cena 3D (three.js via @react-three/fiber)
  ui/           painel de edição
  persistence/  salvar no navegador e link compartilhável
```

Detalhes em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md), visão em [`docs/VISAO.md`](docs/VISAO.md) e fases em [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Tecnologias

React, Vite, TypeScript, three.js (@react-three/fiber e drei), zustand, zod, lz-string, vitest e oxlint.
