# Arquitetura

## Visão geral

```
StadiumSpec (dados)  ──►  src/core (funções puras)  ──►  src/scene (three.js / R3F)
       ▲                                                         │
       │                                                         ▼
 src/store (zustand)  ◄──────────  src/ui (painel de edição)    tela
       │
       ▼
 src/persistence (localStorage + link compartilhável)
```

- **StadiumSpec** é a única fonte da verdade sobre o estádio.
- **core** transforma o spec em números: posições de cadeiras, vértices da arquibancada, capacidade.
- **scene** desenha o resultado do core. Não decide nada sozinha.
- **ui** edita o spec pela store.
- **persistence** salva e carrega o spec.

## Estrutura de pastas

```
src/
  core/
    spec.ts            # tipos + schema zod do StadiumSpec + spec padrão
    capacity.ts        # cálculo de capacidade (com testes)
    standGeometry.ts   # gera vértices da arquibancada (perfil de degrau)
    seatLayout.ts      # gera matrizes de posição das cadeiras
    tierLayout.ts      # empilhamento dos anéis (posições relativas → absolutas)
    tierLimits.ts      # limites dos controles do painel + criação de anéis novos
    meshBuilder.ts     # ajudante de triângulos + varrer perfis ao longo de um caminho visto de cima
    sectionPlan.ts     # planta de cada lado/canto conforme o formato (caminho + pernas de cadeiras, com testes)
    ovalLayout.ts      # onde ficam as elipses do formato oval (com testes)
    track.ts           # pista de atletismo: medidas oficiais e triângulos (com testes)
    migrateSpec.ts     # converte estádios de versões antigas (com testes)
    roofGeometry.ts    # onde fica a cobertura de cada setor e seus triângulos (com testes)
    cameraFraming.ts   # tamanho do estádio e distância da câmera para caber na tela (com testes)
    history.ts         # desfazer/refazer (função pura)
    testStadiums.ts    # estádios prontos para testes (ex.: ~67 mil lugares)
    constants.ts       # medidas padrão (campo, cadeira, degrau)
    fieldLines.ts      # linhas pintadas do campo como formas simples (com testes)
  store/
    useStadiumStore.ts
    useNoticeStore.ts  # avisos na tela (fora do estádio: não vão para o link nem para o desfazer)
    useWelcomeStore.ts # tela inicial aberta ou fechada
    useCameraStore.ts  # pedidos dos botões de câmera para a cena (fora do estádio)
  scene/
    StadiumCanvas.tsx  # <Canvas>, câmera, luzes, controles
    CameraFraming.tsx  # enquadra o estádio quando um estádio inteiro chega (ou no botão ⌖)
    CameraZoom.tsx     # zoom suave dos botões + e −
    Field.tsx
    Stand.tsx          # um setor de arquibancada (degraus, mureta, parede de trás + cadeiras instanciadas)
    Roof.tsx           # cobertura (laje + parede de fundo)
    toBufferGeometry.ts # converte os triângulos de core/ em geometria do three.js
  ui/
    EditorPanel.tsx
    TierControls.tsx
    ClubIdentity.tsx
    CapacityBadge.tsx
    SectionToggles.tsx # mapa 3x3 para ligar/desligar lados e cantos
    SliderControl.tsx  # controle deslizante reutilizável
    RoofControls.tsx   # seção "Cobertura" do painel
    ShapeControls.tsx  # seção "Formato do estádio" do painel
    ClubIdentity.tsx   # seção "Clube": nomes e cores do clube
    SectionSeatColors.tsx # cor das cadeiras por setor (em "Mais opções" do anel)
    NameField.tsx      # caixa de texto que salva ao sair (um passo no desfazer)
    ColorField.tsx     # seletor de cor com rótulo
    ShareControls.tsx  # botões "Copiar link" e "Novo estádio"
    Notice.tsx         # caixa de aviso sobre a cena
    WelcomeScreen.tsx  # tela inicial (primeira visita e botão "?")
    CameraButtons.tsx  # botões + (aproximar), − (afastar) e ⌖ (ver o estádio inteiro)
    format.ts, labels.ts, editor.css
  persistence/
    specJson.ts        # texto JSON <-> spec validado pelo zod
    shareLink.ts       # spec <-> link compactado (#s=...)
    localSave.ts       # salvar/ler no localStorage
    autoSave.ts        # salvamento automático (1 s depois da última mudança)
    startup.ts         # decide qual estádio abrir (função pura, com testes)
    welcome.ts         # lembra se a tela inicial já foi vista (stadium-builder:welcome-seen)
  startApp.ts          # liga a decisão de abertura ao navegador e às stores
  App.tsx
  main.tsx
```

## Modelo de dados: StadiumSpec

Versão atual: **2** (Fase 10). Toda mudança de formato sobe o campo `version`, e `core/migrateSpec.ts` converte os formatos antigos (ver "Crescimento do StadiumSpec").

```ts
type Side = 'north' | 'south' | 'east' | 'west';    // north = +X, south = −X (atrás dos gols); east = +Z, west = −Z
type Corner = 'ne' | 'nw' | 'se' | 'sw';
type SectionPlacement =
  | { kind: 'side'; side: Side }
  | { kind: 'corner'; corner: Corner };

interface Section {
  id: string;
  placement: SectionPlacement;
  enabled: boolean;
  seatColor?: string;        // sobrescreve a cor padrão das cadeiras
  seating?: 'popular' | 'vip'; // tipo de setor (Fase 11); sem o campo = popular
  tribune?: { width: number; color?: string }; // só lados: tribuna de honra no meio (10 a 40 m); cor padrão = secundária do clube
  seatModel?: 'simple' | 'highBack' | 'armchair'; // modelo da cadeira; sem o campo = padrão do tipo
}

interface Tier {                // um "anel"
  id: string;
  level: 0 | 1 | 2;             // 0 = inferior
  rows: number;                 // fileiras (ex.: 5 a 60)
  rowDepth: number;             // profundidade de cada degrau em metros (padrão 0.8)
  riserHeight: number;          // altura do degrau em metros (padrão 0.4) — define a inclinação; na progressiva, é a da 1ª fileira
  rake: 'constant' | 'progressive';  // inclinação constante ou progressiva (mais íngreme no alto) — v2
  topRiserHeight: number;       // altura do degrau da última fileira quando rake = 'progressive' — v2
  baseHeight: number;           // nível 0: altura da primeira fileira em relação ao gramado
                                // níveis 1-2: vão vertical acima do último degrau do anel de baixo
  setback: number;              // nível 0: distância horizontal entre a linha do campo e a primeira fileira
                                // níveis 1-2: recuo atrás da última fileira do anel de baixo (0 = encostado;
                                //   negativo = balanço sobre o anel de baixo, até −10 m)
  aisleEvery: number;           // a cada N cadeiras, um corredor
  sections: Section[];          // lados e cantos cobertos por este anel
}

interface Roof {
  coverage: 'none' | 'partial' | 'full';   // parcial = metade de trás das arquibancadas
  sectionCoverage?: Partial<Record<'north' | 'south' | 'east' | 'west' | 'ne' | 'nw' | 'se' | 'sw', 'none' | 'partial' | 'full'>>;
                                           // setores com cobertura própria (Fase 10); os outros seguem `coverage`
  style: 'flat' | 'metal' | 'membrane' | 'arch'; // Fase 12: laje, chapa metálica, membrana, arco
  material?: 'opaque' | 'translucent';  // Fase 12; sem o campo = opaca
  structure?: 'truss' | 'masts';      // Fase 12; sem o campo = nenhuma (a parede de trás segura)
  reach?: 1 | 2;                           // Fase 12: quantos anéis, de cima, a cobertura alcança; sem o campo = todos
  retractable?: { closed: boolean };      // Fase 12: cobertura retrátil sobre o campo (aberta/fechada)
  color: string;
}

type EndStyle = 'same' | 'closed' | 'open';   // igual ao estádio | reto com cantos fechados | reto com cantos abertos

interface Layout {               // formato do estádio inteiro (v2) — o mesmo para todos os anéis
  shape: 'rounded' | 'rectangular' | 'square' | 'oval';
  ovalEndSpace: number;         // só no oval: espaço extra atrás dos gols, com mínimo automático
  track: { enabled: boolean; color: string };   // só no oval: pista de atletismo
  ends?: { north: EndStyle; south: EndStyle };  // fundos com estilo próprio (Fase 10); sem o campo = 'same'
}

interface StadiumSpec {
  version: 2;
  meta: {
    stadiumName: string;
    clubName: string;
    colors: { primary: string; secondary: string; seat: string };
  };
  field: {
    length: number;             // padrão 105
    width: number;              // padrão 68
    runoff: number;             // faixa ao redor do gramado (padrão 5)
  };
  layout: Layout;
  tiers: Tier[];
  roof: Roof;
  goals?: { netStyle: 'box' | 'veil'; netColor: string }; // Fase 13; os gols sempre aparecem; sem o bloco = rede retangular branca
  pitch?: { pattern: 'plain' | 'stripes' | 'checker' | 'circles' }; // Fase 13: desenho do cortador no gramado; sem o bloco = liso
  boards?: { kind: 'static' | 'led'; texts: string[]; background: string; textColor: string; tierStrips?: true }; // Fase 13: placas em volta do campo; 1 a 6 textos de até 20 letras; sem o bloco = sem placas
  benches?: {                   // Fase 18: bancos de reservas; sem o bloco = sem bancos
    style: 'pitch' | 'sunken' | 'stand'; // nível do campo | afundado | na arquibancada
    seats: number;              // assentos por banco (os dois bancos são iguais)
    seatModel: 'shell' | 'armchair'; // concha esportiva | poltrona
    color?: string;             // cor dos assentos; sem o campo = cores do clube
    distance: number;           // metros entre a linha do meio e a ponta de dentro da área técnica de cada banco
  };
}
```

Os níveis dos anéis devem ser 0, 1, 2 em sequência, sem repetir nem pular (validado no schema).

Todo spec que entra no app (do localStorage ou de um link) **passa pela validação zod**. Se for inválido, o app avisa o usuário e nunca joga fora o estádio salvo (ver "Persistência").

## Como a arquibancada é gerada

**Planta de cada setor (Fase 10):** `core/sectionPlan.ts` descreve cada lado ou canto visto de cima, conforme o formato do estádio. Para cada distância d do campo, ele dá o **caminho** (`path(d)`: os pontos por onde a arquibancada passa) e as **pernas de cadeiras** (`seatLegs(d)`: retas ou arcos onde as cadeiras de uma fileira ficam). Degraus e cobertura são "varridos" ao longo do caminho (`sweepAlongPath` e `pathSurface` em `meshBuilder.ts`); cadeiras e capacidade usam as mesmas pernas, por isso as cadeiras desenhadas sempre batem com a capacidade, em qualquer formato (há teste para isso).
- **Arredondado:** canto em arco de 90°.
- **Quadrado:** canto em "L" em volta da bandeirinha; cada perna deixa uma cadeira de folga na quina, para as cadeiras das duas pernas não se encostarem.
- **Oval:** cada fileira é uma elipse em volta do centro do campo (`core/ovalLayout.ts`). Uma fileira à distância d tem semieixos `comprimento/2 + d + oval.x` e `largura/2 + d + oval.z`. O `oval.x` vem do slider "Espaço atrás dos gols" (`layout.ovalEndSpace`); o `oval.z` é automático, o menor valor que faz a 1ª fileira contornar a quina da faixa ao redor do campo (+1 m). Quanto mais espaço atrás dos gols, mais perto do campo ficam as laterais. Há um mínimo automático para o espaço atrás dos gols (as laterais nunca ficam mais de 25 m além de uma arquibancada normal); um valor menor salvo é elevado só no cálculo. A elipse continua cortada nos mesmos 8 setores (nas linhas x = ±comprimento/2 e z = ±largura/2), então os lados e cantos se encaixam e continuam podendo ser ligados e desligados. As cadeiras seguem a elipse como uma linha de vários pedaços (`polyline`).
- **Pista de atletismo (só no oval):** pista oficial de 400 m (`core/track.ts`: retas de 84,39 m, curvas de raio interno 36,5 m, 8 raias de 1,22 m), centrada no campo. Com a pista ligada, o lado de fora da pista (+1,5 m) também entra nos pontos que a elipse precisa contornar (`ovalKeepOut`), então o espaço atrás dos gols e as laterais crescem sozinhos. A pista é desenhada em camadas planas (pista, linhas das raias e grama dentro das curvas) e nunca muda de tamanho.
- **Fundos com estilo próprio (Etapa 8):** cada fundo (norte, sul) pode ser `same` (segue o formato), `closed` (arquibancada reta + os dois cantos em "L" com ângulo reto, ligando o fim da lateral ao fundo; no oval o "L" sai de onde a elipse cruza x = ±comprimento/2, formando uma ferradura com fundo reto) ou `open` (fundo reto, cantos nunca construídos). Sem pista, o fundo reto fica à distância normal do gol; com pista, fica do lado de fora da curva da pista (`endOffset`). `isCornerAvailable()` decide quais cantos existem; as escolhas liga/desliga ficam guardadas.
- As funções de planta recebem um `PlanLayout` (formato, deslocamentos do oval, estilo dos fundos e `endOffset`), calculado por `resolvePlanLayout(spec)`.
- **Retangular:** os cantos nunca são construídos (`isSectionBuilt`), mas a escolha liga/desliga de cada canto fica guardada para os outros formatos.

**Inclinação (Fase 10):** a altura de cada fileira vem de `rowRise()` em `core/tierLayout.ts`. Na constante, todo degrau sobe `riserHeight`; na progressiva, o primeiro sobe `riserHeight` e cada degrau seguinte um pouco mais, até `topRiserHeight` no último. Degraus, cadeiras, anéis de cima e cobertura usam a mesma função.

**Balanço (Fase 10):** um anel de cima com recuo negativo avança por cima do anel de baixo. `resolveTiers` aplica as regras: no máximo 10 m e metade da profundidade do anel de baixo (se o anel de baixo diminuir depois, o balanço é cortado só no desenho) e, com balanço, primeira fileira pelo menos 4 m acima do anel de baixo (3 m livres + 1 m de laje). O anel recebe `supportFrom` (onde o anel de baixo termina). Em `standGeometry`, a arquibancada é dividida em "colunas" (uma por fileira): as que ficam antes de `supportFrom` ficam penduradas, com 1 m de concreto embaixo (`OVERHANG_THICKNESS`), e as outras vão até o chão. A mesma lógica desenha lados e cantos.

1. **Perfil do degrau.** Para um anel, gera-se o contorno visto de lado: uma escada com `rows` degraus de `rowDepth` × `riserHeight`, começando em (`setback`, `baseHeight`).
2. **Lados retos.** O perfil é extrudado ao longo do comprimento do lado do campo. Todo lado é gerado no mesmo **sistema local** (`u` ao longo do lado, centrado em 0; `d` = distância para fora do campo; `y` = altura) e depois girado e movido para o lugar por `sideTransform` (leste sem giro, oeste meia-volta, norte/sul um quarto de volta). As cadeiras usam o mesmo sistema local, ficam no meio do degrau (`setback + (n + 0.5) × rowDepth`) e seguem o mesmo padrão de espaços e corredores de `seatsInRow` (`isSeatSlot`).
3. **Cantos curvos.** O perfil é girado em um arco de 90° (32 fatias) com centro no canto do campo, preenchendo o espaço entre dois lados. Sistema local do canto: ponto a distância `r` e ângulo `θ` (0 a 90°) = (r·sen θ, y, r·cos θ); `cornerTransform` gira e move cada canto (ne: leste→norte, nw: norte→oeste, sw: oeste→sul, se: sul→leste). As cadeiras do canto ficam em arcos no meio de cada degrau, cada uma girada para o canto do campo.
4. **Anéis superiores.** Nos níveis 1 e 2, `setback` e `baseHeight` são **relativos ao anel de baixo** (recuo atrás da última fileira e vão acima do último degrau). `resolveTiers` (`core/tierLayout.ts`, com testes) converte para posições absolutas; capacidade e cena sempre usam os anéis resolvidos. Se o anel de baixo crescer, os de cima se movem sozinhos. Sem balanço no MVP (decisão de 2026-12-05).

## Onde as cores do clube aparecem

Aprovado em 2026-12-06 (Fase 7):

| Cor | Onde |
|---|---|
| `meta.colors.primary` | Lado de fora: parede de trás de cada arquibancada e parede de fundo da cobertura |
| `meta.colors.secondary` | Mureta da frente (do chão até a primeira fileira). Nos anéis de cima, vira uma faixa entre os anéis |
| `meta.colors.seat` | Cor padrão de todas as cadeiras |
| `section.seatColor` | Cor das cadeiras de um setor; quando existe, vence a cor padrão |
| `section.seating`, `section.tribune` | Tipo de setor (Fase 11): popular 0,50 m, VIP 0,60 m, tribuna de honra 0,75 m. `core/seating.ts` (`zoneLegs`) corta cada fileira em trechos com sua largura de cadeira; capacidade e desenho usam os mesmos trechos. Corredores têm sempre pelo menos 1 m. O espaço para as pernas é o `rowDepth` do anel (degraus de um anel são uma peça só) |
| `tier.seatColor`, `tier.seatPattern` | Cores das cadeiras do anel (Fase 11). Padrões: `rows` (faixas de `band` fileiras), `blocks` (cada bloco entre corredores), `mosaic` (mistura fixa por cadeira); 2 ou 3 cores. Ordem de força: tribuna (cor própria ou secundária do clube) > cor do setor > padrão do anel > cor do anel > cor das cadeiras do clube. `core/seatPattern.ts` dá uma cor por cadeira (`instanceColor`, já convertida para o espaço linear do three.js) a partir do "endereço" de cada cadeira (`SeatTags`: fileira, bloco, coluna, tribuna). Trocar cor não recalcula posições |
| `tier.boxes` | Camarotes (Fase 11), só em anéis de cima: `{ style: 'glass' | 'balcony' | 'recessed', placement: 'sides' | 'all' }`. `resolveTiers` calcula a faixa (`boxBand`): começa logo atrás da última fileira do anel de baixo (ou na frente do anel de cima, se ele estiver recuado), 5 m de fundo, piso na altura do último degrau de baixo, 3 m livres; o vão entre os anéis passa a ser de no mínimo 4 m (3 m + 1 m de laje). O concreto do anel de cima para no teto dos camarotes nessa faixa (`cutBoxBand`), e a parede dele no fim da faixa é o fundo dos camarotes. `core/boxGeometry.ts` desenha piso, vidro, divisórias (um camarote a cada 4 m) e o guarda-corpo da sacada. Só ganham camarote os setores com o anel de baixo construído no mesmo lugar (`boxSectionIds`). Camarotes não entram na capacidade de cadeiras: o painel mostra "N camarotes" |
| `tier.broadcast` | Cabines de TV (Fase 11): `{ booths: 4..20 }`, em um anel só (o esquema confere). Ficam no alto da lateral oeste (lado principal), centradas no meio-campo: cabines de 2,5 m + plataforma da câmera principal de 4 m no meio. Ocupam as últimas fileiras (no mínimo 2,5 m de fundo; `boothRows`), sobre um piso nivelado na altura da última fileira; 2,5 m de altura livre, abaixo da folga da cobertura (3,5 m). `broadcastGap` tira as cadeiras desse trecho (mais um corredor de cada lado) em `zoneLegs`, usado igual pela capacidade e pelo desenho. `core/broadcastGeometry.ts` desenha piso, cabines (teto, fundo, divisórias, vidro), guarda-corpo da plataforma e a câmera |
| `section.seatModel` | Modelo da cadeira (Fase 11): `core/seatModels.ts` gera simples (20 triângulos), encosto alto (20) e poltrona (50), sem arquivos 3D. Padrão: popular = simples, VIP = encosto alto, tribuna = sempre poltrona. Cada setor desenha um `InstancedMesh` por modelo (`sectionSeatGroups`); cadeiras mais largas são o mesmo modelo esticado. Pior caso medido: 65.974 poltronas a 59 fps |

- Os degraus ficam em concreto cinza e a laje da cobertura usa `roof.color`.
- Para isso, `core/standGeometry.ts` gera cada setor em 3 partes (`steps`, `frontWall`, `backWall`) e `core/roofGeometry.ts` gera a cobertura em 2 (`slab`, `backWall`). Cada parte é um mesh com sua cor.
- Trocar uma cor **não** recalcula geometria: só o material muda.
- Nomes (estádio e clube, até 80 letras) são salvos ao sair da caixa de texto ou apertar Enter, então digitar um nome é um passo só no desfazer. O nome do estádio aparece no topo do painel e na aba do navegador; o letreiro 3D fica para a Fase 17.

## Como a cobertura é gerada

- Cada setor (lado ou canto) com algum anel ligado ganha seu pedaço de cobertura, no mesmo sistema local das arquibancadas (lados esticados, cantos girados em arco).
- **Fundo:** sobre a borda de trás do anel mais externo daquele setor, 3,5 m acima do último degrau, com uma parede de fundo (cor primária do clube) ligando o último degrau à cobertura.
- **Frente:** total = 1,5 m além da primeira fileira do anel mais baixo; parcial = metade do caminho entre esse ponto e o fundo (cobre a metade de trás). Aprovado em 2026-12-06.
- A cobertura sobe 5° em direção ao campo. Setores com anéis diferentes têm coberturas em alturas diferentes.
- Medidas em `core/roofGeometry.ts` (`ROOF_CLEARANCE`, `ROOF_SLOPE_DEGREES`…). Mudar só a cor não recalcula a geometria.
- **Estilos e material da cobertura (Fase 12):** `roofUnderside()` dá a linha de baixo da cobertura (reta, ou curva no arco: sobe até 12% da profundidade, no máximo 6 m) e `sweepBand` estende uma faixa com a espessura de cada estilo (`ROOF_STYLE_THICKNESS`: laje 0,6 m, metálica 0,15 m + calha na frente, arco 0,35 m). A membrana é uma malha de lona com as duas faces, que afunda entre nervuras de aço (uma a cada 8 m, até 1,2 m mais baixa na frente); as nervuras vão em `RoofParts.frame`, cinza-aço. Translúcida = material transparente (opacidade 0,5, sem gravar profundidade). Escolher a membrana com a cor cinza padrão deixa a cobertura branca.
- **Estrutura aparente (Fase 12):** `core/roofStructure.ts`. Treliças: uma a cada 8 m (alinhadas com as nervuras da membrana), embaixo da cobertura, da frente até a parede de trás, mais funda atrás (2 m) que na ponta (0,4 m). Mastros: um a cada ~24 m, 2 m atrás da parede de trás, 12 m acima do topo da cobertura, com cabos até a frente e o meio da cobertura e uma escora até o chão. Em cada pedaço de cobertura todas as cópias são iguais: a forma é feita uma vez ("unidade", vista de lado) e repetida com uma matriz por cópia (`InstancedMesh`, uma chamada de desenho por pedaço). Onde a borda de trás não fica bem em frente da borda da frente (diagonal do canto quadrado, elipses do oval), a cópia é esticada para chegar ao ponto certo, como a própria cobertura.
- **Cobertura por anel (Fase 12):** a cobertura sempre sai do fundo, no alto; `roof.reach` só muda até onde a frente dela chega: a frente dos `reach` anéis de cima (`reachedTiers` em `roofGeometry.ts`). "Parcial" cobre a metade de trás desses anéis. Se num setor nenhum desses anéis estiver ligado, a cobertura vai só sobre o anel mais de fora daquele setor. Um `reach` igual ou maior que o número de anéis vale como "todos".
- **Cobertura retrátil (Fase 12):** `core/retractableRoof.ts`, em coordenadas do mundo. Só existe com cobertura nas laterais leste E oeste (`hasRetractableSupport`; regra aprovada com o dono): dois trilhos (treliças ao longo de Z, 6 m para dentro das pontas do campo) com pernas apoiadas nessas coberturas, 2 m acima da cobertura mais alta; dois painéis que, fechados, se encontram no meio e sobrepõem 4 m as coberturas em volta da abertura. Os painéis são feitos na posição FECHADA; `slide` diz quanto cada um anda em Z para abrir (por cima da cobertura do seu lado). Abrir/fechar só move os painéis (animação de 4 s em `scene/RetractableRoof.tsx`), sem refazer geometria. Ao abrir um estádio, os painéis já aparecem na posição salva. **Abas (saias):** como os painéis correm acima das coberturas, sobra um vão entre eles e as coberturas embaixo; com a cobertura **totalmente fechada**, abas finas (0,1 m) descem das bordas dos painéis até 0,3 m para dentro da cobertura de baixo (`roofTopAt`): nas bordas leste e oeste sempre, e nas pontas só onde há cobertura atrás do gol. Ao abrir, elas somem (bateriam nas coberturas). Aprovado pelo dono em 2026-12-06.
- **Chapa ondulada da metálica (Fase 12, ajuste):** as ondas são **pintadas**, não modeladas: `alongEdgeUVs` dá a cada vértice da chapa a distância ao longo da borda da frente (uma onda a cada 0,6 m, também nas curvas), e a cena multiplica a cor da cobertura por uma faixa de luz e sombra que se repete. Nenhum triângulo a mais; de longe, os mipmaps viram um tom uniforme (sem cintilar). Aprovado pelo dono em 2026-12-06.
- **Gols (Fase 13):** `core/goalGeometry.ts` faz um gol no seu próprio referencial (linha do gol em x = 0, rede para +x); a cena põe um em cada ponta do campo (o do sul girado). Boca oficial 7,32 × 2,44 m. Rede retangular: teto reto até 1,5 m atrás e fundo inclinado até o chão a 2 m. Véu de noiva: a rede sobe até uma barra alta (3 m, a 1 m atrás do gol, presa em dois postes) e cai em curva até o chão a 2,5 m. Traves e travessão redondos (12 cm). **A rede cai por física** (pedido do dono, 2026-12-06): é uma malha de nós a cada 15 cm ligados por fios que não esticam, mas podem ficar frouxos (cada fio é 4% maior que a distância reta na retangular, 8% no véu); os nós presos (travessão, traves, armação lateral da retangular, barra alta do véu, chão) ficam parados e a gravidade acomoda o resto (integração de Verlet, 150 passos de 1/60 s). Nenhum nó atravessa o chão nem passa para a frente das traves. A conta leva ~80 ms e é feita uma vez por estilo (fica guardada). Desenho: superfície quase transparente mais as linhas dos fios.
- **Padrão do gramado (Fase 13):** `core/grassPattern.ts` diz se cada ponto do gramado é o tom claro (`isLightGrass`) e gera a imagem do padrão (`grassPatternImage`); a cena vira isso numa textura (5 pixels por metro). Faixas de ~5,5 m em número **ímpar**, para o desenho ser igual nas duas pontas (espelhado no meio-campo); círculos são anéis de 5,5 m em volta do centro. Xadrez = faixas ao longo e ao través.
- **Túnel de vestiário (Fase 13):** `tier.tunnel?: { kind: 'fixed' | 'retractable', position: 'side' | 'end' }`, só no anel inferior (o esquema confere). Fica no anel, e não na raiz do spec, para chegar à capacidade e ao desenho das cadeiras pelo mesmo caminho das cabines de TV. Sai no meio da lateral oeste ou atrás do gol norte. `core/tunnelGeometry.ts`: caixa de concreto (6 m de largura, 2,8 m livres, laje e paredes de 0,4 m) saindo 1 m da frente da arquibancada, com o interior escuro; o retrátil acrescenta um tubo em gomos (meia elipse, gomos de 1,2 m alternando 100%/93%) até 1 m da linha do campo, na cor primária do clube. As fileiras da frente mais baixas que o teto do túnel perdem 6 m + paredes + um corredor de cada lado (`tunnelGap`). **Vãos nas fileiras:** `RowGap` agora tem `from` e `to`, e `core/rowGaps.ts` junta os vãos de uma seção (cabines de TV no fundo, túnel na frente) para a capacidade e o desenho.
- **Placas de publicidade (Fase 13):** `core/adBoards.ts` (`boardSlots`) põe placas de 6 m × 0,9 m na faixa em volta do campo (3 m das laterais, 4 m das linhas de fundo, sempre 0,5 m dentro da faixa), viradas para o campo; os cantos e a saída do túnel ficam livres. Estáticas têm 0,3 m entre si; LED ficam encostadas. A placa k mostra o texto k mod n. A cena (`scene/AdBoards.tsx`) desenha cada texto numa textura com o canvas do navegador (sem fonte baixada) e usa **um InstancedMesh por texto** mais um para as costas. No LED, a cada 6 s cada grupo passa para o texto seguinte trocando só a textura do material (nada é recriado); o LED não escurece com as luzes da cena.
- **Faixa de LED entre os anéis (Fase 13):** `boards.tierStrips` liga uma faixa na mureta da frente de **cada anel superior** (`core/tierStrips.ts`): até 1 m de altura, 0,1 m abaixo do topo da mureta, 3 cm à frente dela; sem faixa se a mureta tiver menos de 0,4 m. A faixa segue o setor (também nas curvas) e é dividida em painéis com a proporção das placas (6 × 0,9), para o texto não esticar; o lado "u" do painel é virado para o texto ser lido da esquerda para a direita por quem está no campo. A cena junta os painéis do estádio inteiro em **uma geometria por texto** (painel k começa no texto k mod n) e troca as texturas a cada 6 s, sempre (mesmo com placas estáticas). Fica dentro do bloco `boards` porque usa os mesmos textos e cores.
- **Escadas nos corredores (Fase 14):** sempre aparecem (decisão do dono, 2026-12-06); nenhum dado novo e nenhuma mudança na capacidade. `core/aisleStairs.ts` usa as mesmas fileiras, trechos (`zoneLegs`) e vãos (`sectionRowGaps`) das cadeiras e pega o meio de cada corredor de `legRow` (`core/rowLayout.ts`), a mesma função que posiciona as cadeiras. Em cada corredor, o degrau da fileira vira degraus de no máximo 0,2 m (`stepsPerRow`), e cada degrau (inclusive o piso da fileira) ganha uma faixa amarela de segurança na borda. Nos cantos os corredores são retos (regra radial, abaixo), então as escadas também. Dois `InstancedMesh` de uma caixa unitária por setor (degraus e faixas), em `scene/AisleStairs.tsx`.
- **Telões (Fase 15):** `screens?: { positions, size, content }` na raiz do StadiumSpec (decisões do dono em 2026-12-06: posições podem ser combinadas; escudo provisório até o editor da Fase 19; telão central só com cobertura nos quatro lados e não retrátil; anel de LED na borda da cobertura ou, sem cobertura, no alto do anel de cima; relógio do placar andando). Tamanhos 16:9: pequeno 12 m, médio 20 m, grande 30 m de largura. `core/screens.ts` diz onde fica cada telão (`screenLayout`): atrás dos gols, sem cobertura, sobre uma estrutura no alto da arquibancada; com cobertura, pendurado por cabos embaixo dela, no ponto com mais espaço entre as cadeiras (2,5 m livres) e a cobertura, diminuindo se precisar (mínimo 3 m de altura; se não couber, a ponta fica sem telão e o painel avisa); sem arquibancada atrás do gol, num pórtico no chão. **Nos cantos** (Etapa 2), a mesma regra vale para o setor de canto (o telão fica no meio dele, virado para o centro do campo); sem setor de canto (retangular, canto aberto), fica num pórtico no chão sobre a diagonal, longe o bastante do canto do campo para não encostar nas arquibancadas dos dois lados. As posições podem ser combinadas (atrás dos gols + cantos = 6 telões). **Central** (Etapa 3): uma caixa com um telão em cada uma das 4 faces, sobre o meio do campo, com o topo 2 m abaixo da borda da frente mais baixa da cobertura e dois cabos por face até o meio da borda da frente de cada lado; deixa 20 m livres embaixo (`CENTER_CLEARANCE`), diminuindo se precisar. Só existe com cobertura nos quatro lados e não retrátil (`centerScreenBlocker`); fora disso a caixa do painel fica desativada com o motivo. **Anel de LED 360°** (Etapa 4, `ringLayout`): faixa de 1,5 m virada para o campo em volta de todo o estádio; em cada setor com cobertura, pendurada na borda da frente dela; sem cobertura, de pé no alto do fundo do anel mais externo, como uma mureta (com o verso escuro). Usa os mesmos painéis das faixas de LED entre anéis (`buildBandPanels` em `tierStrips.ts`), no formato 8:1, e uma imagem própria, comprida e baixa (`drawRingPicture`), com o mesmo conteúdo dos telões. **Halo 360°** (Etapa 5, pedido do dono em 2026-12-06; `core/halo.ts`): faixa alta e contínua de telões (5, 7 ou 9 m conforme o tamanho) pendurada na cobertura em volta de todo o campo, com a treliça metálica visível acima dela (2,5 m). Contorno: retângulo de cantos arredondados 1 m atrás da borda da frente da cobertura (`HALO_INSET`), com os cantos centrados nos cantos do campo (raio = o menor recuo). Casca de 0,8 m: face interna inclinada 10° para baixo (olha o gramado) e face traseira com LED olhando os anéis superiores; as duas divididas em painéis 16:9 com a mesma imagem dos telões (mesma textura). Desce se precisar para deixar 2,5 m livres sobre as cadeiras (mínimo 3 m de altura). Regras: só com cobertura total em todos os lados e cantos (`isFullRoof`, validado no `superRefine`) e arquibancada coberta nos quatro lados (`haloBlocker`, painel); funciona com a retrátil aberta ou fechada (os painéis deslizam acima da cobertura fixa). Decisões do dono: o halo e o anel de LED se excluem (ligar um desliga o outro; o `superRefine` também recusa os dois juntos); se a cobertura deixar de ser total, o halo sai na mesma mudança (`withoutBrokenHalo` no `commit` da store; desfazer traz os dois de volta). O conteúdo é sempre do clube fictício. Todos os telões mostram a mesma imagem: uma textura de canvas (`scene/screenPicture.ts`: placar com sigla do clube × VIS e relógio, nome do estádio ou escudo provisório, ou os três alternando a cada 8 s), redesenhada só quando muda (o relógio, uma vez por segundo). Telas e estrutura são `InstancedMesh`.
- **Saídas externas (Fase 14):** `exits?: 'stairs'` na raiz do StadiumSpec (escolha única do estádio todo; a Etapa 4 acrescenta as rampas helicoidais à mesma lista). `core/exitStairs.ts`: em cada quarto do estádio, `exitAnchors` pega o contorno de todo setor construído no fundo do seu anel; com setor de canto, a torre fica do lado de fora do ponto mais distante na diagonal; sem setor de canto (retangular, canto aberto), fica no canto vazio entre os dois lados. A torre (6,6 × 3 m, a 1,5 m da arquibancada) sobe em lances de ida e volta de 12 degraus de no máximo 18 cm, com patamares nas pontas, parede no meio, colunas nos cantos, corrimãos e uma passarela no topo até o fundo da arquibancada, na altura do anel daquele ponto. Só onde a arquibancada tem pelo menos 3 m. Cada peça é uma caixa (`InstancedMesh` de uma caixa unitária, coordenadas do mundo; `scene/ExitStairs.tsx`).
- **Rampas helicoidais (Fase 14):** `exits: 'ramps'`, nos mesmos pontos das torres (`exitAnchors`). `core/exitRamps.ts`: rampa de concreto de 4 m de largura (raio de 4 a 8 m) em espiral em volta de uma coluna, com inclinação de 1:12 (8,3%, a acessível) na linha do meio, mureta nas duas bordas e uma passarela no topo até o fundo da arquibancada; a espiral termina virada para a arquibancada. Feita em pedaços retos (32 por volta), numa malha só em coordenadas do mundo (`scene/ExitStairs.tsx`).
- **Vomitórios (Fase 14):** `tier.vomitories?: true`, guardado em cada anel (como o túnel e as cabines de TV), para chegar à capacidade e ao desenho pelo mesmo caminho; o painel (seção "Circulação") liga ou desliga em todos os anéis, e um anel novo herda do anel de baixo. Só em anéis com pelo menos 12 fileiras. O vomitório fica **rebaixado dentro** da arquibancada (como na maioria dos estádios; pedido do dono em 2026-12-06): nada sobe acima dos degraus. Ele começa na fileira do meio do anel e ocupa as fileiras mais baixas que a boca do túnel (2,3 m livres + 0,3 m de concreto; `vomitoryRows`), em um a cada 3 corredores de cada trecho, centrado (`vomitoryAisles`). Nessas fileiras: o concreto é cortado numa vala de 2,4 m de largura até o piso da fileira do meio (`StandCut`: `buildStandPartsAlongPath` varre o perfil em faixas ao longo da fileira e rebaixa as faixas das aberturas; as faces entre as faixas são as paredes da vala); as cadeiras a menos de 1,45 m do meio daquele corredor saem (`legRow` com `holes`; capacidade, cadeiras e escadas usam o mesmo); a escada daquele corredor não é desenhada. No fundo da vala, a boca escura do túnel vai até o piso da primeira fileira acima (que é o teto dela), e um guarda-corpo acompanha as duas paredes. A vala segue a linha do corredor (nos cantos em L e nas curvas do oval ela se inclina um pouco). `core/vomitoryGeometry.ts` faz a boca e o guarda-corpo (uma peça por anel, uma matriz por vomitório, `InstancedMesh`) e o corte do concreto (`sectionVomitoryCut`).
- **Cobertura por setor (Fase 10):** cada lado ou canto pode ter a sua própria cobertura em `roof.sectionCoverage` (ex.: `{ south: 'none' }`); `sectionRoofCoverage()` decide a de cada setor. A regra de estrutura é a mesma para todos: a cobertura sai de uma parede atrás da última fileira daquele setor. Sem nenhum setor próprio, o campo é removido (o link fica menor).

## Como as cadeiras são posicionadas

- Largura de cada cadeira: 0.5 m (constante `SEAT_WIDTH`).
- Corredor: 1.0 m, o espaço de 2 cadeiras (constante `AISLE_WIDTH`).
- Por fileira: a fileira é dividida em espaços de 0.5 m (`floor(comprimento / 0.5)`). O padrão é `aisleEvery` cadeiras, um corredor, `aisleEvery` cadeiras, e assim por diante. Não há corredor sobrando no fim da fileira. Ex.: 105 m com corredor a cada 20 → 9 blocos de 20 + 12 = 192 lugares. (`seatsInRow` em `core/capacity.ts`.)
- **Corredores retos nos cantos (Fase 14, aprovado pelo dono em 2026-12-06):** `core/rowLayout.ts` tem duas regras por trecho de fileira. **Clássica** (trechos com o mesmo comprimento em todas as fileiras: lados retos): a de cima, sem mudança. **Radial** (trechos que crescem de uma fileira para a outra: cantos curvos, cantos em L, curvas do oval): o trecho é dividido em `blocks` partes iguais, com um corredor centrado em cada divisão, na **mesma fração** da fileira em todas as fileiras; os corredores viram linhas retas saindo do campo. `blocks` é escolhido pela fileira mais longa (`radialBlocks`), para nenhum bloco passar de `aisleEvery` cadeiras; cada bloco cabe `floor(comprimento do bloco / largura da cadeira)` cadeiras, centradas. Fileiras cortadas por tribuna ou vão (cabines, túnel) ficam na regra clássica. A regra radial custa lugares (cada bloco arredonda para baixo, e as fileiras da frente têm mais corredores do que precisariam): o estádio grande de teste foi de 67.024 para 65.324 lugares. Capacidade, cadeiras e escadas usam `legRow`, então continuam iguais entre si.
- Lados retos: a fileira tem o comprimento do lado do campo que acompanha (leste/oeste = comprimento do campo; norte/sul = largura).
- Nos cantos, o comprimento da fileira é o arco: `raio × π/2`, com centro no canto do campo. O raio é medido no meio do degrau: `setback + (n + 0.5) × rowDepth`, com `n` = índice da fileira a partir de 0.
- "Anel desligado" = anel com todos os setores com `enabled: false` (o modelo não tem um campo próprio para isso).
- `seatLayout.ts` retorna um `Float32Array` de matrizes, usado direto pelo `InstancedMesh`.
- **A capacidade é a soma das cadeiras geradas.** O contador e a cena usam a mesma função, para nunca divergirem.

## Desempenho

- Uma `InstancedMesh` por setor (ou por anel) para as cadeiras, com geometria de cadeira simples (caixa ou cadeira low-poly feita por código).
- Uma `BufferGeometry` por setor para o concreto da arquibancada.
- Regerar geometria só quando o trecho do spec daquele setor mudar.
- Liberar geometrias antigas com `geometry.dispose()`.
- Sem sombras no MVP. Iluminação: ambiente + uma luz direcional.

## Painel de edição

- Painel fixo à direita; a cena ocupa o resto da tela.
- Controles "básicos" sempre visíveis e "Mais opções" (avançado) fechado, conforme o princípio de personalização profunda da `VISAO.md`.
- Os limites de cada controle ficam em `core/tierLimits.ts` e são testados contra o schema zod: o painel nunca produz um estádio inválido.
- **Remover anel: só o do topo** (decisão de 2026-12-05). Os anéis de cima guardam medidas relativas ao de baixo; remover um do meio faria os de cima mudarem de lugar.
- **Desfazer/refazer:** até 50 passos, na store (`core/history.ts`). Mudanças seguidas no mesmo controle com menos de 0,5 s entre elas viram um passo só (um arraste = um passo). Atalhos: Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z. Carregar um estádio (`setSpec`) limpa o histórico.

## Crescimento do StadiumSpec (depois do MVP)

As Fases 10 a 21 do `ROADMAP.md` acrescentam muitas partes novas (formato dos anéis, setores, telões, iluminação, fachada, escudo, entorno…). Para isso não virar bagunça:

- **Cada parte nova é um bloco do spec com um campo `style`** e valores padrão. Ex.: `goals: { netStyle: 'box' | 'veil' }`, `lighting: { floodlights?: 'towers' | 'roof-edge' | 'ring', facade?: { pattern } }` (sem o bloco, nada aceso; o bloco nunca fica vazio).
- **O formato** é do estádio inteiro, em `layout.shape` (`'rounded' | 'rectangular' | 'square' | 'oval'`), e não de cada anel: misturar formatos faria um anel de cima atravessar o de baixo (decisão de 2026-12-06, substitui a ideia inicial de um formato por anel). A geometria de cada formato fica em funções puras em `core/`, com testes de "cadeiras desenhadas = capacidade".
- **Mudou o formato do spec, sobe a `version`.** `core/migrateSpec.ts` converte specs antigos passo a passo (v1 → v2 → …) antes da validação, para links e estádios salvos continuarem abrindo. Cada passo tem teste, incluindo um link antigo de verdade.
- **v1 → v2 (Fase 10):** estádio vira `rounded` sem pista; cada anel ganha `rake: 'constant'` e `topRiserHeight` igual ao degrau atual. Nada muda na tela.
- **Bancos de reservas (Fase 18, concluída):** bloco opcional `benches` (ver o modelo acima). Como os outros blocos opcionais, **não sobe a `version`**: um estádio salvo ou link antigo, sem o bloco, continua válido e abre sem bancos. Os bancos ficam sempre na lateral oeste (lado principal: cabines de TV e túnel), simétricos em relação à linha do meio; um é o espelho do outro, então o spec guarda as medidas de um só. `core/benches.ts` (funções puras, com testes) dá a posição de cada banco e da área técnica (Regra 3 da IFAB: 1 m para cada lado da área dos assentos e borda da frente a 1 m da linha lateral). Regras no `superRefine` (mensagens em português): `style: 'stand'` exige anel inferior construído no lado oeste; banco e área técnica não invadem o túnel de vestiário (`tier.tunnel` com `position: 'side'`, que sai no meio da lateral oeste); no estilo `'stand'`, não invadem a tribuna de honra do setor oeste do anel inferior; `distance` fica entre um mínimo (as duas áreas técnicas não se encostam) e um máximo (a área técnica não passa do fim da lateral nem chega perto da bandeira de escanteio), calculados a partir do campo e do número de assentos. **Números (Etapa 1, `core/benches.ts`):** 6 a 25 assentos por banco (padrão 14), 0,55 m cada; área técnica = assentos + 1 m de cada lado, frente a 1 m da linha lateral; distância mínima 0,5 m (as áreas ficam a 1 m uma da outra) ou 4 m com túnel na lateral (`TUNNEL_OPENING`/2); máxima = metade do comprimento − 10 m − área técnica. **Regra nova (aprovada em 2026-12-06):** no estilo `'pitch'`, a primeira fileira do anel inferior oeste precisa estar a pelo menos 4,8 m da linha lateral na altura dos bancos (`PITCH_BENCH_ROOM` = 1 m até a área + 1,5 m para ficar de pé + 2 m de banco + 0,3 m de folga), medida na planta real do setor (`standFront`; no oval a lateral se afasta). Padrões ao ligar no painel (`DEFAULT_BENCHES`): nível do campo, 14 assentos, concha, 6 m. `benchIssues(spec)` dá as mensagens e é usada pelo `superRefine` (e pelo painel, na Etapa 2). No estilo `'stand'` as cadeiras ocupadas saem como um vão nas primeiras fileiras (`core/rowGaps.ts`), o mesmo caminho do túnel e das cabines de TV, então capacidade e desenho continuam iguais.
- **Bancos no nível do campo (Fase 18, Etapa 2):** `core/benchGeometry.ts`. Piso de concreto de 0,15 m de `BENCH_FRONT` (2,5 m da linha lateral) a `BENCH_BACK` (4,5 m); uma fileira de assentos virada para o campo a 3,6 m, reaproveitando os modelos da arquibancada ("concha" = `highBack`, "poltrona" = `armchair`), esticados para 0,55 m; cobertura de acrílico como arco de elipse (`canopyPoint`: do fundo do piso, sobe até ~2,15 m e desce até ~1,96 m na frente, passando da frente dos assentos), fechada nas pontas, translúcida, sobre arcos de aço a cada ~1,5 m; linha tracejada da área técnica (traços de 0,5 m, intervalos de 0,5 m, 0,12 m de largura) na frente e nos lados, o fundo é o banco. Assentos, pisos, arcos e traços em `InstancedMesh`. Cor dos assentos: `benches.color` ou a primária do clube. **Placas de publicidade:** `boardSlots` recebe vãos extras na lateral oeste (`benchOpenings`: as áreas técnicas), além do vão do túnel. **Sempre válido** (aprovado em 2026-12-06): toda mudança passa por `withFittedBenches` no `commit` da store, que põe a distância dentro dos limites e, se os bancos ainda quebrarem uma regra (sem espaço, campo curto...), os retira; a store guarda o motivo em `benchesNotice` e o painel mostra, com a dica de "Desfazer". Painel "Bancos de reservas": estilo (por enquanto Nenhum / Nível do campo; desativado com o motivo quando não cabe), assentos, cadeira, cor com "usar padrão" e distância com os limites calculados na hora. Medido no estádio grande: ~100 fps.
- **Bancos afundados (Fase 18, Etapa 3):** o mesmo banco num fosso de `PIT_DEPTH` (1,2 m) com a faixa de 2,5 m a 4,5 m da linha lateral e o comprimento da área técnica: piso e quatro paredes de concreto (`PIT_WALL` 0,2 m), três degraus em cada ponta, assentos sobre o piso do fosso (o topo do assento fica 0,78 m abaixo da grama) e cobertura baixa (`SUNKEN_CANOPY`, no máximo `SUNKEN_COVER_TOP` = 1,2 m acima da grama). As duas coberturas usam o mesmo perfil de elipse (`CanopyShape`). **Buracos no chão:** `pitHoles(spec)` dá os retângulos dos fossos; `Field.tsx` desenha o chão e a faixa de grama como `ShapeGeometry` com esses buracos (sem fosso, continuam planos inteiros, como antes). **Regras novas:** a regra de espaço de 4,8 m vale para o nível do campo e para o afundado; **com pista de atletismo** (só no oval), os dois estilos são recusados (decisão do dono em 2026-12-06: a primeira raia começa 2,5 m depois da linha lateral). O painel desativa cada estilo impossível e mostra o motivo; ao trocar de estilo, as outras escolhas (assentos, cadeira, cor, distância) são mantidas. Medido no estádio grande: ~100 fps.
- **Bancos na arquibancada (Fase 18, Etapa 4):** cada banco ocupa as `STAND_BENCH_ROWS` (3) primeiras fileiras do anel inferior no lado oeste; os assentos se dividem nas fileiras (`rowSeats`: 14 assentos = 5 + 5 + 4, a última centrada), então a área técnica fica mais curta. Uma mureta de concreto (`STAND_BENCH_WALL` 0,2 m, `STAND_WALL_HEIGHT` 1,1 m acima de cada degrau) em cada ponta; sem cobertura. A linha tracejada vai de 1 m da linha lateral até a frente da arquibancada. **Cortes nas fileiras** (`RowGap` em `seating.ts`): além dos cortes centrados (cabines de TV, túnel; o mais largo vence), agora há cortes **fora do meio**, com `x` = faixa do x da planta da seção (`legSpanAtX` acha o trecho da fileira, mesmo curva no oval), e **vários por fileira**. `standBenchCut(spec.benches)` dá a faixa de |x| de cada banco (assentos + muretas); `benchGaps` em `rowGaps.ts` a transforma nos dois cortes (o lado oeste é girado meia volta, x da planta = −x do mundo). O corte entra em `sectionRowGaps` por um campo `bench` junto das escolhas da seção (`SeatingWithBench`), usado pela capacidade (`computeCapacity`, `tierCapacity`), pelas cadeiras, escadas e vomitórios; na cena, o hook `useStandBenchCut` entrega o corte só para a lateral oeste do anel inferior (as outras seções não se reconstroem). As cadeiras do público tiradas saem da capacidade; os assentos dos bancos não contam. Permitido com pista de atletismo. Medido no estádio grande: ~100 fps; capacidade 65.324 → 65.297 com o padrão (14 assentos a 6 m).
- **Revisão da Fase 18 (Etapa 5):** os cortes fora do meio (`RowGap.x`) **não dividem mais a fileira**: `zoneLegs` os ignora e `rowPieces` os entrega como `drops` (trechos ao longo do pedaço, via `legSpanAtX`); `legRow`/`legRowSeats` tiram só as cadeiras que tocam esses trechos, com os corredores no mesmo lugar (antes, cada pedaço recalculava os seus e as escadas das primeiras fileiras saíam do alinhamento). `planAisleStairs` pula a escada que encosta num trecho do banco. **Separação do banco na arquibancada:** painéis de acrílico sobre as muretas laterais (da mureta até a cobertura, fileira por fileira) e no fundo (do piso da fileira de trás até a cobertura), e cobertura de acrílico em rampa reta: `STAND_COVER_FRONT` (2,1 m) acima do piso da 1ª fileira do banco na frente, `STAND_COVER_BACK` (1 m) acima do piso da fileira de trás no fundo (quem senta atrás ainda vê por cima). Molduras de aço (barras `InstancedMesh`) no topo dos painéis, na frente e no fundo da cobertura, e um poste em cada canto da frente. Painéis e cobertura são feitos em faixas que seguem a arquibancada (curva no oval). **Com pista de atletismo,** a área técnica do banco na arquibancada vai só até a borda interna da pista (`TRACK_INNER_RADIUS`), sem atravessar as raias.
- **Bancos compactos com pista de atletismo** (decisão do dono em 2026-12-06, substitui a proibição): `benchStrip(spec)` em `benches.ts` dá a faixa do banco "nível do campo" ou "afundado": a de sempre (2,5 m a 4,5 m da linha lateral) ou, com pista, a compacta (`COMPACT_BENCH_FRONT` 1,1 m, `COMPACT_BENCH_DEPTH` 1,3 m), pelo menos `TRACK_BENCH_CLEARANCE` (0,1 m) antes da borda interna da pista (`trackRoom` = `TRACK_INNER_RADIUS` − meia largura do campo). Na versão compacta, o assento fica `COMPACT_SEAT_FROM_BACK` (0,6 m) à frente do fundo, as coberturas vêm de `compactCanopies(front, back)` e os degraus do fosso ocupam toda a largura dele (mais estreitos, longe dos assentos das pontas). A área técnica e os buracos do chão (`pitHoles`) seguem a mesma faixa. Regra nova: se o campo for tão largo que a faixa não caiba antes da pista, os dois estilos são recusados ("diminua a largura do campo").
- **Escudo — dados e desenho (Fase 19, Etapa 1):** bloco opcional `crest` no spec: `shape` (shield, round, triangle, diamond, square), `pattern` (plain, stripes, halves, diagonal, cross), `colors` opcional (3 cores: fundo, padrão, detalhes; sem ele, primária, secundária e `CREST_DARK`), `initials` (0 a 4 letras maiúsculas ou números, sem acentos; mensagem em português) e `symbol` (none, star, ball, crown, bolt, anchor, bird). Sem o bloco, continua o escudo provisório. `core/crest.ts`: `buildCrest(crest)` dá o desenho num quadro 1 × 1 com y **para baixo** (como canvas e SVG): o contorno (preenchido com a cor 0 e contornado com a cor 2, borda `CREST_BORDER`), as peças do padrão já recortadas no contorno (`clipConvex`, cor 1), as peças do símbolo (cor 2, algumas na cor 0) e as iniciais como texto (centro, tamanho, cor 2) para quem desenha usar a fonte do próprio navegador. Todas as peças são polígonos **convexos** (a estrela é um pentágono mais cinco pontas), o que deixa o recorte simples e os testes conferirem que tudo fica dentro do contorno (`insideConvex`; para o texto, a caixa estimada com `CHAR_WIDTH`). Com símbolo e iniciais, o símbolo vai em cima e as iniciais embaixo; com um só, ele fica centralizado e maior; cada formato tem o centro e a escala do conteúdo (`CONTENT`). `initialsOf(nome)` e `defaultCrest(nome)` sugerem o escudo de um clube novo. Um escudo completo aumenta o link em menos de 150 caracteres.
- **Escudo — editor (Fase 19, Etapa 2):** seção "Escudo" do painel (`ui/CrestControls.tsx`), logo depois de "Clube". Sem escudo: texto explicando o provisório e o botão "Criar escudo" (`createCrest`: `defaultCrest` com as iniciais do nome do clube). Com escudo: prévia ao vivo em SVG (`ui/CrestPreview.tsx`, que desenha a lista de `buildCrest`; as iniciais na fonte do sistema), botões de formato com miniaturas, padrão, símbolo, iniciais (o `NameField` ganhou `clean`: `cleanInitials` tira acentos, põe em maiúsculas e corta em 4 enquanto se digita; grava no Enter ou ao sair), as 3 cores (começam nas cores do clube; "usar cores do clube" apaga as próprias) e "Remover escudo". Ações da store: `createCrest`, `removeCrest`, `updateCrest` (um passo de desfazer cada), `setCrestColor` (agrupa a arrastada no seletor, chave `crest:color:N`) e `resetCrestColors`.
- **Escudo — onde aparece, parte 1 (Fase 19, Etapa 3):** `scene/crestCanvas.ts` (`drawCrestOnCanvas`) pinta a lista de `buildCrest` num canvas 2D, com contorno escuro opcional. **Telões e anel de LED:** a página "Escudo" usa o escudo do clube (`PictureInfo.crest`/`crestColors`); sem escudo, o provisório de antes. **Grama atrás dos gols:** campo opcional `crest.goalEnds` (caixa "Pintar na grama atrás dos gols"; desativada, com o motivo, quando não há grama livre). `goalEndCrests(field)` (core/crest.ts) dá 4 quadrados, um de cada lado de cada gol (a 1 m da trave), entre a linha de fundo e o lugar das placas de publicidade (`END_OFFSET`, dentro do `runoff`), com 0,3 m livres de cada lado; tamanho 2,5 m, menor se a faixa for estreita, nenhum abaixo de 1,2 m. `scene/GoalEndCrests.tsx` desenha os 4 com uma InstancedMesh a y = 0,03, textura transparente, opacidade 0,88; o topo do escudo aponta para fora do campo, para ser lido de quem está no campo olhando o gol. (Na primeira versão o escudo ia no círculo central; foi trocado porque isso não existe no futebol profissional.) **Bandeirinhas de escanteio:** sempre presentes (`core/cornerFlags.ts`: poste de 1,5 m em cada canto, regra 1 da IFAB; a bandeira aponta para fora do campo pela diagonal). `scene/CornerFlags.tsx`: postes e bandeiras em InstancedMesh; a bandeira na cor primária do clube, com o escudo quando existe (`scene/crestTexture.ts`). **Letreiro:** com escudo, `signPictureLayout` (core/stadiumSign.ts) põe o escudo à esquerda do nome, `SIGN_CREST_SCALE` (1,5) vezes a altura das letras, mais `SIGN_CREST_GAP` (0,25 da altura das letras), com o nome centrado nele; `signSize(..., tall)` mantém as letras do mesmo tamanho e a figura toda dentro de `SIGN_MAX_WIDTH` do lado. O texto agora é pintado já na cor secundária (o material é branco, para não tingir o escudo); o escudo leva o mesmo contorno escuro das letras, para não sumir numa parede da mesma cor.
- **Escudo — onde aparece, parte 2 (Fase 19, Etapa 4):** campos opcionais `crest.roof` e `crest.led`, com caixas no painel (desativadas, com o motivo, sem cobertura no lado oeste ou sem LED na fachada). **Cobertura:** `core/roofCrest.ts` (`roofCrest`) põe um quadrado no meio do comprimento e da profundidade da cobertura do lado oeste, com `ROOF_CREST_SHARE` (0,8) da profundidade, no máximo `ROOF_CREST_MAX` (40 m), nenhum abaixo de `ROOF_CREST_MIN` (4 m); inclinado como a corda do telhado embaixo dele e erguido acima da maior barriga (arco) mais `ROOF_CREST_LIFT`; na membrana, acima das nervuras. O topo do escudo aponta para o campo (+z), lido de cima do lado oeste. `scene/RoofCrest.tsx` desenha um plano com a textura. **Fachada de LED:** `skinMesh` (core/facadeSkin.ts) ganhou o atributo `crest` (3 por vértice: metros ao longo da parede a partir do meio do trecho, crescendo para a direita de quem olha de fora; metros a partir do meio da altura; tamanho = `CREST_ON_SKIN` (0,6) da altura, no máximo `MAX_SKIN_CREST` = 20 m). O shader do LED (`scene/ledFacadeMaterial.ts`, `setLedCrest`) repete o escudo a cada `CREST_SPACING` (2,5) tamanhos, por cima do padrão, e ele acende junto com o LED; `ledCrestPoint` (core/ledFacade.ts) faz a mesma conta em TypeScript, com testes.
- **Escudo — mosaico de cadeiras (Fase 19, Etapa 5):** campo opcional `crest.seats` = `{ side: 'east' | 'north' | 'south', tier: 0 | 1 | 2 }` (nível do anel), escolhido no painel entre os anéis que existem naquele lado (`mosaicTiers`). `core/crestMosaic.ts`: `mosaicFrame(tier)` pega as fileiras menos `MOSAIC_ROW_MARGIN` (1) em cada ponta (nenhum com menos de `MOSAIC_MIN_ROWS` = 6) e uma largura igual à altura medida na inclinação dos degraus, centrada no setor (x local = 0); `mosaicPoint` dá o ponto da imagem do escudo de cada cadeira: topo nas fileiras de trás, direita do escudo no x local negativo (a direita de quem olha do campo); `paintCrestMosaic` repinta as cores (instanceColor) das cadeiras que caem em partes opacas da imagem; a tribuna de honra fica como está. Em `scene/Stand.tsx`, `useMosaic` desenha o escudo num canvas de 256 px com um contorno escuro grosso (as cadeiras são pixels grandes) e lê os pixels (`getImageData`). Só muda cor: nada de geometria nova, e a capacidade não muda.
- **Escudo:** o editor de escudo gera dados pequenos (formas, cores, iniciais), que cabem no link. Imagens enviadas pelo usuário não cabem no link e ficam só no navegador, até existir backend.
- **Desempenho:** todo elemento repetido (refletores, placas, colunas, árvores) usa `InstancedMesh`. Com muitos elementos, entra um ajuste de qualidade gráfica (Fase 16) para manter os 60 fps.

## Câmera

- Ao enquadrar (e no botão de centralizar), a câmera olha para o centro do campo, do mesmo lado (frente-direita, de cima).
- **Zoom para o cursor** (pedido do dono, 2026-12-06): a roda do mouse ou a pinça aproxima do ponto embaixo do cursor (`zoomToCursor` dos controles), não só do centro; assim dá para ver de perto um gol, um setor ou a cobertura. A câmera chega a 5 m (`MIN_ZOOM_DISTANCE`); o enquadramento automático continua com o mínimo de 20 m (`MIN_CAMERA_DISTANCE`). Os botões + e − aproximam do ponto para onde a câmera está olhando.
- **Enquadramento automático:** quando um estádio inteiro chega (abrir o site, abrir um link, "Novo estádio", "Voltar ao meu estádio"), a câmera se afasta ou se aproxima para o estádio caber na tela (`core/cameraFraming.ts`). A store sinaliza isso com `framingRequest`.
- Edições pequenas (sliders, cores, desfazer) **não** movem a câmera, para não atrapalhar quem está editando.
- O zoom máximo cresce para estádios muito grandes (mínimo 400 m).
- **Botões na tela** (canto inferior esquerdo), pedidos no teste do dono do projeto com touchpad em 2026-12-06: + e − aproximam/afastam ~20% por clique com movimento suave; ⌖ enquadra o estádio inteiro. Os botões ficam fora do canvas e mandam pedidos pelo `useCameraStore`; a cena move a câmera.

## Persistência

- **Salvar no navegador:** `localStorage`, chave `stadium-builder:current`, com salvamento automático (debounce de 1 s) e salvamento imediato ao fechar a página (`pagehide`). Se o navegador bloquear o armazenamento, o app continua funcionando sem salvar.
- **Link compartilhável:** `JSON.stringify(spec)` → `lz-string.compressToEncodedURIComponent` → `#s=<dados>` na URL. Ao abrir, ler o hash, descompactar, validar com zod. O hash é lido à mão (não com `URLSearchParams`), porque o texto compactado pode ter `+`. O estádio padrão gera um link de cerca de 800 caracteres e o grande, de 3 anéis, cerca de 1.500 (o teste garante menos de 2.000, que funciona em qualquer navegador e app de mensagem).
- **Ordem ao abrir o site** (`persistence/startup.ts`): link válido → último estádio salvo → estádio padrão.
- **Abrir o link de outra pessoa** (aprovado em 2026-12-06): antes, o seu estádio é copiado para `stadium-builder:before-link`, e o aviso oferece "Voltar ao meu estádio". Abrir um link do mesmo estádio que você já tem não mostra aviso.
- **Link inválido** (aprovado em 2026-12-06, substitui "carrega o estádio padrão"): avisa e abre o seu último estádio salvo; o padrão só entra se não houver nenhum salvo. Assim um link quebrado nunca apaga o seu trabalho.
- Depois de abrir um link, o `#s=...` sai do endereço: recarregar a página mostra as suas edições. Um link colado numa aba já aberta (só muda o `#`) também é aberto, e pode ser desfeito.
- **Novo estádio:** volta ao padrão como um passo do desfazer (sem janela de confirmação).
- **Imagem própria do escudo (Fase 19, Etapa 6; exceção aprovada em 2026-12-06):** fica FORA do `StadiumSpec`, só neste navegador, na chave `stadium-builder:crest-image` (`persistence/crestImage.ts`: PNG em data URL, reduzida para no máximo 512 px no lado maior, arquivos até 10 MB; qualquer outra coisa nessa chave é ignorada). Não entra no link, no desfazer nem no estádio salvo. `store/useCrestImageStore.ts` guarda a imagem pronta para desenhar (um canvas) e um `version` que cresce a cada troca. Quando existe (e o estádio tem escudo), `drawCrestOnCanvas` desenha a imagem no lugar do escudo em todos os lugares (telões, letreiro, grama, bandeirinhas, cobertura, LED, mosaico); o escudo desenhado continua no spec e é o que quem abre o link vê. O painel sempre avisa para usar só criação própria.
- Sem servidor e sem login no MVP.

## Decisões registradas

| Decisão | Motivo |
|---|---|
| Caixa de areia, não jogo com economia | Escopo viável para 1 dev; o foco é criar e mostrar |
| Geometria gerada por código, sem modelos externos | Leve, parametrizável, sem dependência de Blender |
| Estádios só fictícios | Evitar uso de marcas registradas de clubes |
| Spec único validado por zod | Salvar, compartilhar e galeria futura viram "ler e validar dados" |
| Link com dados comprimidos na URL | Compartilhar sem precisar de backend |
| Anéis superiores com `setback`/`baseHeight` relativos ao anel de baixo | Os anéis se reposicionam sozinhos quando o de baixo muda; aprovado em 2026-12-05 |
| Painel à direita; remover só o anel do topo | Aprovado em 2026-12-05 |
| Link inválido abre o último estádio salvo, não o padrão; link de outra pessoa guarda cópia do seu | Um link quebrado ou alheio nunca apaga o trabalho do usuário; aprovado em 2026-12-06 |
| Formato do estádio (`layout.shape`) vale para todos os anéis | Misturar formatos cria colisões entre anéis; aprovado em 2026-12-06 |
| Fundos (norte/sul) podem ter estilo próprio, por cima do formato do estádio | Pedido do dono do projeto para estádios de "dupla característica" (2026-12-06); variar por fundo, e não por anel, evita anéis atravessando uns aos outros |
| Cobertura por setor (nenhuma/parcial/total) | Trazida da Fase 12 para a Fase 10 a pedido do dono do projeto (2026-12-06) |
| Pista de atletismo só no formato oval | A pista cabe naturalmente na elipse; nos outros formatos as arquibancadas atrás dos gols ficariam ~36 m longe; aprovado em 2026-12-06 |
| Imagem própria do escudo fora do `StadiumSpec`, só no navegador | Única exceção ao "spec único": uma imagem deixaria o link enorme e espalharia uma figura que pode ter direitos de outra pessoa; aprovado em 2026-12-06 |
| oxlint em vez de ESLint | Padrão do modelo atual do Vite; 1 dependência só, mais rápido, sem atrito com o TypeScript 7 |

### Iluminação (Fase 16)

**Dia e noite** (Etapa 1): preferência de quem está vendo, **fora do `StadiumSpec` e do link** (decisão do dono, 2026-12-06). Fica em `store/useViewStore.ts` e sempre começa de dia. O botão ☀/☾ fica junto aos botões de câmera. `core/dayNight.ts` (funções puras, com testes) dá a luz de cada momento da troca: intensidade e cor da luz ambiente e do sol/lua, a cor de fundo, e se aparece o céu de dia ou as estrelas. `scene/SceneLighting.tsx` segue essa função quadro a quadro durante a troca (`DAY_NIGHT_SECONDS`) e para de mexer nas luzes quando chega ao dia ou à noite. Telões, halo e placas de LED usam material que não depende das luzes, por isso se destacam de noite.

**Refletores em torres** (Etapa 2): bloco `lighting: { floodlights: 'towers' }` no spec (sem o bloco, nenhum; os estilos da Etapa 3 entram no mesmo enum, uma escolha só). `core/floodlights.ts`: quatro torres na diagonal de cada quina, `FLOODLIGHT_CLEARANCE` (22 m) além da borda de fora da arquibancada, depois das escadas e rampas da Fase 14 (sem arquibancada na quina, 15 m além do canto do campo). Mastro com pelo menos 40 m e 15 m acima do ponto mais alto do estádio; cabeça de 14 × 7 m com 4 × 8 lâmpadas viradas para o centro do campo. Cada torre tem um cone de luz (spotlight, sem sombra) com abertura calculada para cobrir os cantos do campo e da arquibancada, e nada muito além: por fora do estádio a noite continua escura. Na cena (`scene/Floodlights.tsx`): mastros e cabeças num `InstancedMesh`, lâmpadas em outro (cinza de dia, branco forte de noite), brilho em volta de cada lâmpada com pontos somando luz (sem pacote de pós-processamento). A troca dia/noite é compartilhada pelo objeto `scene/nightAmount.ts` (não é estado do React: muda a cada quadro durante a troca).

**Linha na borda e anel de luz** (Etapa 3): mesmo campo `floodlights` (uma escolha só). `'roof-edge'`: um refletor a cada `ROOF_LAMP_SPACING` (5 m) em cima da borda da frente da cobertura, virado para o centro do campo. `'ring'`: faixa de luz embaixo da borda da frente (`LIGHT_RING_WIDTH`, virada para baixo) e uma tira fina na face da frente da borda, virada para o campo, para aparecer também vista de cima. Os dois precisam de cobertura em algum setor (`floodlightBlocker`): sem ela o painel desativa as opções, e se a cobertura for tirada depois o estilo continua salvo mas nada é desenhado (o painel avisa); não há regra no `superRefine`. A luz vem de um cone por lado com cobertura, saindo do meio da borda (abertura de no máximo `ROOF_MAX_SPREAD`, 75°). O anel de luz convive com o halo e com o anel de LED, que ficam pendurados mais abaixo.

**LED na fachada** (Etapa 4): `lighting.facade: { pattern: 'solid' | 'gradient' | 'stripes' | 'pulse' | 'waves' }`, nas cores primária e secundária do clube. Os dois campos de `lighting` são opcionais, mas o bloco precisa ter pelo menos um (`refine`); a store tira o bloco quando os dois ficam desligados. `core/ledFacade.ts`: a "pele" de LED, `FACADE_OFFSET` por fora da parede de trás do anel mais externo de cada setor, de `FACADE_BOTTOM` até o alto da arquibancada ou, com cobertura, até o alto do fundo da cobertura; cada vértice leva `height` (0 embaixo, 1 em cima). `ledPatternAt` descreve cada padrão em TypeScript (com testes); `scene/ledFacadeMaterial.ts` faz exatamente o mesmo na placa de vídeo (shader), usando o ângulo em volta do centro do campo como posição "em volta do estádio". Por quadro só mudam dois números (tempo e brilho de dia/noite: `DAY_GLOW` 0,4, `NIGHT_GLOW` 1): nenhuma imagem é redesenhada. O material serve para qualquer malha com o atributo `height`, para a Fase 17 aplicar nas fachadas novas.

**Qualidade gráfica** (Etapa 5): Baixa / Média / Alta, preferência do navegador (`localStorage`), fora do spec e do link, como o dia/noite (`useViewStore`). `core/quality.ts` diz o que cada nível liga: `dpr` (Baixa [1, 1], Média [1, 1,25], Alta [1, 1,5], o máximo do CLAUDE.md), brilho das lâmpadas, um cone de luz por refletor (Alta) ou um só vindo de cima do estádio (`overhead` em `core/floodlights.ts`; Média e Baixa), a grade de pontos do LED, e cadeiras como caixas simples (Baixa). O padrão é Alta. `scene/FpsWatch.tsx` mede os quadros por segundo em janelas de 5 s; depois de duas janelas seguidas abaixo de 30 fps, mostra uma vez por visita um aviso com um botão para baixar um nível. Medição no fechamento da fase (estádio grande, 65.324 lugares, noite, torres, LED em ondas, telões atrás dos gols e nos cantos, halo): Alta 95 fps, Média 101, Baixa 120.

### Fachada e estrutura externa (Fase 17)

**Estilos de fachada** (Etapa 1): bloco opcional `facade: { style: 'concrete' | 'metal' | 'cushions' | 'truss' | 'glass', color?: string }` na raiz do spec (sem o bloco, a parede pintada na cor primária, como antes; não sobe a `version`). Cor padrão por estilo (`facadeColor`): concreto cinza, metal = primária do clube, almofadas brancas, treliça = secundária, vidro azul esverdeado; trocar de estilo mantém a cor escolhida. **Pele comum** (`core/facadeSkin.ts`): o contorno por fora da parede de trás do anel mais externo de cada setor, do rodapé (`SKIN_BOTTOM`) ao alto da arquibancada ou do fundo da cobertura; dá pontos, distâncias e normais por setor, `skinPoint` (um ponto a s metros ao longo, a uma altura) e `skinMesh` (triângulos virados para fora, coordenadas de textura em metros e `height` de 0 a 1). O LED da Fase 16 usa a mesma pele; com um estilo de fachada ele fica `STYLE_DEPTH` mais para fora e cobre o estilo. `core/facadeStyles.ts` põe as peças sobre a pele (uma matriz por peça, `InstancedMesh`): almofadas (esfera achatada de 3,6 × 2,4 m, fileiras desencontradas), treliça (montantes, banzos e um X por vão de 6 × 6 m, sobre parede escura), vidro (montantes a cada 1,5 m e travessas a cada 3 m, pele translúcida). Concreto e metal são só a pele com textura de canvas desenhada uma vez (`scene/facadeTextures.ts`: placas de 2 m com juntas e furos de forma; chapa nervurada de 1 m), tingida pela cor. Medido no estádio grande: 88 a 97 fps conforme o estilo.

**Torres estruturais** (Etapa 2): bloco opcional `towers: { style: 'concrete' | 'lattice' }` na raiz do spec (sem o bloco, nenhuma; não sobe a `version`). `core/structureTowers.ts`: uma torre por quina, no centro da rampa helicoidal da Fase 14 (`rampCenter`, 9,5 m além da arquibancada na diagonal), com raio `TOWER_RADIUS` 3,5 m, menor que o vão interno da rampa (4 m): com rampas, a rampa sobe em volta da torre; com escadas, a torre de escada fica entre a arquibancada e a torre sem encostar. Altura = ponto mais alto do estádio + `TOWER_OVER_STADIUM` (10 m). Do topo saem vigas de aço até o alto da cobertura: uma até o meio do canto (quando ele tem cobertura) e uma até cada lado vizinho, perto da quina. Precisa de cobertura em algum setor (`towersBlocker`): sem ela, o bloco fica salvo mas nada aparece, e o painel explica. `stadiumTop` passou de `floodlights.ts` para `structureTowers.ts` (reexportado) para evitar import circular. **Refletores:** com torres estruturais e refletores do tipo `'towers'`, as cabeças ficam no topo delas (`HEAD_ON_TOWER` 1,5 m acima, num poste curto), sem mastros próprios; os cones de luz partem dali. Concreto: cilindros (`InstancedMesh`); treliça: quatro pernas, anéis a cada 6 m e um X por face; vigas e barras num `InstancedMesh` de caixas. Medido no estádio grande com cobertura, rampas e refletores: 92 fps nos dois estilos.

**Temas decorativos** (Etapa 3): bloco opcional `decoration: { theme: 'geometric' | 'tent' | 'dune' }` na raiz do spec (sem o bloco, nenhum; não sobe a `version`). `core/decorations.ts`, sobre a pele comum a `DECORATION_OFFSET` (0,9 m, por fora das peças dos estilos de fachada): **padrão geométrico**, uma tela vazada com estrelas de oito pontas em ladrilhos de 2 m. `geometricMaskAt(u, v)` diz onde a tela é cheia; a textura é desenhada a partir dela, com `alphaTest`, na cor secundária. **Coroa de tenda**, picos triangulares de 8 m de largura ao longo da borda de cima, alternando 6 m e 3,5 m de altura, inclinados 1,2 m para fora, nas cores primária e branca. **Ondas de duna**, faixa dos 5 m de cima até uma borda ondulada (`duneWaveAt`: até 3 m acima do topo, 14 ondas em volta, função só da direção a partir do centro, por isso sem degraus entre setores), em 4 camadas de tons de areia (cor por vértice). O LED (Fase 16) fica sempre por fora: `ledOffset` = `DECORATION_OFFSET` + 0,2 com tema; senão, por fora do estilo de fachada. Sem escolha de cor por enquanto. Medido no estádio grande: 95 a 97 fps.

**Letreiro com o nome** (Etapa 4): bloco opcional `sign: { sides: 'main' | 'all' }` na raiz do spec (`'main'` = só a lateral oeste; `'all'` = as quatro laterais; sem o bloco, nenhum; não sobe a `version`). O texto é `meta.stadiumName` (vazio = nada). `core/stadiumSign.ts`: `signSize(aspect, comprimento da lateral, altura da parede)` dá letras de até `SIGN_HEIGHT` (4 m, no máximo 35% da parede), estreitadas para caber em `SIGN_MAX_WIDTH` (70%) da lateral; `buildStadiumSign(spec, aspect)` faz uma faixa curva sobre a pele, centrada na lateral, `SIGN_MARGIN` abaixo do topo e `SIGN_GAP` por fora do LED (`ledOffset`, logo por fora de estilo e tema), com u de 0 a 1 da esquerda para a direita vista de fora. A cena (`scene/StadiumSign.tsx`) desenha o texto num canvas com fonte do sistema (sem baixar fonte), em maiúsculas, na cor secundária com contorno escuro (legível sobre o LED claro; o contorno não brilha), redesenhado só quando o nome ou a cor mudam; à noite as letras acendem (`emissive` seguindo `nightAmount`). Medido no estádio grande: 98 fps de dia, 101 à noite.
