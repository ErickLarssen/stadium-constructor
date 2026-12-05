# Roadmap

Uma fase por vez. Cada fase termina com o app rodando, build e testes passando, e um commit.
Marque `[x]` ao concluir.

---

## Fase 0 — Preparação ✅ concluída
- [x] Projeto Vite + React + TypeScript criado, com `strict: true`
- [x] Dependências: three, @react-three/fiber, @react-three/drei, zustand, zod, lz-string, vitest
- [x] Linter (oxlint) configurado; scripts `dev`, `build`, `test`, `lint`
- [x] Estrutura de pastas de `docs/ARQUITETURA.md` criada (pode ter arquivos vazios)
- [x] Repositório Git com o primeiro commit

**Pronto quando:** `npm run dev` abre uma tela vazia sem erros.

## Fase 1 — Cena base ✅ concluída
- [x] `<Canvas>` ocupando a tela, `dpr={[1, 1.5]}`
- [x] Gramado 105 × 68 m com faixa de 5 m ao redor e linhas básicas do campo
- [x] Câmera orbital (girar, zoom, mover) com limites para não ir para baixo do chão
- [x] Luz ambiente + uma direcional, céu simples
- [x] Contador de fps visível só em desenvolvimento

**Pronto quando:** dá para girar em volta do campo a 60 fps.

## Fase 2 — Dados e capacidade (sem 3D novo) ✅ concluída
- [x] `core/spec.ts`: tipos, schema zod e um spec padrão (1 anel nos 4 lados)
- [x] `store/useStadiumStore.ts` com o spec e ações para alterá-lo
- [x] `core/capacity.ts` com testes (lado reto, canto, corredores, anel desligado)
- [x] `CapacityBadge` na tela mostrando a capacidade do spec padrão

**Pronto quando:** os testes passam e o número na tela muda se o spec padrão for alterado no código.

## Fase 3 — Primeira arquibancada (lados retos) ✅ concluída
- [x] `core/standGeometry.ts`: perfil de degrau extrudado em um lado
- [x] `core/seatLayout.ts`: matrizes das cadeiras de um lado
- [x] `scene/Stand.tsx`: concreto + cadeiras com `InstancedMesh`
- [x] Os 4 lados do anel inferior desenhados a partir do spec

**Pronto quando:** o anel inferior aparece nos 4 lados e a capacidade na tela bate com as cadeiras desenhadas.

## Fase 4 — Cantos e anéis ✅ concluída
- [x] Cantos curvos (arco de 90°) fechando o anel
- [x] Até 3 anéis empilhados, cada um começando onde o de baixo termina
- [x] Teste de desempenho: estádio de ~60 mil lugares a 60 fps — estádio de teste com 67.024 lugares (`/?estadio=grande`, só em desenvolvimento): 60 fps no notebook de desenvolvimento (2026-12-05)

**Pronto quando:** um estádio fechado de 3 anéis roda liso no notebook de desenvolvimento.

## Fase 5 — Painel de edição ✅ concluída
- [x] Painel lateral com a lista de anéis
- [x] Controles por anel: fileiras, inclinação (altura do degrau), distância do campo, ligar/desligar cada lado e canto
- [x] Adicionar e remover anel
- [x] Desfazer/refazer (pelo menos 20 passos)

**Pronto quando:** dá para montar um estádio do zero só pelo painel, sem mexer no código.

## Fase 6 — Cobertura
- [ ] Cobertura nenhuma / parcial / total, acompanhando o formato das arquibancadas
- [ ] Cor da cobertura

## Fase 7 — Identidade do clube
- [ ] Nome do clube e do estádio
- [ ] Cores primária, secundária e das cadeiras, aplicadas na cena
- [ ] Cor de cadeira por setor (sobrescreve a padrão)

## Fase 8 — Salvar e compartilhar
- [ ] Salvamento automático no navegador
- [ ] Botão "Copiar link" com o spec comprimido na URL
- [ ] Abrir link inválido mostra aviso e carrega o estádio padrão
- [ ] Botão "Novo estádio"

**Pronto quando:** um link aberto em outro navegador mostra o mesmo estádio.

## Fase 9 — Polimento e publicação
- [ ] Tela inicial curta explicando o que fazer
- [ ] Teste com 2 ou 3 pessoas leigas (meta: estádio pronto em menos de 10 min)
- [ ] Deploy (Vercel) e README com print e link

---

## Depois do MVP (não começar antes da Fase 9)

### Ampliar as opções de cada detalhe (personalização profunda, ver `docs/VISAO.md`)
- Modelos prontos de estádio para começar
- Painel com "básico" e "avançado" (mais opções)
- Modelos de cadeira (formatos, com ou sem encosto alto)
- Anel superior em balanço (avançando por cima do anel de baixo; hoje o recuo relativo é ≥ 0)
- Formato do degrau e da arquibancada (reta, curva, ferradura, inclinação variável)
- Tipos e formatos de cobertura (membrana, metálica, em arco, transparente)
- Fachada (estilos, materiais, cores, letreiro com o nome do estádio)
- Refletores (torres nos cantos, anel de luz na cobertura)
- Telão e placar (posição e tamanho)
- Padrão do gramado (listras, xadrez, círculos)
- Camarotes e tribuna de honra
- Cores por anel e por setor, faixas e padrões nas cadeiras

### Outras ideias
- Pintura de cadeiras (letras e desenhos na arquibancada)
- Modo foto (pôr do sol, refletores, estádio lotado)
- Câmera sentada na arquibancada
- Galeria pública (exige backend)
- Desafios opcionais
