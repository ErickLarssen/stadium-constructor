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

## Fase 6 — Cobertura ✅ concluída
- [x] Cobertura nenhuma / parcial / total, acompanhando o formato das arquibancadas
- [x] Cor da cobertura

## Fase 7 — Identidade do clube ✅ concluída
- [x] Nome do clube e do estádio
- [x] Cores primária, secundária e das cadeiras, aplicadas na cena
- [x] Cor de cadeira por setor (sobrescreve a padrão)

## Fase 8 — Salvar e compartilhar ✅ concluída
- [x] Salvamento automático no navegador
- [x] Botão "Copiar link" com o spec comprimido na URL
- [x] Abrir link inválido mostra aviso e carrega o último estádio salvo (ou o padrão, se não houver) — mudança aprovada em 2026-12-06
- [x] Abrir o link de outra pessoa guarda uma cópia do seu estádio, com o botão "Voltar ao meu estádio"
- [x] Botão "Novo estádio"

**Pronto quando:** um link aberto em outro navegador mostra o mesmo estádio.

## Fase 9 — Polimento e publicação ✅ concluída (MVP completo)
- [x] Tela inicial curta explicando o que fazer (botão "?" mostra de novo)
- [x] Câmera: enquadra o estádio sozinha e tem botões de aproximar, afastar e ver o estádio inteiro (pedido do primeiro teste)
- [x] Teste com 3 pessoas leigas: gostaram e navegaram bem (teste informal, tempo não medido; resultados em `docs/TESTE_COM_USUARIOS.md`)
- [x] README com print
- [x] Deploy (Vercel) e link no README: https://stadium-constructor.vercel.app/ (cada envio ao GitHub atualiza o site)

---

## Depois do MVP (não começar antes da Fase 9)

Direção registrada em 2026-12-05: transformar o construtor num **gerador de estádios completo**, em que cada parte do estádio tem muitos estilos para escolher (ver "Personalização profunda" em `docs/VISAO.md`).

Regras para estas fases:
- Valem as mesmas regras do MVP: uma fase por vez, plano antes de codar, funções puras com testes, metas de desempenho.
- Cada parte nova entra no `StadiumSpec` como um bloco opcional com um campo `style`, e o spec ganha uma nova `version` com migração (ver "Crescimento do StadiumSpec" em `docs/ARQUITETURA.md`). Links antigos continuam abrindo.
- **Estádios reais são só inspiração de estilo.** O app oferece estilos genéricos (ex.: "oval", "colunas nos cantos", "fachada de LED"), nunca réplicas, nomes, escudos ou marcas reais. Os modelos prontos têm nomes fictícios.
- A ordem abaixo é uma proposta e pode ser revista antes de cada fase.

## Fase 10 — Formato do estádio e dos anéis ✅ concluída

Plano aprovado em 2026-12-06: o formato vale para o **estádio inteiro** (não por anel), feito em 6 etapas.

- [x] **Etapa 1:** spec versão 2 + conversão automática (`migrateSpec`): links e estádios salvos antigos continuam abrindo
- [x] **Etapa 2:** inclinação **constante** ou **progressiva** (mais íngreme no alto), por anel
- [x] **Etapa 3:** anel superior em **balanço** (avança até 10 m e no máximo metade da profundidade do anel de baixo; com balanço, 3 m livres para quem senta embaixo, ou seja, primeira fileira a pelo menos 4 m por causa da laje de 1 m)
- [x] **Etapa 4:** formatos **retangular** (arquibancadas retas separadas, cantos sempre abertos; inspiração: estádios ingleses e espanhóis compactos) e **quadrado** (cantos fechados em ângulo reto; inspiração: arenas alemãs compactas). O **arredondado** (cantos em arco) continua como hoje
- [x] **Etapa 5:** formato **oval / elíptico** (anel contínuo, com o slider "Espaço atrás dos gols" e mínimo automático; inspiração: grandes estádios brasileiros)
- [x] **Etapa 6:** **pista de atletismo** entre as arquibancadas e o campo (só no oval): 8 raias com linhas brancas, liga/desliga e cor (terracota por padrão). Pedido do dono do projeto em 2026-12-06
- [x] **Etapa 7:** **cobertura por setor**: cada lado ou canto pode ter a sua própria (nenhuma, parcial ou total); os outros seguem a escolha geral. Trazida da Fase 12 a pedido do dono do projeto (2026-12-06)
- [x] **Etapa 8:** **fundos com estilo próprio** (norte e sul): "igual ao estádio", "reto com cantos fechados" ou "reto com cantos abertos", em qualquer formato (no oval vira uma ferradura com fundo reto). Inspiração: estádios de "dupla característica", como ovais com um fundo reto e descoberto

## Fase 11 — Setores, camarotes e cadeiras ✅ concluída
Plano aprovado em 2026-12-05, em 5 etapas:
- [x] **Etapa 1:** tipos de setor: **popular** (cadeira de 0,50 m), **VIP** (0,60 m) e **tribuna de honra** (0,75 m, bloco no meio de um lado, largura ajustável). O espaço para as pernas continua sendo a profundidade do degrau do anel
- [x] **Etapa 2:** modelos de cadeira (simples, com encosto alto, poltrona VIP), gerados por código; cada tipo de setor tem o seu padrão e cada setor pode trocar
- [x] **Etapa 3:** cores por anel e por setor, faixas e padrões nas cadeiras (faixas por fileira, blocos alternados, mosaico) e cor própria da tribuna de honra
- [x] **Etapa 4:** **camarotes:** faixa de camarotes envidraçados entre anéis, com estilos e posição escolhidos (contados à parte: "N camarotes")
- [x] **Etapa 5:** **cabines de transmissão de TV**, como na maioria dos estádios (pedido do dono do projeto): fileira de 4 a 20 cabines envidraçadas no alto da lateral oeste de um anel, centrada no meio-campo, com a plataforma da câmera principal no centro; as cadeiras embaixo saem da capacidade

## Fase 12 — Coberturas avançadas ✅ concluída
- [x] Estilos: membrana tensionada, metálica, em arco, translúcida, retrátil (aberta/fechada)
  - [x] **Etapa 1:** estilos laje plana, metálica, membrana tensionada e em arco; material opaco ou translúcido (vale para qualquer estilo)
  - [x] **Etapa 4:** retrátil (aberta/fechada), só com cobertura nas laterais leste e oeste: dois painéis em trilhos apoiados nessas coberturas, com animação ao abrir e fechar
- [x] Estrutura aparente: treliças, cabos, mastros (**Etapa 2:** treliças embaixo da cobertura, ou mastros atrás das arquibancadas com cabos)
- [x] Cobertura por anel; cor e material (cobertura por setor foi feita na Fase 10, Etapa 7) (**Etapa 3:** "Cobre até": todos os anéis, superior e intermediário, ou só o superior; material na Etapa 1)

## Fase 13 — Dentro do campo ✅ concluída
- [x] Gols: estilos de rede (**retangular** ou **véu de noiva**), cor da rede (**Etapa 1**)
- [x] **Túneis de vestiário:** túnel fixo sob a arquibancada, túnel retrátil (sanfona), posição (lateral ou atrás do gol) (**Etapa 3**; em 2026-12-07 virou fosso e "atrás do gol" foi trocado por "na diagonal")
- [x] **Placas de publicidade:** estáticas ou de LED, em volta do campo e entre anéis, com textos e cores do usuário (patrocinadores fictícios) (em volta do campo: **Etapa 4**; entre anéis: **Etapa 5**)
- [x] Padrão do gramado (listras, xadrez, círculos) (**Etapa 2**)

## Fase 14 — Circulação e saídas de emergência ✅ concluída
- [x] Estilos de **saídas de emergência**: vomitórios (aberturas na arquibancada), escadas externas, rampas helicoidais (vomitórios: **Etapa 2**, rebaixados dentro da arquibancada; escadas externas: **Etapa 3**; rampas helicoidais: **Etapa 4**; escadas e rampas são uma escolha única, "Saídas externas")
- [x] Escadarias e corredores visíveis entre os blocos de cadeiras (**Etapa 1**; corredores retos nos cantos, aprovado pelo dono em 2026-12-06)

## Fase 15 — Telões e placar ✅ concluída
- [x] Telões: atrás dos gols, nos cantos, pendurado no centro da cobertura, anel de LED 360° (atrás dos gols: **Etapa 1**; cantos: **Etapa 2**; central: **Etapa 3**; anel de LED: **Etapa 4**)
- [x] Tamanho e conteúdo (placar, escudo, nome do estádio) (**Etapa 1**; escudo provisório até a Fase 19)
- [x] **Halo 360°**: faixa alta de telões pendurada em volta de toda a borda interna da cobertura, com treliça visível, face interna inclinada para o gramado e face traseira para os anéis superiores; só com cobertura total, exclui o anel de LED (**Etapa 5**)

## Fase 16 — Iluminação ✅ concluída
- [x] **Refletores:** torres nos cantos, linha na borda da cobertura, anel de luz (**Etapas 2 e 3**)
- [x] Modo noite com os refletores acesos (**Etapas 1 e 2**: botão dia/noite, céu estrelado, lua, refletores acendem)
- [x] **LED externo:** fachada e cobertura iluminadas nas cores do clube, com padrões e animações (inspiração: arenas com fachada de LED) (**Etapa 4**)
- [x] Ajuste de qualidade gráfica (baixa / média / alta) para manter os 60 fps com muitos elementos (**Etapa 5**; com tudo ligado no estádio grande: Alta 95 fps, Média 101, Baixa 120)

**Correções pedidas pelo dono em 2026-12-06 (antes da Fase 20):**
- [x] **Etapa A — Torres de refletores só onde fazem sentido:** com os quatro cantos abertos (formato Retangular, ou os dois fundos "abertos"; com ou sem cobertura) ou no oval sem nenhuma cobertura. Fora disso a opção fica desativada, com o motivo; se uma mudança quebrar a regra, as torres saem na mesma mudança (o desfazer traz de volta). Estádios e links antigos abrem, só sem as torres.
- [x] **Etapa B — Barras de luz sobre as laterais:** no oval sem cobertura, duas barras longas de refletores sobre pilares no alto dos anéis oeste e leste, cobrindo 90% de cada lateral (inspiração: estádio do Morumbis; nome genérico na tela). Estádio grande oval à noite: 90 fps

## Fase 17 — Fachada e estrutura externa ✅ concluída
- [x] Estilos de fachada: concreto aparente, painéis metálicos, almofadas de membrana, treliças, vidro (**Etapa 1**)
- [x] **Colunas e torres estruturais:** torres nos cantos que sustentam a cobertura, com rampas em espiral (inspiração: estádios italianos clássicos) (**Etapa 2**)
- [x] **Temas decorativos:** padrões e elementos de inspiração cultural e de paisagem (ex.: padrões geométricos, elementos que lembram tendas ou dunas, inspirados em estádios do Oriente Médio), sempre como desenhos originais (**Etapa 3**: padrão geométrico, coroa de tenda, ondas de duna)
- [x] Letreiro com o nome do estádio: o usuário escolhe entre só o lado principal (oeste) ou os quatro lados (decisão do dono em 2026-12-06) (**Etapa 4**)

**Etapa 5 (fechamento):** com tudo ligado no estádio grande, à noite (cobertura total, escadas, refletores no topo de torres de treliça, LED em ondas sobre almofadas, coroa de tenda e letreiro): Alta 89 fps, Média 93, Baixa 120. O letreiro ganhou contorno escuro para ficar legível sobre o LED claro.

Pedido do dono em 2026-12-06, para decidir depois (não planejado ainda): **mais temas decorativos** (três é pouco) e **escolha de cor** dos temas (hoje cada tema usa cores fixas ou do clube).

Decisão do dono em 2026-12-06: com torres estruturais nos cantos, os refletores de torre (Fase 16) passam para o topo delas, em vez de terem mastros próprios.

## Fase 18 — Bancos de reservas ✅ concluída
Decisão do dono em 2026-12-06: logo depois da Fase 17 (as fases seguintes foram renumeradas).

Dois bancos (mandante e visitante) no lado principal (lateral oeste, o mesmo das cabines de TV e do túnel), simétricos em relação à linha do meio. Três estilos, com nomes genéricos na tela (os estádios reais citados são só inspiração):
- **Nível do campo** (inspiração: Nubank Parque): banco sobre a faixa em volta do gramado, cobertura curva de acrílico transparente com estrutura metálica.
- **Afundado** (inspiração: Maracanã): banco rebaixado no chão, assento abaixo do nível do gramado, cobertura baixa.
- **Na arquibancada** (inspiração: Old Trafford e muitos estádios ingleses): banco embutido nas primeiras fileiras do anel inferior, com muretas laterais; tira as cadeiras que ocupa.

~~Decisão do dono em 2026-12-06: com pista de atletismo, os estilos "nível do campo" e "afundado" ficam proibidos.~~ **Mudado pelo dono em 2026-12-06** (depois do fechamento da fase): com pista, esses dois estilos ficam **à frente da pista**, numa versão compacta entre a linha lateral e a primeira raia (de 1,1 m a 2,4 m da linha lateral). Se o campo for tão largo que não sobre essa faixa, eles ficam desativados com o motivo.

Opções: assentos por banco, estilo da cadeira (concha esportiva ou poltrona), cor (padrão nas cores do clube) e distância dos bancos à linha do meio. Área técnica pela Regra 3 da IFAB: linha branca tracejada 1 m para cada lado da área dos assentos e até 1 m da linha lateral.

- [x] **Etapa 1 — Dados e regras (sem 3D):** bloco opcional `benches` no spec (estádios e links antigos abrem iguais, sem migração); funções puras em `src/core/` com a posição de cada banco e de cada área técnica; validações no `superRefine`, com mensagem em português: "na arquibancada" exige anel inferior construído no lado oeste; os bancos (com a área técnica) não podem invadir o túnel de vestiário nem, no estilo "na arquibancada", a tribuna de honra; a distância à linha do meio fica entre o mínimo (as duas áreas técnicas não se encostam) e o máximo (a área técnica não passa do fim da lateral e fica longe da bandeira de escanteio).
  **Pronto quando:** testes de simetria dos dois bancos, das medidas da área técnica (1 m de cada lado dos assentos, borda da frente a 1 m da linha lateral), dos limites de distância e de cada validação (aceita e recusa, com a mensagem); um estádio salvo sem o bloco e um link antigo abrem e passam na validação sem mudança; build, test e lint passando.
- [x] **Etapa 2 — Estilo "nível do campo" + área técnica + painel:** banco, cadeiras (`InstancedMesh`) e cobertura curva de acrílico transparente com estrutura metálica, tudo gerado por código; linha tracejada branca da área técnica no gramado; as placas de publicidade deixam o espaço dos bancos livre (como já fazem na saída do túnel); seção "Bancos de reservas" no painel (estilo, assentos, cadeira, cor, distância), com as opções impossíveis desativadas e o motivo.
  **Pronto quando:** os dois bancos aparecem simétricos e cabem entre a linha lateral e a arquibancada (teste); a linha tracejada bate com a área técnica calculada na Etapa 1 (teste); mudar assentos, cadeira, cor e distância muda a cena; desfazer funciona; o estádio grande continua acima de 60 fps.
- [x] **Etapa 3 — Estilo "afundado":** fosso rebaixado no chão, assento abaixo do nível do gramado, cobertura baixa; o chão em volta tem a abertura do fosso.
  **Pronto quando:** testes de que o assento fica abaixo do gramado, de que a cobertura fica baixa (até uma altura máxima definida no plano da etapa) e de que o fosso não invade o gramado nem a arquibancada; visual conferido de cima e de perto; fps mantido.
- [x] **Etapa 4 — Estilo "na arquibancada":** banco embutido nas primeiras fileiras do anel inferior, com muretas laterais; as cadeiras ocupadas saem pelo mesmo caminho dos vãos do túnel e das cabines de TV (`core/rowGaps.ts`), usado igual pela capacidade e pelo desenho.
  **Pronto quando:** teste de que a capacidade com os bancos é a capacidade sem eles menos as cadeiras tiradas (número exato); teste de que as cadeiras desenhadas continuam iguais à capacidade; a validação da tribuna de honra da Etapa 1 cobre esse estilo; visual com as muretas; fps mantido.
- [x] **Etapa 5 — Fechamento:** medir o estádio grande com cada estilo e tudo ligado (noite, refletores, telões), revisar os textos da tela, atualizar `docs/ARQUITETURA.md`.
  Pedidos do dono na revisão (2026-12-06): (1) com o banco na arquibancada, as escadas das 3 primeiras fileiras saíam do lugar: agora a fileira é montada inteira e só as cadeiras do trecho do banco saem (as escadas ficam alinhadas; uma escada que caia dentro do banco some nessas fileiras); (2) separação entre torcida e reservas: painéis de acrílico nas laterais (sobre as muretas) e no fundo, e cobertura baixa de acrílico, com molduras de aço. Também na revisão: com pista de atletismo, a área técnica do banco na arquibancada vai só até a borda interna da pista. Conferido nos 4 formatos e no oval com pista, sem erros; estádio grande com os bancos na arquibancada: ~94 fps de dia, ~97 à noite.
  **Pronto quando:** build, test e lint passando; fase marcada aqui; fps medido e anotado.

## Fase 19 — Escudo e logos do clube ✅ (concluída em 2026-12-06)
Etapas aprovadas pelo dono em 2026-12-06:
- [x] **Etapa 1 — Dados e desenho do escudo (sem 3D):** bloco opcional `crest` (formato, padrão, 3 cores, até 4 iniciais, símbolo); funções puras que transformam o escudo em formas 2D; cabe no link
- [x] **Etapa 2 — Editor no painel:** seção "Escudo" com prévia ao vivo
- [x] **Etapa 3 — Onde aparece (parte 1):** telões, letreiro da fachada, grama atrás dos gols e bandeirinhas de escanteio (o escudo no círculo central foi retirado: não existe no futebol profissional)
- [x] **Etapa 4 — Onde aparece (parte 2):** cobertura (vista de cima) e fachada de LED
- [x] **Etapa 5 — Mosaico de cadeiras:** as cadeiras de um setor formam o escudo (lateral leste ou atrás de um gol, no anel escolhido)
- [x] **Etapa 6 — Imagem própria (opcional):** só no navegador de quem enviou, fora do link, com aviso de usar só criação própria
- [x] **Etapa 7 — Fechamento:** fps, textos, documentação (estádio grande com tudo ligado: 89 a 121 fps nos 4 formatos, 91 fps à noite; seção Escudo dividida em "Desenho" e "Onde o escudo aparece"; na fachada de LED só escudos inteiros, nenhum dobrando nas quinas)

- [x] **Editor de escudo** do clube fictício: formatos, cores, iniciais e símbolos simples (cabe no link compartilhável)
- [x] Onde aplicar: fachada, cobertura, telões, grama atrás dos gols e bandeirinhas de escanteio, cadeiras formando o escudo na arquibancada
- [ ] Opcional: enviar uma imagem própria. Imagens não cabem no link: só funcionam no navegador de quem enviou, ou com a galeria (backend). O app deixa claro que só se deve usar criação própria (sem escudos de clubes reais).

**Correções pedidas pelo dono em 2026-12-07 (antes da Fase 20):**
- [x] **Etapa A — Túnel em fosso:** o túnel de vestiário (fixo e retrátil) vira uma vala cortada nas primeiras fileiras, como os vomitórios, sem nada saliente; as fileiras ao lado só perdem as cadeiras da vala e ficam alinhadas (corrige as fileiras "quebradas")
- [x] **Etapa B — Túnel na diagonal:** um túnel no canto sudoeste, no lugar da opção "atrás do gol" (estádios e links antigos com o túnel atrás do gol abrem com ele na lateral)
- [x] **Etapa C — Bancos com medidas reais:** frente dos bancos a 5 m da linha lateral (recomendação da FIFA: 5 a 8 m); a primeira fileira precisa de 7,3 m (antes 4,8 m); estádios antigos sem esse espaço abrem sem os bancos, com aviso

## Fase 20 — Cenário do entorno ✅ (concluída em 2026-12-07)
- [x] Ambientes: cidade, parque, campo aberto, deserto, montanhas, litoral
  - [x] **Etapa 1 — Ambiente e chão:** seção "Entorno" no painel; cada ambiente muda a cor e o tipo do chão (grama, areia, terra, calçamento) e o tom do céu
  - [x] **Etapa 2 — Paisagem ao longe:** anel de cenário no horizonte (prédios, serras, dunas, mar, árvores); janelas acesas à noite e névoa ao longe
- [x] Elementos ao redor: praça de acesso, estacionamento, árvores, ruas
  - [x] **Etapa 3 — Elementos ao redor:** praça, estacionamento, ruas e árvores, ligados conforme o ambiente
- [x] **Etapa 4 — Fechamento:** no estádio grande com todos os elementos ligados, os seis ambientes ficaram entre 96 e 105 fps de dia e de noite; com torres de refletores acesas, 120 fps; na qualidade Baixa, 120 fps

Correções de 2026-12-07 (pedidos do dono): o chão de dentro do estádio fica neutro, separado do entorno; as torres de refletores no chão viraram mastros presos ao alto da arquibancada ("Mastros sobre a arquibancada").

## Fase 21 — Modelos prontos ✅ (concluída em 2026-12-07)
- [x] Modelos para começar, combinando as opções acima, com nomes fictícios
- [x] **Etapa 1 — Modelos no código:** `core/templates.ts` com seis modelos (Caldeirão Oval, Arena Compacta, Clássico de Colunas, Arena Moderna, Estádio Olímpico, Estádio do Deserto) e testes (validação, link, nenhuma regra automática tira algo, público na faixa e abaixo de 70 mil)
- [x] **Etapa 2 — Escolha no painel:** "＋ Novo estádio" abre a lista ("Em branco" e os modelos, com cores e público); a tela de boas-vindas ganhou "Começar de um modelo"; dá para desfazer
- [x] **Etapa 3 — Fechamento:** fps de cada modelo (de dia, qualidade Alta): Caldeirão Oval 107, Arena Compacta 121, Clássico de Colunas 121, Arena Moderna 82, Estádio Olímpico 97, Estádio do Deserto 121

Pedido do dono ao aprovar a fase: nada de torres de refletores fincadas no chão; os refletores "em torre" passaram a ser mastros presos ao alto da arquibancada (vale para o projeto todo).

## Fase 22 — Modo foto ✅ (concluída em 2026-12-07)
- [x] **Etapa 1 — Entrar e sair:** botão 📷 nos botões da câmera; esconde o painel, os avisos e o contador de fps; barra embaixo com "Salvar foto" (PNG com o nome do estádio e a data) e "Sair" (ou Esc)
- [x] **Etapa 2 — Hora do dia:** Dia, Pôr do sol (novo: sol baixo e laranja, céu em degradê, refletores e LED acesos de leve) e Noite
- [x] **Etapa 3 — Estádio lotado:** Vazio, Meia casa ou Lotado; torcedores simples nas cores do clube, só no modo foto (estádio grande lotado: 61 fps)
- [x] **Etapa 4 — Sombras:** uma luz com sombra, só no modo foto, de dia e no pôr do sol; pode ser desligada e começa desligada na qualidade Baixa (estádio grande lotado com sombra: 50 fps)
- [x] **Etapa 5 — Fechamento:** fps no estádio grande lotado, com sombra e pôr do sol: 51 fps de longe e 46 de perto (editor: 99); a foto salva sai sem a barra, com o nome do estádio e a data

# Versão 2 — realismo e liberdade (aprovada em 2026-12-08)

Origem: `docs/PLANO-V2.md` (proposta) e `docs/REFERENCIAS.md` (números com fonte). Regras da versão 2:
- Todo número de limite ou padrão no código cita a seção do `REFERENCIAS.md` num comentário (ex.: `// REFERENCIAS.md §1: valor C mín. 60 mm`).
- Viabilidade em três níveis: **bloqueio** só para o impossível; **aviso** para fora da norma ou acima de recordes reais; **informação**. A chave "Seguir normas" transforma em bloqueio só os números **[Norma]**; os **[Secundária]** continuam aviso.
- Bloqueios valem para edições novas: um estádio salvo ou link antigo **sempre abre** (no máximo com o semáforo vermelho).
- Textos da tela dizem "plausível", "fora da norma" ou "fora do que já foi construído", nunca "seguro".
- Partes novas do spec entram como campos ou blocos **opcionais** (sem subir a `version`); se algum campo existente mudar de sentido, sobe a versão com passo em `migrateSpec.ts` e teste com link antigo de verdade.

## Fase 23 — Motor de viabilidade ✅ (concluída em 2026-12-08)
- [x] **Etapa 1 — Regras:** `core/feasibility.ts`, cada regra devolve `{ id, nível, mensagem, fonte }`; primeiras regras: inclinação, profundidade do degrau, cadeiras entre corredores, distância de visão (190 m), faixa ao redor do campo
- [x] **Etapa 2 — Painel "Viabilidade":** semáforo (verde, amarelo, vermelho) e lista; clicar numa mensagem destaca o setor na cena
- [x] **Etapa 3 — Chave "Seguir normas FIFA/UEFA":** preferência da tela (não vai para o spec nem para o link); trava os controles nos números [Norma]
- [x] **Etapa 4 — Informações:** tempo de saída, catracas necessárias, categoria UEFA estimada
- [x] **Etapa 5 — Fechamento:** estádio grande: editor 101 fps, painel aberto 94, anel destacado 92, arrastando um slider 72 fps com "Seguir normas" ligada e 71 desligada; os 6 modelos abrem sem bloqueio (o olímpico mantém, de propósito, o aviso de 191 m: estádio com pista afasta o público)

**Pronto quando:** os 6 modelos prontos abrem sem bloqueio, cada regra tem teste e mexer num controle não derruba o fps.

## Fase 24 — Visão e chuva por cadeira ✅ (concluída em 2026-12-08)
- [x] **Etapa 1 — Inclinação "por valor C":** o usuário escolhe 60, 90 ou 120 mm e o código calcula a altura de cada degrau (corte parabólico), pela mesma `rowRise()`
- [x] **Etapa 2 — Mapa de calor da visão:** cor de cada cadeira pelo valor C e pela distância
- [x] **Etapa 3 — Mapa "quem se molha":** ângulo até a borda da cobertura (15° e 30°)
- [x] **Etapa 4 — Câmera sentada:** clicar numa cadeira (botão 💺 ou no mapa) e ver dali, na altura dos olhos, olhando em volta; "Voltar à vista geral" ou Esc; funciona com o modo foto
- [x] **Etapa 5 — Fechamento:** estádio grande: editor 101 fps, mapa da visão 98, mapa de chuva com cobertura total 98, arrastando "Fileiras" com o mapa ligado 60, sentado 103, sentado com mapa 102, sentado no modo foto com torcida lotada 53

**Pronto quando:** o corte gerado bate com a fórmula nos testes e os mapas rodam no estádio grande acima de 50 fps.

## Fase 25 — Planta por superelipse ✅ (concluída em 2026-12-08)
- [x] **Etapa 1 — Geometria:** o oval ganhou o expoente opcional `ovalExponent` (superelipse, 2 = elipse de antes, até 6), em vez de um formato novo (decisão de 2026-12-08); mesmo corte em 8 setores
- [x] **Etapa 2 — Slider "do oval ao retângulo"** (0% a 100%; em 0% o oval volta a ser o de antes)
- [x] **Etapa 3 — Fechamento:** estádio grande em oval: 0% 93 fps, 100% 85, 100% com pista 83, 100% com mapa da visão 85, fundo reto a 100% 91, sentado a 100% 87; arrastando "Cantos" 41 fps no ritmo normal e 30 no rápido (abaixo da meta só no arrasto rápido, igual a "Fileiras"; registrado em ARQUITETURA › Desempenho e em "Outras ideias")

**Pronto quando:** cadeiras desenhadas = capacidade em toda a faixa do slider e o oval atual continua idêntico.

## Fase 26 — Lados independentes (assimetria) ✅ (concluída em 2026-12-08)
- [x] **Etapa 1 — Sobrescrever por lado:** fileiras, inclinação e recuo (`section.override`, opcional). Travas provisórias: só no anel mais alto do lado, e os cantos vizinhos ficam abertos. Estádio grande com o leste diferente: 93 fps parado, 50 arrastando rápido as fileiras do lado
- [x] **Etapa 2 — Cantos de transição** entre dois lados diferentes, sem frestas: canto em rampa (mistura gradual dos dois lados), com cobertura, fachada, escadas, camarotes, placas e mapas acompanhando. Estádio grande com os 4 lados diferentes do anel de cima: 88 fps parado, 49 arrastando no ritmo normal e 39 no rápido; emendas do telhado a 0,1 mm
- [x] **Etapa 3 — Anéis de cima** apoiados lado a lado (`resolveTiers` por setor): o ajuste vale em qualquer anel e os de cima se apoiam nele. Estádio grande com o anel de baixo diferente no leste e no oeste: 87 fps parado; arrastando as fileiras do anel de baixo, 20 a 31 fps (sem lados diferentes já dava 20 a 31: cada mudança no anel de baixo refaz os de cima, uns 320 ms contra 245 ms antes)
- [x] **Etapa 4 — "Paredão de camarotes":** lado reto e alto de camarotes empilhados (1 a 4 andares, REFERENCIAS.md seção 6); fachada, cobertura, escadas, mastros, barras de luz e telões contam com ele. Estádio grande com paredão de 3 andares no leste: 98 fps parado, 40 arrastando os andares
- [x] **Etapa 5 — Fechamento:** novo modelo pronto "Estádio em D" (três lados de três anéis e um lado reto com paredão de 3 andares; 39.518 lugares, viabilidade "Tudo plausível"). Testado: cadeiras desenhadas = capacidade, as 6 rampas encostam nos lados, o paredão encosta nos cantos, a cobertura começa em cima dele, e o link ida e volta. No navegador: 120 fps parado (dia e noite), 68 arrastando as fileiras do lado reto, 73 os andares; vistas de cima, de fora pelos lados e de uma cadeira, sem frestas. Arrastar rápido as fileiras do anel de baixo do estádio grande fica em ~20 fps (registrado em ARQUITETURA › Desempenho)
- [x] **Etapa 6 — Correção: cantos sem rampa** (pedido do dono em 2026-12-08: fileiras tortas perto das pontas). A rampa da Etapa 2 deixava fileiras do canto subindo até 15° ao longo do comprimento e fileiras afinando até sumir. Agora o canto segue por inteiro um dos lados (o construído em mais anéis, depois o mais fundo) e termina numa parede na cor do clube onde encontra o lado menor. Teste novo: toda cadeira na altura do degrau da sua fileira. "Estádio em D": 41.016 lugares (antes 39.518), 117 fps parado, 70 arrastando as fileiras do lado reto

**Pronto quando:** um estádio em "D" monta sem frestas de nenhum ângulo de câmera e a capacidade bate.

## Pausa — teste com pessoas reais ✅ (feita entre 2026-12-08 e 2026-12-10)
- [x] Publicar e testar seguindo `docs/TESTE_COM_USUARIOS.md`; ajustar o plano das próximas fases com o que aparecer (resultado: a Fase 27 abaixo; a Planta livre e as seguintes andaram um número)

## Fase 27 — Melhorias do teste com pessoas ✅ (concluída em 2026-12-11)
- [x] **Etapa 1 — Fileiras retas com cabines de TV e setor VIP:** com cabines de TV ou um trecho de largura de cadeira diferente (VIP, tribuna), fileiras e escadas não podem ficar desalinhadas ou tortas. Causa: as fileiras das cabines eram partidas e cada pedaço refazia os seus corredores (até 2 m fora da linha; 5 m no oval), e os pedaços ao lado da tribuna usavam sempre a regra clássica (no oval, desalinhavam). Agora as cabines só tiram cadeiras, sem partir a fileira, e cada pedaço da tribuna tem a sua regra. O setor VIP inteiro já ficava alinhado. Teste novo nos 3 formatos
- [x] **Etapa 2 — Cores e acabamento da arquibancada:** as cores por anel e por setor já existiam (Fase 11), escondidas em "Mais opções": agora ficam à vista em cada anel. Novo bloco `standFinish`: cor do concreto, cor da mureta e guarda-corpo de vidro, metálico ou concreto (0,80 m, Green Guide 11.4), na frente de cada anel, parando no túnel. Estádio grande: 85 fps com vidro, 82 metálico, 83 concreto
- [x] **Etapa 3 — Desenhos e letras com as cadeiras:** padrões novos "Listras verticais" e "Listras diagonais" (seguem os corredores, abrindo em leque nas curvas) e bloco `seatText`: texto de até 12 caracteres formado pelas cadeiras de um lado, centrado, que encolhe para caber, nunca no setor do escudo de cadeiras. Estádio grande com texto e listras: 83 a 88 fps
- [x] **Etapa 4 — Setor de pé:** tipo de setor "Em pé": sem cadeiras, barra de apoio a 0,90 m em cada fileira (SGSA SG01), corredores no mesmo lugar dos setores com cadeiras, até 4,7 pessoas por m² (Green Guide 2.9). Aviso acima de 25° (SGSA); a FIFA 5.2 aceita setores em pé seguros, então em vez de aviso há uma informação. Estádio grande com o norte inferior em pé: 78.118 → 80.780 lugares (5.701 em pé), 88 fps
- [x] **Etapa 5 — Letreiros externos:** cor das letras, placa de fundo opcional (com cor) e texto livre por lado (até 30 caracteres; vazio = nome do estádio), um letreiro por lado com a largura do seu texto. Estádio grande com os 4 lados: 84 fps de dia, 91 à noite
- [x] **Etapa 6 — Escudo nas laterais:** `crest.sides`: 2 escudos em cada lateral, a um quarto do campo de cada lado do meio, entre a linha e as placas, fora das áreas técnicas e sem pista de atletismo. Arena Compacta: 120 fps
- [x] **Etapa 7 — "Ajustar às normas":** botão no quadro de viabilidade que leva cada medida fora da norma ao valor permitido mais próximo (degrau, corredores, faixa em volta do campo, inclinação de 34° e de 25° no setor em pé, distância de 190 m), num passo só de desfazer, dizendo o que mudou. Estádio grande (oval com pista): de amarelo a verde em 1,7 s, 78.118 → 40.460 lugares (a pista afasta tanto as arquibancadas que metade das cadeiras passava de 190 m)
- [x] **Etapa 8 — Fechamento:** teste de ponta a ponta com tudo ligado no estádio grande (cabines, tribuna, VIP, setor em pé, guarda-corpo de vidro, listras, texto com cadeiras, letreiros com placa e texto livre, escudo atrás dos gols e nas laterais): esquema e link ida e volta, cadeiras desenhadas + pessoas em pé = capacidade, corredores alinhados em todos os lados, "Ajustar às normas" sem mexer em cores, textos e acabamento. No navegador (66.731 lugares, 5.825 em pé): 95 fps parado de dia, 99 à noite, 50 arrastando as fileiras do anel inferior, 56 no modo foto lotado com sombras; "Ajustar às normas" ali: setor em pé 27° → 25° e anel superior 20 → 19 fileiras. Ajuda "?" com uma linha sobre o botão

**Pronto quando:** os cinco pedidos dos testes funcionam no estádio grande sem cair abaixo de 30 fps, e cadeiras desenhadas = capacidade em todos eles.

## Fase 28 — Planta livre (pontos de controle) ✅ (concluída em 2026-12-11)
- [x] **Etapa 1 — Curva fechada** e as distâncias a partir dela; bloqueio de curvas fechadas demais (as fileiras de trás se cruzariam): formato "Livre" com 12 pontos (curva Catmull-Rom centrípeta), setores com os mesmos nomes, bloqueios de curva no campo, curva que volta para trás e dobra para dentro menor que o fundo do estádio. Pontos iniciais numa superelipse (expoente 5): estádio grande 66.654 lugares (arredondado: 65.324), 100 fps, sem bloqueio
- [x] **Etapa 2 — Arrastar pontos** na vista de cima: "Editar a curva" mostra a curva e os 12 pontos; arrasto com a linha ao vivo (95 fps no estádio grande) e as arquibancadas refeitas ao soltar, um passo de desfazer por arrasto; "Voltar ao início"
- [x] **Etapa 3 — Simetria** (espelhar em X, em Z, nos dois ou livre): "Nos dois" (padrão), "Laterais iguais", "Fundos iguais" e "Livre"; os espelhos seguem ao vivo; pontos do eixo ficam no eixo; setores espelhados com as mesmas cadeiras (testado)
- [x] **Etapa 4 — Trava no limite** com o motivo: o ponto para onde a curva entraria no campo, voltaria para trás ou dobraria demais para o fundo do estádio (as mesmas regras dos bloqueios), fica vermelho e mostra o motivo; ao soltar, o quadro nunca fica vermelho pela curva
- [x] **Etapa 5 — Fechamento:** modelo "Estádio da Enseada" (planta livre, lateral oeste reta, "Fundos iguais", 37.372 lugares, sem bloqueio nem aviso); teste de ponta a ponta (`phase28.test.ts`) com um oval, um quase retângulo, uma forma torta feita por arrastos e o modelo: sem bloqueio, cadeiras = capacidade, setores sem fresta, fileiras niveladas, link ida e volta. No navegador, o modelo: 120 fps de dia e à noite, 105 arrastando um ponto, 120 depois de soltar; cobertura e fachada seguem a curva. Linha nova na ajuda "?"

**Pronto quando:** dá para chegar a um oval, a um quase retângulo e a uma forma livre sem bloqueios falsos, e a capacidade bate.

## Fase 29 — Fachadas livres (concluída em 2026-12-12; catálogo em `docs/CATALOGO.md`)
A antiga Fase 29 (envoltória separada) foi **cancelada e retirada** pelo dono em 2026-12-12.
- [x] **Etapa 1 — Limpeza:** escadas externas e envoltória retiradas; estádios e links antigos abrem sem elas
- [x] **Etapa 2 — Base do catálogo:** tipos, `facade.design` no spec, teste que percorre o catálogo inteiro, motores de painéis e mosaico, perfis (reto, abre, fecha, barriga, cintura, ondulado), limite de peças medido
- [x] **Etapa 3 — Galeria:** miniaturas 2D, filtros por nível e tema (o "combina com" depende das coberturas e passou para a Fase 30)
- [x] **Etapa 4 — Motores** de barras e recortes
- [x] **Etapa 5 — Motores** de dobras, linhas e arcos
- [x] **Etapa 6 — As 60 fachadas** em lotes, com o agente `catalogo-arquitetura`
- [x] **Etapa 7 — Fechamento**

**Pronto quando:** as 60 fachadas abrem em todos os formatos de planta, se distinguem na folha de contato e nenhuma deixa o estádio grande abaixo de 30 fps.

**Medido no estádio grande (78 mil lugares, notebook de desenvolvimento):** as 60 fachadas entre 76 e 91 fps; trocar de fachada leva de 63 a 174 ms.

## Fase 30 — Coberturas livres (concluída em 2026-12-13; catálogo em `docs/CATALOGO.md`)
- [x] **Etapa 1 — Pontos da cobertura:** borda de dentro, beiral e altura como dados, com simetria (painel "Forma da cobertura")
- [x] **Etapa 2 — Arrastar e travar:** folga sobre as cadeiras, vão máximo por sistema (`REFERENCIAS.md` §5) e inclinação, com o motivo na tela. Vão: aviso de "nunca construído" acima do maior exemplo real e trava 25% acima dele; subida da borda de até 30° entre pontos (decisões de 2026-12-12)
- [x] **Etapa 3 — Motores** de laje, dobras, ondas e tendas, com 8 coberturas de exemplo (`core/catalog/roofs.ts`)
- [x] **Etapa 4 — Motores** de cabos, arcos, malha, pétalas e trama, com mais 10 coberturas de exemplo e o limite de vão de cada sistema
- [x] **Etapa 5 — As 44 coberturas** em lotes, com o agente, a galeria de coberturas e o "combina com" nas duas galerias
- [x] **Etapa 6 — Fechamento:** escolher outro modelo na galeria tira a cobertura retrátil (ela tem a sua própria opção, c38), com um aviso de como religá-la

**Pronto quando:** qualquer arrasto termina numa cobertura possível, cada sistema tem o seu limite testado e as 44 coberturas funcionam com telões, refletores e chuva por cadeira.

**Medido no estádio grande (78 mil lugares, notebook de desenvolvimento), de noite, com halo de telões, refletores na borda e mapa de chuva:** as 44 coberturas entre 76 e 92 fps; trocar de cobertura leva de 90 a 330 ms. As 19 do último lote também nas plantas retangular, quadrada, oval e livre: entre 85 e 121 fps, sem erros.

## Fase 31 — Animais ❌ (cancelada)
Cancelada em 2026-12-13 (decisão do dono): no teste no navegador, as peças estilizadas ficaram longe da qualidade realista que o projeto pede. Nada dela entrou no código.

## Fase 32 — Terreno e implantação ✅ concluída
- [x] **Etapa 1 — Lote** com limite; o estádio precisa caber
- [x] **Etapa 2 — Balanço sobre a rua**, com aviso
- [x] **Etapa 3 — Estádio rebaixado:** o gramado fica em y = 0 e o nível da rua sobe
  - Preenchimento em volta (pedido do dono, 2026-12-13): **aterro** (Berlim, Michigan), **lago** com passarelas (proposta do BIG) ou **colina** (Quzhou); a escavação aberta saiu.
- [x] **Etapa 4 — Fechamento:** estádio grande com lote, rua ao norte e rebaixado de 10 m com colina: 81 a 86 fps; trocar o preenchimento leva cerca de 10 ms

**Pronto quando:** o lote bloqueia o que não cabe e o estádio rebaixado tem entrada pelo meio da arquibancada.

## Fase 33 — Entorno operacional ✅ concluída
- [x] **Etapa 1 — Grade e catracas** calculadas (`REFERENCIAS.md` §3 e §4)
  - Grade de 2,5 m na borda do lote, da praça ou a 25 m do estádio, aberta onde o público entra; catracas = capacidade ÷ 660 por hora, em 8 blocos com cobertura (no lago, uma por passarela, na calçada). Estádio grande com tudo ligado: 87 a 95 fps.
- [x] **Etapa 2 — Portões** de torcida e saídas
  - Portões de entrada em frente às catracas (nunca menos de 1 m, FIFA 5.1) e 8 portões só de saída entre elas, somando capacidade ÷ (82 pessoas/m/min × 8 min) (SGSA); folhas abertas para fora. Sem portões no lago (a saída é pelas passarelas). Estádio grande: cerca de 100 m de saída, 90 fps.
- [x] **Etapa 3 — Ônibus dos times** e zona mista
  - No lado oeste (o da tribuna e dos vestiários, FIFA 6.1), encostados na parede e ao lado das catracas: duas vagas para ônibus de 14 × 2,6 m (CONTRAN 882), a zona mista entre elas e o estádio e uma cobertura até a porta dos ônibus. Sem lugar (lago, colina, sem arquibancada oeste ou sem espaço), um aviso diz por quê. Cabe nos 8 modelos; 100 fps no estádio grande.
- [x] **Etapa 4 — Área de TV e vagas VIP**
  - Pela categoria UEFA (§4): pátio de TV de 300 a 1.000 m² junto à parede oeste, do outro lado das catracas do meio em relação aos ônibus, com caminhões e antenas; 20 a 150 vagas VIP de 2,5 × 5 m em fileiras com corredor de 5 m, dentro da grade, na metade oeste, fora dos caminhos do público até os portões. Quando não cabe, aviso com quantas faltam. Cabe nos 8 modelos com praça (sem praça, faltam algumas vagas em 2 deles); cerca de 25 ms a mais por edição.
- [x] **Etapa 5 — Transporte** (ponto de ônibus, estação)
  - Ponto de ônibus na calçada de uma rua do lote (oeste primeiro) ou ao lado da rua oeste do entorno: abrigo de 1,2 m e embarque de 1,2 m (WRI Brasil), parada pintada de 2,7 m × 36 m na rua (CET-SP), com um ônibus parado. Entrada do metrô fora da grade (e além da rua oeste do lote), com escada, mureta, cobertura e placa. Sem rua, sem ponto (o painel avisa). FIFA/UEFA não dão números para isso.
- [x] **Etapa 6 — Fechamento**
  - Estádio grande (65 mil lugares) na cidade com tudo ligado: 91 fps (92 sem nada) e o mesmo tempo por edição. Nada se sobrepõe nos 8 modelos, sem praça, com praça e com lote (teste `operationOverlap`). Links antigos abrem iguais. Novo aviso: passarelas do lago estreitas para a saída (4 × 10 m contra a vazão de 82 pessoas/m/min em 8 min). Avisos do lote e do entorno agrupados como "Lote" e "Entorno" no painel.

**Pronto quando:** cada elemento aparece na cena e entra no relatório de viabilidade (ex.: "faltam 12 catracas").

## Fase 34 — Cidade ao redor ✅ concluída
- [x] **Etapa 1 — Orçamento e traçado** (quadras e ruas)
  - Orçamento (`CITY_BUDGET`): estádio grande na cidade, qualidade Alta, tudo ligado: cerca de 90 fps sem a cidade; a cidade pode gastar até 8 ms dos 22 ms de um quadro a 45 fps, com uma chamada de desenho por tipo de peça. Grade de quadras de 92 m e ruas locais de 12 m (8 m de pista e 2 m de calçada, §4) alinhadas ao campo, do núcleo (estádio, praça, estacionamento, lote, grade e transporte) até a paisagem a 600 m; os eixos são avenidas que continuam as ruas do entorno. Liga sozinha no ambiente Cidade. Custo medido: cerca de 3 fps (4 chamadas de desenho).
- [x] **Etapa 2 — Prédios** (lotes por quadra, alturas variadas, janelas acesas à noite)
  - Cada quadra dividida em lotes de 12 a 28 m de frente ao longo das quatro ruas (mínimo legal de 5 m e 125 m², Lei 6.766/79), com o miolo livre. Três tipos: casa (1 a 2 andares, recuada), prédio de fila (3 a 8 andares, no alinhamento) e torre sobre base de 2 andares (9 a 30). Baixos perto do estádio, mais altos longe e na direção do centro da paisagem. Caixa-d'água e casa de máquinas no topo. Sorteio fixo por quadra. Custo medido: cerca de 3 a 5 fps (6 chamadas de desenho), 94 fps de noite.
- [x] **Etapa 3 — Praças e árvores** (árvores com tronco, galhos e cachos de folhas gerados por código; detalhadas perto, simples longe)
  - Cerca de 1 quadra em 8 vira praça (gramado, caminhos em cruz e nas diagonais, espaço no meio, bancos e árvores), nunca duas vizinhas e sempre uma a até 300 m do campo. Árvores nas calçadas pelo manual de arborização de São Paulo (§4): pequenas nas calçadas de 2 m (a cada 9 m), grandes nas avenidas (a cada 13 m), a 5 m das esquinas; uma ou duas nos quintais do miolo. Três espécies (copa redonda, copa alta e estreita, palmeira), com tronco, galhos e cachos de folhas em cartões cruzados com textura desenhada por código; as árvores do entorno também viraram as novas. Custo medido: todas detalhadas, 75 fps (93 sem árvores), 9 chamadas de desenho; a troca por árvores simples pela distância da câmera ficou para a Etapa 4.
- [x] **Etapa 4 — Menos detalhe de longe** (emenda com a paisagem; qualidade Baixa com menos peças)
  - As árvores trocam entre detalhada e simples pela distância da câmera (até 160 m, escolha refeita a cada 15 m andados). Subúrbio: quadras simples na mesma grade, de onde a cidade acaba até 1.400 m, rareando a partir de 1.000 m; a paisagem da Cidade começa depois dele, sem o vazio de antes. Qualidade Baixa: sem as árvores pequenas das ruas e dos quintais, sem caixas-d'água e casas de máquinas, e com 40% das quadras do subúrbio. Medido no estádio grande na cidade com tudo ligado: Alta e Média 85 fps (94 a 97 sem a cidade), Baixa 120 fps (o teto); na rua, 120 fps.
- [x] **Etapa 5 — Fechamento**
  - Estádio grande na cidade com tudo ligado (operação completa, torres de refletores, LED na fachada, telões, rampas de saída): Alta 80 a 82 fps de dia e de noite, na vista alta e de longe; 120 fps na rua; Baixa 120 fps. Bem acima da meta de 45 fps. Os outros cinco ambientes não ganharam cidade nem subúrbio e ficaram entre 85 e 90 fps. Texto de ajuda do ambiente Cidade atualizado.

**Pronto quando:** cidade densa ao redor do estádio grande sem cair abaixo de 45 fps na qualidade Alta.

## Fase 35 — Anel inferior sem pista ✅ concluída
- [x] Pesquisa antes de começar: reformas reais que tiraram a pista de atletismo e aproximaram a arquibancada do campo (distâncias, inclinação, cantos), registradas no `REFERENCIAS.md` §6 (gramado rebaixado cerca de 1,80 m, de ~35 m para ~12 m do campo, ~72 mil para ~85 mil lugares)
- [x] **Etapa 1 — Dados e cálculo** (`core/frontRing.ts`): campo `layout.frontRing` (opcional, só no oval com os dois fundos iguais ao formato); ligar tira a pista, mantém o oval antigo no lugar e sobe o anel inferior `PITCH_DROP` (1,80 m, guardado em `lift` para desligar sem perder nada); as fileiras novas seguem o campo (lados retos, cantos em arco), começam a `FRONT_RING_BASE` (1 m) e param a um corredor (`FRONT_RING_GAP`, 1,2 m, §3) da frente do oval e abaixo da primeira fileira antiga
- [x] **Etapa 2 — Capacidade e viabilidade**: os lugares do anel novo entram na capacidade (mesmo tipo de setor do anel antigo, sem tribuna; com o anel novo, os bancos ficam no nível do campo ou afundados, não na arquibancada); o relatório mostra as fileiras e lugares novos, confere o valor C delas e se as primeiras fileiras antigas veem a beira do campo por cima delas (`checkFrontRing`, `oldFrontSight`). Decisão: as fileiras antigas ficam todas, com aviso quando as primeiras não veem a beira do campo (um anel contínuo que tirasse as tapadas perdia lugares; ver ARQUITETURA)
- [x] **Etapa 3 — Desenho 3D** (`core/frontRingGeometry.ts`, `scene/FrontRing.tsx`): cada fileira nova é um bloco do seu comprimento; a frente da primeira fileira na cor da mureta; guarda-corpo de 1,10 m (§1) onde as costas de uma fileira ficam descobertas; cadeiras em `InstancedMesh` como nas outras arquibancadas; no mapa de visão, as cadeiras do anel inferior consideram as fileiras novas na frente (`cOverFrontRing`). Medido: 115 a 120 fps no oval com o anel novo
- [x] **Etapa 4 — Escadas e acabamento**: correção da Etapa 3 (corredores tortos): cada fileira nova usa o lado ou o arco inteiro para os corredores e só perde as cadeiras onde o oval corta (cortes por x nos lados e, novo, por ângulo nos cantos), então os corredores ficam alinhados de fileira em fileira; escadas nos corredores do anel novo; uma fileira só existe onde a da frente existe, e pedaços com menos de 3 cadeiras saem; piso calçado onde ficava a pista. As escadas do anel novo não continuam as do anel antigo (as fileiras seguem formas diferentes: retângulo arredondado e oval)
- [x] **Etapa 5 — Painel**: no oval, o grupo "Em volta do campo" tem três opções (Com pista, Sem pista, Tirar a pista e aproximar), cada troca é um passo de desfazer e devolve a pista e a altura do anel inferior; slider "Distância da 1ª fileira nova" (mínimo: a faixa ao redor do campo); a opção fica bloqueada com um fundo reto, com o motivo; os bancos dentro da arquibancada saem com aviso
- [x] **Etapa 6 — Fechamento**: ARQUITETURA atualizada; no estádio grande de teste em oval, o anel novo leva de 74.742 para 78.470 lugares, com 96 fps vendo o estádio inteiro e 120 fps de perto; build, testes e lint ok
- [x] Opção no estádio oval: tirar a pista e trazer a borda de dentro do anel inferior para perto do campo, em retângulo, mantendo a forma oval por fora e os anéis de cima; campo um pouco rebaixado; capacidade, visibilidade e viabilidade recalculadas; nome genérico na tela

**Pronto quando:** um estádio oval com pista vira, com uma opção, um estádio sem pista com mais lugares, e os números de capacidade e de visibilidade continuam corretos.

## Fase 36 — Fachada: entradas e acabamento externo ✅ concluída
- [x] Entradas desenhadas na fachada (portais, marquises), ligadas às catracas e portões da Fase 33; acabamento da área externa (piso diferente na frente das entradas, bancos, iluminação de rua, lixeiras)
- [x] Pesquisa (REFERENCIAS §3 e §4, 2026-12-18): marquise de entrada a cerca de 3,4 m [Secundária]; mobiliário na faixa de serviço da calçada, a 0,50 m do meio-fio; sem norma achada para distância entre lixeiras, medidas de banco e postes de praça (serão de aparência)
- [x] **Etapa 1 — Dados e cálculo** (`core/entrances.ts`): campo `operation.entrances` (opcional); um portal na fachada para cada bloco de catracas, na mesma direção, virado para fora da parede, com a largura do bloco (nunca menos de 1 m), vão de 3,4 m (nunca menos de 2,4 m e sempre abaixo do topo da parede), marquise de 3 m; letras A, B, C... dando a volta a partir do fundo norte; desliza pela parede para não bater nas rampas de saída, ou fica de fora com o motivo; nenhum no estádio rebaixado nem onde a fachada passa por cima da rua. Medido: 8 entradas em todos os modelos, com e sem rampas
- [x] **Etapa 2 — Desenho 3D** (`entranceBoxes`, `scene/Entrances.tsx`): moldura de aço (pilares e viga acima da marquise), vão escuro, marquise clara e placa com a letra nas cores do clube (fundo na segunda cor, letra na primeira, porque a parede costuma ser da primeira), em 3 InstancedMesh e um plano por placa; a placa só aparece onde a parede é alta o bastante; tudo 5 cm fora da parede, para não piscar com ela. Correção: nos cantos abertos (estádio retangular) não há parede, então não há portal (motivo 'open'). Medido: 100 a 120 fps
- [x] **Etapa 3 — Piso da frente** (`walkways`): uma faixa de piso claro e quente de cada portal até as catracas e o portão da grade (sem grade, 6 m além das catracas), da largura da marquise no portal, do bloco mais 1,5 m nas catracas e da abertura do portão na grade; 1 cm acima do asfalto, abaixo das faixas pintadas; testado em todos os modelos: não passa sobre os ônibus, a área da TV nem as vagas VIP. Com rampas de saída, a faixa dos cantos passa por baixo da rampa, que desce sobre ela. Medido: 72 a 116 fps
- [x] **Etapa 4 — Mobiliário externo** (`streetFurniture`): postes de 4,5 m a cerca de 15 m um do outro, dos dois lados de cada caminho (entre as catracas e o portão), com a cabeça inclinada sobre o piso e acesa à noite; no meio de cada dois postes, um banco (o mesmo das praças da cidade) de um lado e uma lixeira do outro, trocando de lado; tudo a 0,50 m da borda do piso (§4); nada sobre ônibus, TV, vagas VIP ou rampas (testado em todos os modelos). Medidas de aparência, sem norma achada (§4). Medido: 113 a 120 fps
- [x] **Etapa 5 — Painel**: na seção Entorno, as caixas "Entradas na fachada" e "Mobiliário da área externa" (campo novo `operation.furniture`), cada troca um passo de desfazer; desligadas, com o motivo, sem catracas ou no estádio rebaixado; o mobiliário só liga com as entradas. Correção: sem a grade, o piso das entradas ia só 6 m além das catracas e não cabia mobiliário; agora vai até onde a grade ficaria (borda do lote, da praça, ou 25 m do estádio)
- [x] **Etapa 6 — Fechamento**: ARQUITETURA atualizada; no estádio grande de teste (65.324 lugares) com cidade, grade, catracas, ônibus, TV, transporte, entradas e mobiliário ligados: 8 entradas, 66 postes, 26 bancos e 26 lixeiras, 92 fps vendo o estádio inteiro e 98 fps na altura da rua; build, testes e lint ok

**Pronto quando:** dá para ver, da rua, por onde o público entra no estádio, sem perder fps.

## Fase 37 — Veículos e torcedores detalhados ✅ concluída
- [x] Veículos gerados por código com farol, para-brisa, rodas com calota, retrovisores e linhas das portas (ônibus dos times, ônibus da linha, carros, caminhões de TV)
- [x] Torcedores com variações de corpo, tom de pele, cabelo, roupa, olhos e nariz; detalhe só perto da câmera no modo foto. Modelos esculpidos ou arquivos externos só com aprovação

**Pronto quando:** de perto, veículos e torcedores parecem acabados, e o estádio grande mantém o fps.

- [x] **Pesquisa**: medidas de carro compacto, pneus e altura de faróis (REFERENCIAS §4, "Veículos"); corpo sentado para os torcedores (fonte anotada, usada na Etapa 3)
- [x] **Etapa 1 — Veículos: dados e cálculo**: `core/vehicles.ts` com 4 modelos feitos por código (carro, ônibus dos times, ônibus da linha, caminhão de TV), divididos em 7 partes (lataria, vidro, pneu, calota, farol, lanterna, frisos): 478, 670, 562 e 522 triângulos; `vehiclePlacements` junta todos os veículos do entorno (ônibus dos times com as portas para a zona mista, ônibus da linha com as portas para a calçada, carros estacionados de frente para a linha do meio das vagas)
- [x] **Etapa 2 — Veículos na cena**: `scene/Vehicles.tsx` desenha todos os veículos com 7 InstancedMesh por tipo (a lataria com a cor de cada um); as caixas antigas saíram de `perimeterBoxes`, `transportBoxes` e `SurroundingElements`. À noite, os ônibus (motor ligado) acendem faróis, letreiro e lanternas; carros e caminhões estacionados ficam apagados. Estádio grande de teste com tudo ligado (620 carros, 8 caminhões, 3 ônibus): 82 fps vendo o estádio inteiro (antes 92), 101 a 120 fps de perto
- [x] **Etapa 3 — Torcedores: variações**: cada torcedor com altura sentado e ombros sorteados entre os percentis 5 e 95 (REFERENCIAS §1, "Corpo sentado"), cabeça de tamanho um pouco diferente, 8 tons de pele (eram 5), cabelo curto, comprido, careca ou boné (bonés na maioria nas cores do clube), em 7 cores de cabelo. Um segundo sorteio separado: quem senta onde e as camisas continuam iguais às de antes. Estádio grande, modo foto, lotado, vendo o estádio inteiro: 51 fps com sombras e 55 sem (antes 60 com sombras); de perto, 100 a 118 fps
- [x] **Etapa 4 — Torcedores de perto no modo foto**: até 800 torcedores por arquibancada, a menos de 30 m da câmera, ganham braços (mangas na cor da camisa, antebraços e mãos na cor da pele), pescoço, nariz e olhos; escolhidos de novo quando a câmera para. De perto: cerca de mil torcedores detalhados, 103 a 119 fps; vendo o estádio inteiro, nenhum (50 fps, igual à Etapa 3)
- [x] **Etapa 5 — Fechamento**: ARQUITETURA atualizada; estádio grande de teste (65.324 lugares) com cidade, estacionamentos e todo o entorno ligado: editor 82 fps vendo o estádio inteiro e 87 na rua; modo foto com torcida lotada e sombras: 40 fps vendo o estádio inteiro (o caso mais pesado: cidade, 620 carros e 61 mil torcedores juntos; acima do limite de 30) e 72 fps de perto; build, testes e lint ok

## Fase 38 — Materiais realistas (só no modo foto) ✅ concluída
- [x] Texturas geradas por código, ambiente gerado por código (sem baixar céu de servidor externo), oclusão de ambiente e brilho; qualquer dependência nova só com aprovação (nenhuma foi preciso)

**Pronto quando:** o editor mantém o fps atual e o modo foto fica visivelmente melhor.

- [x] **Pesquisa**: cor medida, aspereza e metal dos materiais do estádio, e o custo da oclusão de ambiente e do brilho (REFERENCIAS §7, "Materiais (PBR)")
- [x] **Etapa 1 — Dados dos materiais**: `core/materials.ts` com a tabela `SURFACES` (concreto, plástico das cadeiras, aço, vidro, membrana, grama, asfalto, piso, pintura de carro, pneu) e as texturas por código (`detailTexture`: poros do concreto, grão e pedrinhas do asfalto, trama da membrana; repetem sem emenda), com os pixels para cor e aspereza
- [x] **Etapa 2 — Materiais no modo foto**: `SurfaceMaterial` usa o material simples no editor e o realista no modo foto (concreto da arquibancada, cadeiras, cobertura e treliças, fachada, gramado e piso, veículos com pintura envernizada, vidro e pneu); a textura de detalhe sai da posição no mundo (sem coordenadas de textura); `PhotoEnvironment` gera por código o céu refletido (dia, pôr do sol, noite), entregue a cada material, e o chão reflete menos para não ficar cinza. Medido no estádio grande com cobertura, cerca e veículos: editor 95 fps (igual), modo foto 45 → 42 fps
- [x] **Etapa 3 — Oclusão de ambiente e brilho**: caixa "Acabamento realista" na barra do modo foto (ligada ao entrar, menos na qualidade Baixa) liga os materiais da Etapa 2 e os efeitos do próprio three.js (`EffectComposer`, `GTAOPass`, `UnrealBloomPass`, `OutputPass`, `FXAAPass`; nenhuma dependência nova). A oclusão é calculada quando a câmera para e reaproveitada (recalculada uma vez por segundo), e sempre nova na foto salva; sem vidro, cones de luz e céu. Brilho só ao pôr do sol e à noite. Medido no estádio grande com cobertura, cerca, veículos e torcida lotada: modo foto sem o acabamento 45 a 50 fps; com ele, 35 movendo e 32 parado (a primeira versão, com a oclusão em todo quadro, dava 20; 4 amostras por pixel para suavizar bordas custavam um terço do fps e foram trocadas pelo FXAA)
- [x] **Etapa 4 — Fechamento**: ARQUITETURA atualizada em cada etapa; no estádio grande de teste (65.324 lugares) com cobertura, cerca, ônibus, TV e VIP: editor 95 fps antes e depois da fase (o editor não usa nada disto); modo foto com torcida lotada e sombras, 45 a 50 fps sem o acabamento e 32 a 35 com ele; build, testes e lint ok

## Fase 39 — Postes de luz nas ruas, praças e em volta do estádio ✅ concluída
- [x] Pedido do dono (2026-12-18): à noite, postes acesos nas ruas, nas praças e no entorno do estádio; de dia os postes ficam, apagados

**Pronto quando:** à noite, ruas, avenidas, praças, estacionamentos e a volta do estádio têm luz, sem derrubar o fps.

- [x] **Pesquisa**: altura e distância dos postes de rua e de pedestre (REFERENCIAS §4, "Postes de iluminação")
- [x] **Etapa 1 — Onde ficam os postes**: `core/streetLights.ts` (`streetLights(spec, capacity)`): postes de rua (8 m a cada 24 m) numa fileira por rua local e de avenida (10 m a cada 30 m) dos dois lados, no meio-fio; nas praças da cidade, ao lado dos caminhos; nas vias do entorno, dos dois lados, desencontrados; em volta dos estacionamentos; e em volta do estádio (na praça, ou junto à linha da grade sem praça). Nenhum sobre rua, vaga, árvore, banco, ônibus, TV, VIP, rampa, catraca ou caminho de entrada; um poste bloqueado desliza até 4,5 m na fileira. No estádio grande com a cidade inteira: 986 postes, calculados em cerca de 0,1 s; nenhuma rua sem poste, maior vão de 29 m
- [x] **Etapa 2 — Desenho**: `lampMatrices` (core) põe poste, braço, cabeça e mancha de luz de cada poste; `scene/StreetLights.tsx` desenha com 4 InstancedMesh. De dia só os postes (apagados); com a noite (`nightAmount`) as cabeças acendem e as manchas (disco suave, somado ao chão, sem luz de verdade) aparecem; de dia as manchas nem são desenhadas. Medido no estádio grande com a cidade inteira: editor à noite 65–69 fps, de dia 64; modo foto com acabamento realista, noite e torcida lotada: 28–30 fps com ou sem os postes (os postes não pesam; o limite vem do modo foto realista com a cidade, como na Fase 38)
- [x] **Etapa 3 — Painel**: caixa "Postes de luz" em Iluminação, ligada por padrão (`lighting.streetLights` só é gravado como `false`; estádios antigos ganham postes). Não há caso bloqueado, então não há motivo a mostrar. Medido à noite com a cidade inteira (915 postes): 68 fps com postes, 70 sem
- [x] **Etapa 4 — Fechamento**: ARQUITETURA atualizada em cada etapa; estádio grande com a cidade inteira à noite: editor 65 a 70 fps com ou sem os postes; modo foto com acabamento realista e torcida lotada: 28 a 30 fps, igual com ou sem os postes (limite do modo foto realista com a cidade, já da Fase 38); build, testes (1.826) e lint ok

## Fase 40 — Foto realista no Gemini ✅ concluída
- [x] Pedido do dono (2026-12-18), feito antes do path tracing (que vira a Fase 41, parada)

**Decisão (2026-12-18):** sem backend, sem chave de API e sem dependência nova. O site não gera a imagem: prepara a foto e um texto pronto, e o usuário gera no Gemini com a própria conta, de graça. Substitui a ideia "Imagem artística por IA" de "Outras ideias".

**Pronto quando:** no modo foto, um clique em "Foto realista no Gemini" abre o Gemini, baixa a foto e copia um texto que mantém o estádio fiel; a janela explica os 3 passos.

- [x] **Etapa 1 — Texto pronto**: `core/colorNames.ts` (`colorName`: o nome em português mais próximo, numa lista de 29, medido em Lab) e `core/geminiPrompt.ts` (`geminiPrompt(spec, { time, crowd })`): pedido de manter exatamente câmera, formato, anéis, cobertura, fachada, mastros e cores; descrição a partir dos dados (só o que a cena desenha: cobertura por setor conta, refletores impossíveis não entram); cena; realismo permitido; proibições. No máximo 1.500 caracteres: se passar, tira as descrições do catálogo e depois encurta nomes muito longos. Só os nomes do spec, cores só por nome
- [x] **Etapa 2a — O clique**: botão "Foto realista no Gemini" ao lado de "Salvar foto". `core/geminiPhoto.ts` (`runGeminiPhoto`) fixa a ordem: copiar, tirar e baixar a foto, abrir o Gemini; tudo dentro do clique e antes da aba nova (depois dela a página perde o foco, a cópia pode ser recusada, e a aba do site, em segundo plano, não desenha quadros). Por isso a foto é tirada na hora (`photoCaptureState`, a mesma imagem e o mesmo nome de "Salvar foto"). Testado no navegador: foto baixada com a cena, texto na área de transferência, Gemini aberto por último; "Salvar foto" continua igual
- [x] **Etapa 2b — A janela**: `ui/GeminiDialog.tsx` com os 3 passos (e o nome do arquivo baixado), o texto num campo editável, "Copiar de novo" (copia o texto como está no campo; se falhar, deixa o texto selecionado para o Ctrl+C), o aviso de interpretação e de limite diário, e um aviso no topo se a cópia do clique falhou. Esc ou "Fechar" fecham só a janela (o modo foto continua). Testado no navegador: editar e copiar de novo, Esc, cópia recusada e Fechar
- [x] **Etapa 3 — Teste com o dono**: 3 estádios no Gemini; frases de reforço para o que a IA mudar
  - Caldeirão Oval (2026-12-18): estádio e entorno próximo muito bons (a IA pôs entradas, grade e estacionamento, aprovados); os prédios da cidade ficaram como blocos de 3D. Ajuste: uma frase de realismo por ambiente (na cidade, prédios reais na mesma posição e altura), detalhes do entorno próximo permitidos, proibição só de mudar a estrutura do estádio; um degrau a mais de encurtamento (telões sem lugar) para o estádio mais cheio
  - Arena Moderna e Estádio do Deserto (2026-12-18): bons, sem reforço novo. Ainda não descritos com palavras (aparecem só na foto): paredão de camarotes, decoração, letreiro, escudo, placas, bancos e cores por anel ou setor; reforçar se um teste mostrar a IA mudando-os
- [x] **Etapa 4 — Fechamento**: ROADMAP, ARQUITETURA (decisão, regra dos nomes e cada etapa) e VISAO (a foto realista existe, via Gemini); build, testes (1.844) e lint ok. Fase 41 (path tracing) cancelada pelo dono no mesmo dia

## Fase 41 — Foto realista (path tracing) ❌ (cancelada)
Cancelada em 2026-12-18 (decisão do dono), depois da Fase 40: a foto realista feita no Gemini já atende. O path tracing pedia uma dependência nova (`three-gpu-pathtracer`) e seria lento no notebook. Nada dele entrou no código.

## Fase 42 — Anel inferior remodelado (no lugar do anel novo da Fase 35) ✅ concluída
Correção pedida pelo dono em 2026-12-18: tirar a pista não deve criar um anel a mais na frente do oval, e sim **remodelar o anel inferior**. Caminho escolhido ("jeito 1"):
- **Um anel só.** A frente (1ª fileira) segue o campo: retângulo de cantos arredondados, à distância escolhida no painel.
- **O fundo continua no oval**, onde o anel antigo terminava e na mesma altura: os anéis de cima não mudam.
- **As fileiras do meio** fazem a transição aos poucos, do retângulo ao oval. Mesmo número de fileiras em volta toda (fundo nivelado); os degraus têm a profundidade do anel onde ele é mais estreito (perto dos cantos) e ficam mais fundos nas laterais e, mais ainda, atrás dos gols.
- Saem o corredor, o anel separado e o rebaixamento do gramado; o anel é desenhado pela mesma máquina das arquibancadas (forma, cadeiras, corredores, escadas e capacidade).
- Estádios salvos com o anel da Fase 35 abrem já remodelados.

Etapas:
- [x] **Etapa 1 — Forma e dados:** a planta de transição (`sectionPlan.ts` `ringPlan`), o anel refeito em `frontRing.ts` (`withFrontRing`, `withFrontRingSetback`, `upgradeFrontRing`), capacidade e aviso, testes e primeira imagem.
- [x] **Etapa 2 — Conferência de cadeiras, corredores, escadas, túneis e cobertura** no anel remodelado, nos modelos ovais. Testes: as cadeiras desenhadas são as contadas, nenhuma se sobrepõe, toda seção tem escadas, túnel (lateral e canto) e vomitórios cortam o anel. No navegador: cantos, túnel, beira do campo, cobertura do Olímpico e barras de luz do Caldeirão sem defeitos, 80–100 fps.
- [x] **Etapa 3 — Visão, painel e mapa:** achado: com a frente a 8 m em volta toda, atrás dos gols o valor C ficava abaixo de zero (fileiras fundas e quase planas, porque a subida total é fixa). Decisão do dono (2026-12-18): **frentes diferentes**, cada parte o mais perto que cumpre a norma (C ≥ 60 mm), calculado sozinho, com o gramado rebaixado 1,8 m. Os degraus são "pela visão", feitos para atrás dos gols. Olímpico: frente a 10 m das laterais e 11,5 m dos gols, 53.766 → 56.390 lugares; padrão oval 24.058 → 26.908; Caldeirão 46.198 → 50.632. No painel, o anel inferior remodelado só se descreve (fileiras, degraus, distâncias, valor C); "Distância mínima da 1ª fileira" afasta a frente; lados com medidas próprias ficam bloqueados. O mapa de visão usa o valor C de cada parte.
- [x] **Etapa 4 — Fechamento:** ROADMAP, ARQUITETURA (decisão que substitui a da Fase 35, e a da visão) e REFERENCIAS §6 (onde o número é usado); build, testes (1.834) e lint ok.

## Fase 43 — Câmera sentada: andar de cadeira em cadeira ✅ concluída
Pedido do dono em 2026-12-18 (estava em "Outras ideias"). Sentado numa cadeira (Fase 24), as setas do teclado levam à cadeira vizinha:
- **← e →**: a cadeira ao lado na mesma fileira, à esquerda ou à direita de quem está sentado olhando o campo; pulam o corredor e passam para o setor vizinho.
- **↑ e ↓**: a fileira de trás ou da frente, na cadeira mais próxima; da última fileira sobe para a primeira do anel de cima, e da primeira desce para a última do anel de baixo.
- A direção da cabeça é mantida ao trocar de cadeira; o resumo da cadeira se atualiza; as setas não agem enquanto se digita no painel; funcionam no modo foto.
- Nada vai para o arquivo do estádio nem para o link.

Etapas:
- [x] **Etapa 1 — Cálculo:** `core/seatWalk.ts`: `stadiumSeats` faz as cadeiras do estádio como a cena faz (mesmo modelo e índice, então a cadeira achada é a desenhada) e `nextSeat` acha a vizinha de cada seta: ← → a mais perto na mesma fileira, do lado daquela mão de quem olha o campo (dentro de 60°, pulando corredor, túnel e canto vazio); ↑ ↓ a mais perto na fileira de trás ou da frente (até 4 m), e da última fileira a primeira do anel de cima (até 25 m). No Olímpico remodelado: 56.390 cadeiras em 37 ms e cada seta em 0,03 ms; a fileira dá a volta inteira.
- [x] **Etapa 2 — Teclas e tela:** ação `move` no `useSeatViewStore` (a lista de cadeiras é refeita só quando o estádio muda; `keepHead` diz se a troca veio de uma seta), setas em `ui/useSeatWalkKeys.ts` (usado no `App`, então funcionam também no modo foto; não agem em campos, sliders, listas e janelas), dica no `SeatViewBar`, cabeça mantida no `SeatCamera` (o ponto de giro anda junto com os olhos). No navegador, no Olímpico remodelado: andar na fileira, subir até a última fileira do anel de cima, a direção da cabeça igual antes e depois, o slider do painel não troca a cadeira, no modo foto troca; 94 a 99 fps.
- [x] **Etapa 3 — Fechamento:** ROADMAP e ARQUITETURA (pasta `core` e a seção da câmera sentada); build, testes (1.849) e lint ok.

## Fase 44 — Página inicial e tipografia ✅ concluída
Pedido e decisões em `docs/HOME.md` (aprovado em 2026-12-19, com ajustes). Uma home em `/` antes do construtor (abertura com letreiro de imagens e botão magnético, seção com um estádio 3D "impresso", rodapé) e fontes novas livres (Michroma e Saira) na home e no construtor. Sem Tailwind, shadcn nem biblioteca de rotas; as referências do 21st.dev (`docs/referencias-home/`) são só visual e técnica.

Etapas:
- [x] **Etapa 1 — Rotas e divisão de código:** feito: `navigation/page.ts` (7 testes), `navigation/navigate.ts`, `Root.tsx`, `BuilderEntry.tsx` (o `startApp` saiu do `main.tsx`), `persistence/linkHash.ts`, home provisória, "← Início" no painel e `vercel.json`. No site compilado: `/` mostra a home sem baixar o construtor (224 KB contra 1,7 MB); o botão, recarregar em `/construtor`, "← Início" e o "Voltar" do navegador, um link antigo `/#s=` (abre, avisa, vira `/construtor` e continua ao recarregar), um link colado na home e um caminho desconhecido funcionam. Plano original: função pura que escolhe a página pelo caminho e pelo `#` (com testes); home provisória em `/`; construtor em `/construtor` carregado sob demanda, com `startApp` só nele; link `#s=` em qualquer caminho abre o construtor e o endereço vira `/construtor`; link colado na home abre o construtor; `vercel.json`; link "Início" no painel. Pronto quando: testes passam; `/`, `/construtor` e um `/#s=` antigo fazem o certo, também ao recarregar; o build mostra que a home não baixa o construtor.
- [x] **Etapa 2 — Fontes:** woff2 da Michroma e da Saira (só letras latinas) e as licenças em `public/fonts/`; Michroma no nome do estádio, títulos e capacidade; Saira no resto. Pronto quando o dono aprovar os prints do painel antes e depois.
- [x] **Etapa 3 — Paleta e abertura:** 2 paletas em prints; letreiro de imagens em CSS próprio (versão sem WebGL e quadro parado com movimento reduzido); botão magnético; textos; lista de 12 a 15 enquadramentos para o dono capturar. Pronto quando funciona com as fotos, por teclado e no celular, a 50 fps ou mais. *(Paleta escolhida em 2026-12-19: grafite com verde gramado. Letreiro e botões prontos; fechada com 12 fotos provisórias feitas por script no modo foto: trocar pelas fotos do dono quando chegarem, e refazer `public/og-image.jpg`.)*
- [x] **Etapa 4 — Estádio 3D:** feito: `core/showcase.ts` (Estádio Olímpico pelo gerador de verdade: arquibancadas, cobertura, fachada quando há e as cadeiras da mesma lista da câmera sentada; números da home por `homeFacts`, 6 testes), `home/showcase/` (cena em `three` direto, impressão em pontilhado, giro lento, inclinação com o ponteiro, arrastar e setas; 5 testes) e `home/ShowcaseSection.tsx` (baixa o código ao rolar a página). No navegador: 120 fps, nada desenhado fora da tela, parado com movimento reduzido, foto `public/home/estadio-3d.webp` sem WebGL, celular ok. Plano original: cena leve a partir de um modelo pronto (arquibancadas, cadeiras em instancing, cobertura, fachada), acabamento impresso, rotação lenta, inclinação com o ponteiro, arrastar para girar, texto com números tirados do código, imagem para quem não tem WebGL. Pronto quando roda a 50 fps ou mais, pausa fora da tela e com a aba escondida, e todo número vem de função testada.
- [x] **Etapa 5 — Rodapé e prévia de link:** feito: `home/HomeFooter.tsx` (Começar, Modelos prontos, Como funciona, aviso de estádios fictícios, "Criado por Erick Silva" com o ícone do LinkedIn em SVG, crédito das fontes) e `index.html` (título, descrição, `og:image` em `public/og-image.jpg`, 1200×630). Contraste 17,4, 7,7 e 11,4 para 1; teclado e celular ok. Plano original: rodapé (links, aviso de estádios fictícios, menção ao criador) e `index.html` (título, descrição, `og:image`). Pronto quando acessível por teclado e com bom contraste.
- [x] **Etapa 6 — Fechamento:** feito: ver o resultado abaixo; o teste das ruas de todos os modelos ganhou 20 s de limite (passava de 5 s com a máquina ocupada). Plano original: fps da home e do construtor, celular, links antigos no site publicado, build, testes, lint, ROADMAP, ARQUITETURA e VISAO, envio.

**Pronto da fase:** quem abre o site vê a home, entra no construtor pelo botão, um link `#s=` antigo abre direto o estádio compartilhado (também ao recarregar), e a home roda a 50 fps ou mais no notebook de desenvolvimento.

**Resultado (2026-12-19, notebook de desenvolvimento):** home a 115–120 fps (abertura e estádio 3D), construtor a 115 fps e o estádio grande (65.324 lugares) a 95 fps; a primeira tela baixa 244 KB (78 KB compactado) e o código do 3D só ao rolar; build, testes (1.881) e lint ok. Os números da home contam o que as galerias mostram (60 fachadas e 44 coberturas). Pendente: as fotos do dono para a abertura (hoje 12 provisórias).

## Outras ideias
- Cobertura independente, apoiada em poucos pontos, cobrindo também uma praça (`REFERENCIAS.md` §5)
- Desempenho: arrastar rápido um slider que reconstrói a geometria do oval grande (Fileiras, Cantos) fica perto de 30 fps, e o das fileiras do anel de baixo de um estádio de 3 anéis, perto de 20 (Fase 26); reconstruir só os setores que mudaram, ou esperar o arrasto terminar para refazer as cadeiras
- Aviso de chuva no quadro de viabilidade (ex.: "40% das cadeiras com pouca proteção")
- Mapa da visão: conferir se a borda do anel de baixo esconde parte do campo para o anel de cima
- Pintura de cadeiras (letras e desenhos na arquibancada)
- Galeria pública (exige backend)
- Desafios opcionais
- Corredor de 1,2 m: hoje o corredor desenhado tem 1,0 m (`AISLE_WIDTH`) e a norma pede no mínimo 1,2 m (`REFERENCIAS.md` §3, FIFA 2.3); mudar altera a capacidade de todos os estádios e links
- Imagem por IA gerada dentro do site: paga e com limite, só se houver demanda no futuro (exige backend, chave de API e custo por imagem). Hoje a foto realista é feita no Gemini pelo próprio usuário (Fase 40)
