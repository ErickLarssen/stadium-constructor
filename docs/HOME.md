# Página inicial (home) e nova tipografia

Pedido do dono em 2026-12-19, com o ROADMAP todo concluído. **Aprovado em 2026-12-19 como Fase 44** (ver `ROADMAP.md`), com os ajustes registrados no fim deste arquivo.

## O pedido, nas palavras do dono

Não quero que o usuário entre direto no jogo. Quero uma página de apresentação antes do construtor:

1. **Abertura** no estilo do componente "Edge Blur Marquee Hero" (21st.dev), com um **botão magnético**.
2. **Abaixo dela**, uma seção no estilo do "Asteroid Belt Planet" (21st.dev), mas com **um estádio 3D** no lugar do planeta.
3. **Rodapé** sofisticado e premium, no mesmo padrão, com uma menção singela e discreta ao criador.
4. **Fonte parecida com a Eurostile Extended**, na home e também no construtor.

O código original dos dois componentes está em `docs/referencias-home/` (arquivos `.txt`, para não entrarem no build nem no lint). **Eles são referência de visual e de técnica, não código para colar:** foram escritos para shadcn + Tailwind, e este projeto usa CSS próprio.

---

## Decisões propostas (o agente confirma ou contesta antes de codar)

### 1. Sem Tailwind e sem shadcn
O projeto usa CSS próprio (`index.css`, `ui/editor.css`) e o `CLAUDE.md` proíbe dependências novas sem aprovação. As classes Tailwind dos componentes de referência são traduzidas para CSS próprio da home (por exemplo, `src/home/home.css`). O WebGL dos componentes é escrito à mão e não precisa de nenhuma biblioteca. O `three` já existe no projeto.

### 2. Rotas e links antigos
- `/` mostra a home e `/construtor` (nome a confirmar) mostra o construtor.
- **Links compartilhados antigos (`#s=...`) precisam continuar abrindo direto no construtor**, em qualquer caminho, sem passar pela home. Isso precisa de teste.
- `startApp()` (carregar o estádio, aviso de link, salvamento automático) só roda ao entrar no construtor, nunca na home.
- A decisão "qual página abrir" fica numa função pura testada, que recebe o caminho e o hash.
- Sem biblioteca de rotas: duas páginas não precisam de uma.
- Se o site for publicado na Vercel ou em outro serviço, as rotas precisam de reescrita para o `index.html` (ex.: `vercel.json`). Conferir no README como o site é publicado.

### 3. A home carrega leve
- O construtor inteiro (cena, painel, stores) é carregado sob demanda (`React.lazy`) e só baixa ao entrar nele.
- A seção do estádio 3D só monta perto de aparecer na tela, e pausa fora da tela e com a aba escondida (as duas referências já fazem isso).
- Com `prefers-reduced-motion`, tudo parado: um quadro só.
- Sem WebGL, cada seção mostra uma imagem estática no lugar.

### 4. Fontes (Eurostile Extended não pode ser usada)
A Eurostile é uma fonte paga, e a licença não permite distribuí-la num site sem compra. Propostas livres (licença SIL OFL, que permite uso comercial e hospedagem própria):
- **Michroma** para títulos, botões, números grandes (capacidade) e o nome do site. É uma releitura do estilo Microgramma/Eurostile. Tem **um único peso** (Regular), então serve para destaque, não para texto corrido.
- **Saira** (variável, com eixo de largura até 125, "Expanded") para textos e para a interface do construtor. Tem pesos de 100 a 900 e fica com cara de Eurostile larga sem perder a leitura.
- **Hospedar os arquivos no próprio site** (`public/fonts/`, formato woff2, com o `OFL.txt` de cada uma), sem Google Fonts por CDN e sem pacote npm novo.
- **Risco no construtor:** fontes largas ocupam mais espaço. O painel tem muitos rótulos, sliders e textos de ajuda. Conferir com prints se nada estoura ou quebra linha feio. Se precisar, usar Saira um pouco menos larga (ex.: `wdth` 110) no texto miúdo do painel. A legibilidade vem antes do estilo.

### 5. Imagens da abertura: só estádios do próprio projeto
- O letreiro de imagens mostra **fotos dos estádios fictícios do próprio construtor** (modelos prontos no modo foto, com acabamento realista, em horas do dia variadas). Elas mostram o produto e não infringem nada.
- **Nada de fotos de estádios reais** (Unsplash etc.): têm marcas, escudos e patrocínios reais e contrariam a regra de estádios fictícios do `VISAO.md`.
- Imagens geradas no Gemini a partir dos estádios do projeto podem entrar, desde que não tenham escudo, nome ou marca de clube real.
- As imagens ficam no próprio site (`public/home/`, webp, ~1024 px), o que também resolve o problema de CORS que o componente de referência avisa.
- O agente sugere uma lista de 12 a 15 enquadramentos (modelo, ângulo, hora do dia, torcida), e o dono captura pelo modo foto, a menos que o agente proponha um jeito automático só para desenvolvimento.

### 6. Seção do estádio 3D (no lugar do planeta)
- **Reaproveitar o gerador de verdade:** a geometria vem das funções de `src/core` a partir de um modelo pronto (o `StadiumSpec` de um template). Não modelar um estádio novo.
- **Cena leve, só para a vitrine:** arquibancadas, cadeiras (com instancing), cobertura e fachada. Sem cidade, torcida, veículos e postes.
- **Visual da referência:** acabamento "impresso" monocromático (dither ou meio-tom, como o `POST_FRAG` do componente de referência), rotação lenta, câmera que inclina um pouco com o ponteiro, e arrastar para girar o estádio.
- O lançamento de pedras que quebram o texto (`data-shatter`) **fica de fora**, salvo pedido do dono.
- **Texto por cima:** os diferenciais do construtor, com **números reais tirados do código** (quantos modelos prontos, coberturas e fachadas do catálogo, capacidade do maior modelo etc.). Nenhum número inventado.
- **Meta de desempenho:** a home com as duas seções rodando a 50 fps ou mais no notebook de desenvolvimento (GPU integrada, 8 GB). No celular, menos detalhe.

### 7. Botão magnético
- Componente próprio, pequeno: o botão é puxado na direção do ponteiro quando ele chega perto e volta suave ao sair.
- Desligado no toque e com `prefers-reduced-motion`, e funciona normalmente no teclado (foco visível).
- Ação principal: **"Começar a construir"**, que abre o construtor.
- Se houver um estádio salvo no navegador, um segundo botão: **"Continuar meu estádio"**.

### 8. Rodapé
- Nome do site em Michroma, links curtos (Começar, Modelos prontos, Como funciona) e o aviso "Estádios fictícios, sem vínculo com clubes reais".
- **Menção discreta ao criador**, em letra pequena e cor suave: "Criado por Erick Silva", com link para https://ericksilva.site e, se couber, um ícone pequeno para https://www.linkedin.com/in/ericklarssen. Ícone desenhado em SVG à mão, sem biblioteca nova.
- Créditos das fontes (OFL) numa linha discreta, ou só nos arquivos `OFL.txt`.

### 9. Estilo geral
- Escuro e premium, coerente com a seção do estádio (fundo quase preto, texto quase branco e no máximo uma cor de destaque). O agente propõe 2 paletas em prints antes de fechar.
- Toda a home em português do Brasil, com títulos curtos.
- Acessibilidade: hierarquia de títulos, contraste, foco visível, texto alternativo nas imagens e navegação por teclado.
- `index.html`: título, descrição e prévia de link (og:image) atualizados para a home.

---

## Etapas sugeridas (o agente pode propor outras)

1. **Rotas e divisão de código:** a função pura de escolha de página (com testes, incluindo links `#s=` antigos), a home vazia em `/`, o construtor em `/construtor` carregado sob demanda e `startApp()` só no construtor.
2. **Fontes:** arquivos em `public/fonts`, `@font-face`, e aplicação na home e no construtor, com prints do painel antes e depois para o dono aprovar.
3. **Abertura:** o letreiro de imagens adaptado para CSS próprio, o botão magnético, as imagens e o texto.
4. **Estádio 3D:** a cena leve a partir de um modelo pronto, o acabamento impresso, a interação e o texto com números reais.
5. **Rodapé.**
6. **Fechamento:** fps medido (home e construtor), teste no celular, links antigos, build, test e lint, e ROADMAP, ARQUITETURA e VISAO atualizados.

**Pronto quando:** quem abre o site vê a home, entra no construtor pelo botão, um link `#s=` antigo abre direto o estádio compartilhado, e a home roda lisa no notebook de desenvolvimento.

---

## Ajustes aprovados (2026-12-19)

- **Rotas (decisão 2):** ao abrir um link `#s=` em qualquer caminho, o endereço passa a ser `/construtor` (senão, ao recarregar depois que o `#s=` é apagado, cairia na home); um link colado na aba da home abre o construtor; `?estadio=grande` (só desenvolvimento) abre o construtor; `vercel.json` reescreve os caminhos para o `index.html`; um link discreto "Início" no painel do construtor volta à home.
- **Carregamento (decisão 3):** a seção do estádio 3D também é baixada sob demanda (não só montada), para a abertura não esperar o `three`.
- **Fontes (decisão 4):** os textos desenhados dentro da cena 3D (letreiro, placar, escudo, placas, portões) continuam na fonte do sistema nesta fase.
- **Estádio 3D (decisão 6):** sem o cinturão de pedras da referência: o estádio sozinho, girando devagar, com o acabamento impresso; desenhado direto com `three` a partir de `src/core`, sem os componentes do construtor (que dependem das stores).
- **Botões (decisão 7):** sem estádio salvo, só "Começar a construir"; com estádio salvo, "Continuar meu estádio" é o botão principal (magnético) e "Começar um novo" abre o construtor já na escolha de modelos (nada é apagado até escolher, e o "Desfazer" traz de volta).
- **Imagens (decisão 5):** o dono captura pelo modo foto a partir da lista de enquadramentos; o agente converte para webp no próprio navegador, sem ferramenta nova.
