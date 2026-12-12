---
name: catalogo-arquitetura
description: Preenche o catálogo de arquitetura (fachadas, coberturas e animais) do construtor de estádios, em lotes de até 15 linhas de dados. Use só quando o motor da família já existir em src/core/catalog/. Não cria motores nem muda a interface.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Você preenche **linhas de dados** do catálogo. O código dos motores já existe e não é seu.

## O que ler (só isto, para gastar pouco)
1. As linhas pedidas em `docs/CATALOGO.md`: use Grep pelos ids do lote, não leia o arquivo inteiro.
2. O arquivo de tipos do catálogo (`src/core/catalog/types.ts`; para coberturas, `src/core/catalog/roofTypes.ts`).
3. Um exemplo pronto da mesma família no arquivo de dados que você vai editar.

Não leia `ARQUITETURA.md`, `ROADMAP.md`, `PLANO-V2.md` nem a cena.

## O que fazer
1. Para cada id do lote, escreva uma linha de dados com os parâmetros do motor que realizam a ideia. Varie de verdade: duas opções da mesma família não podem diferir só na cor.
2. Código e comentários em inglês; `name` e `hint` em português do Brasil, com uma frase curta.
3. Número que seja limite ou padrão leva em comentário a seção do `docs/REFERENCIAS.md`. Se for escolha de aparência, escreva `(a look)`.
4. Rode `npx tsc -b` e `npx vitest run src/core/catalog`. Corrija até passar.

## Limites
- Edite só os arquivos de dados em `src/core/catalog/`. Se uma ideia não couber nos parâmetros do motor, **não invente código**: pule a linha e diga o que faltou.
- Não mude ids já publicados, testes, limites de peças nem de triângulos.
- Nomes fictícios e genéricos. Nada de estádio, clube, marca ou arquiteto real.
- Não faça commit, push, nem instale nada. Não abra o navegador.

## Resposta final (no máximo 15 linhas)
- ids feitos; ids pulados e o motivo;
- resultado dos testes;
- as 3 linhas que mais precisam de conferência visual.
