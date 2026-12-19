# Referências reais para a versão 2

Pesquisa feita em 2026-12-08 para dar mais realismo e liberdade ao construtor.
Este documento é **fonte de números**: o agente deve usar estes valores ao criar limites, padrões e avisos, e citar a linha deste arquivo no código (comentário) quando usar um deles.

**Como ler a confiança de cada número:**
- **[Norma]**: tirado de documento oficial (FIFA, UEFA ou SGSA/Green Guide, pelas páginas públicas)
- **[Caso real]**: medida de um estádio construído, publicada pelo clube, pelo arquiteto, pelo engenheiro ou pela imprensa especializada
- **[Secundária]**: fonte não oficial; usar como padrão, nunca como bloqueio

Os estádios citados são **referência de engenharia e de ideia**. O projeto continua só com estádios fictícios: nada de nomes, escudos ou cópias fiéis de estádios reais nos modelos prontos (regra do `VISAO.md`).

---

## 1. Arquibancada e visibilidade

| Item | Valor | Confiança | Fonte |
|---|---|---|---|
| Profundidade do degrau (público geral) | **mín. 0,80 m** | [Norma] | FIFA 5.2 |
| Largura por cadeira (entre centros) | **mín. 0,50 m** | [Norma] | FIFA 5.2 |
| Espaço livre de passagem na fileira | **mín. 0,40 m** | [Norma] | FIFA 5.2 |
| Cadeiras entre dois corredores | **até ~28**; **até ~14** se a fileira tem corredor só de um lado | [Norma] | FIFA 5.2 |
| Valor C (linha de visão) | **mín. 60 mm**, preferível **90 mm**, ótimo **120 mm** | [Norma] | FIFA 2.3 |
| Ponto de foco do valor C | a **linha lateral mais próxima**, no nível do gramado | [Norma] | Green Guide 12.3 |
| Altura do olho de quem está sentado | **1,2 m** acima do degrau (nenhuma norma pública dá o número; é o valor dos exemplos de cálculo) | [Secundária] | Skill-Lync (exemplo sobre o Green Guide); NRICH "Stadium Sightline" |
| Distância de visão | ótima: até **150 m** do canto oposto do campo; máxima: **190 m** | [Norma] | FIFA 2.3 |
| Linha da bola alta | ver a bola a **15 m** acima do centro do campo e **5 m** acima do gol/lateral oposto | [Norma] | FIFA 2.3 |
| Inclinação máxima da arquibancada | ~**34°** (a FIFA deixa para a norma de cada país) | [Secundária] | Archgyan; BMO Stadium (34°, a mais íngreme da MLS) |
| Inclinação máxima de setor em pé | **25°** | [Norma] | SGSA |
| Densidade em pé | **até 47 pessoas por 10 m²** (4,7 por m²) de área de pé; menos se o setor estiver em más condições (pesquisa de 2026-12-10) | [Norma] | Green Guide 2.9 |
| Barra de apoio (setor em pé) | uma por fileira, **mín. 0,80 m**, de preferência **0,90 m** acima do degrau (pesquisa de 2026-12-10) | [Norma] | SGSA SG01 |
| Setores em pé na FIFA | aceitos, **desde que projetados para ser seguros** (pesquisa de 2026-12-10) | [Norma] | FIFA 5.2 |
| Cadeira de acesso fácil | 0,50 m entre centros, 0,65 m livre à frente, no máximo 3 degraus do corredor | [Norma] | FIFA 5.2 |
| Lugar para cadeirante | **1,4 × 1,4 m** mínimo, acompanhante ao lado com 0,50 m | [Norma] | FIFA 2.3 |
| Faixa plana ao redor do campo | **mín. 2 m**, inclinação depois disso **no máximo 5°** | [Norma] | FIFA 2.3 / 5.3 |
| Guarda-corpo (altura) | **0,80 m** quando fica até 0,53 m à frente de cadeiras fixas; **1,10 m** nos outros casos (pesquisa de 2026-12-10) | [Norma] | Green Guide 11.4 |

**Como o valor C funciona (para o código):** se a inclinação é calculada para manter o valor C constante, o corte da arquibancada vira uma **curva (parábola)**: os degraus **crescem para trás** (mais suave perto do campo, mais íngreme no alto; num exemplo de 30 fileiras com C = 90, de 260 a 380 mm, ou 18° a 25°). As fileiras de baixo são as mais sensíveis. Fórmula do Green Guide 12.3, para o degrau seguinte: **N = (R + C) × (D + T) ÷ D − R** (D = distância horizontal do olho ao ponto de foco, R = altura do olho acima dele, T = profundidade do degrau). *Corrigido em 2026-12-08: a versão anterior dizia "mais íngreme perto do campo", o contrário do que a fórmula dá.* Isso permite calcular a altura de cada degrau a partir de um valor C escolhido pelo usuário, em vez de ele digitar alturas. (Wikipedia, "Sightline (architecture)")

**Corpo sentado (torcedores)** [Secundária; pesquisa de 2026-12-18, Fase 37]: medidas de adultos dos EUA (pesquisa ANSUR II do exército americano, 2012, resumida pela NC State University), média e desvio, mulheres / homens: **altura sentado** (do assento ao topo da cabeça) **0,857 / 0,918 m** (±0,035 / ±0,036); **largura dos ombros** (bideltoide) **0,450 / 0,509 m** (±0,029 / ±0,033); comprimento da cabeça 0,19 / 0,20 m. A tabela oficial da ISO 7250 é paga e não foi lida; não achamos tabela brasileira aberta. No construtor (Fase 37, Etapa 3), cada torcedor sorteia altura e ombros entre o percentil 5 e o 95, e senta um pouco mais baixo por estar encostado (aparência).

## 2. Campo e área ao redor

| Item | Valor | Confiança | Fonte |
|---|---|---|---|
| Campo recomendado | **105 × 68 m** | [Norma] | FIFA 5.3; UEFA categorias 2 a 4 |
| Campo aceito (categoria 1 UEFA) | 100–105 × 64–68 m | [Norma] | UEFA |
| Espaço até as placas (estádio grande) | **5 m** atrás de cada gol, **4 m** além de cada lateral | [Norma] | FIFA 5.3 |
| Espaço até as placas (estádio pequeno) | **4 m** atrás do gol, **3 m** na lateral | [Norma] | FIFA 5.3 |
| Áreas de aquecimento | normalmente atrás de cada gol | [Norma] | FIFA 5.3 |

## 3. Circulação, entrada e saída

| Item | Valor | Confiança | Fonte |
|---|---|---|---|
| Tempo de saída da arquibancada até o sistema de saída | **8 min** (pode ser menor, até ~2,5 min, conforme risco de incêndio) | [Norma] | SGSA, exemplos de cálculo |
| Vazão máxima de saída | **66 pessoas/metro/min** em degraus; **82** em piso plano | [Norma] | SGSA, página de saída |
| Tempo de entrada (para calcular catracas) | **60 min** | [Norma] | FIFA 5.1 |
| Vazão de entrada por catraca | **até 660 pessoas/hora** | [Norma] | SGSA (Green Guide), página de entrada |
| Corredor mínimo | **1,2 m**; **1,8 m** onde dois cadeirantes precisam se cruzar | [Norma] | FIFA 2.3 |
| Altura livre mínima | **2,4 m** | [Norma] | FIFA 2.3 |
| Escada | mudar de direção depois de no máximo **36 degraus** | [Norma] | FIFA 2.3 |
| Grade do perímetro externo | **mín. 2,5 m** de altura | [Norma] | FIFA 5.1 |
| Portão acessível | **mín. 1,0 m** de largura | [Norma] | FIFA 5.1 |
| Tamanho de uma catraca | passagem de **600 a 900 mm**; módulo de **1,4 a 1,6 m** de comprimento; cerca de **1 m** de altura. No construtor: 0,9 m por catraca, 1,5 m de comprimento (Fase 33) | [Secundária] | Guia de tamanhos de fabricante de catracas |

| Marquise de entrada | parte de baixo a cerca de **3,4 m** do chão (produto de marquise vendido para estádios: 3.375 mm no ponto mais baixo, 3.580 mm no total). FIFA não dá número: pede só que a altura livre considere placas e telas. No construtor, o vão das entradas da fachada tem 3,4 m, nunca menos que os 2,4 m acima (Fase 36) | [Secundária] | Ficha técnica de marquise de estádio de fabricante; FIFA 5.1 |

Observação: uma fonte secundária (Archgyan) cita 109 e 73 pessoas/m/min. **Vale o número da SGSA** (66 e 82).

## 4. Entorno e operação (o que fica fora da arquibancada)

- **Dois perímetros** [Norma, FIFA 5.1]: o externo (grade, revista de veículos e pessoas) e o interno (catracas e validação do ingresso). Catracas **não servem de saída**: as saídas são portões próprios, sem obstáculos.
- **Estacionamento** [Norma, FIFA 5.1]: o público estaciona **fora** do perímetro externo. Dentro dele só ficam vagas marcadas para jogadores e arbitragem, autoridades, caminhões de TV, equipamentos e emergência. Os caminhos de carros e de pedestres devem ser separados.
- **Ônibus dos times** [Norma, FIFA]: área própria de embarque e desembarque dos ônibus, ligada aos vestiários. Entre os vestiários e essa área fica a **zona mista**, onde a imprensa entrevista os jogadores.
- **Tamanho de um ônibus** [Norma, Resolução CONTRAN nº 882/2021]: veículo não articulado com **até 14 m** de comprimento, **2,60 m** de largura e **4,40 m** de altura. No construtor, as vagas dos ônibus dos times usam essas medidas (Fase 33).
- **Vestiários** [Norma, FIFA 6.1]: dois conjuntos, idealmente em lados opostos do túnel dos jogadores e perto da arquibancada principal.
- **Área de transmissão** [Norma, UEFA art. 36]: pátio para os caminhões de TV. Mínimo de **300 m²** (categoria 1), **400** (2), **600** (3) e **1.000 m²** (categoria 4).
- **Vagas VIP** [Norma, UEFA]: 20 / 50 / 100 / **150** por categoria (1 a 4).
- **Lote urbano mínimo** [Norma, Lei federal 6.766/79 (parcelamento do solo urbano), art. 4º, II]: **125 m²** e **5 m** de frente. O recuo do prédio em relação à calçada não tem número nacional: cada município define o seu no zoneamento. No construtor, os lotes da cidade ao redor (Fase 34), com recuos de escolha visual.
- **Rua local** [Norma municipal, Vinhedo/SP, Lei Complementar 79/2007]: largura mínima de **12 m**, com **8 m** de leito carroçável e **2 m** de calçada de cada lado. Leis municipais de parcelamento também limitam o comprimento da quadra; a quadra do construtor (92 m) fica bem abaixo desses limites. No construtor, as ruas da cidade ao redor (Fase 34).
- **Árvores na calçada** [Norma municipal, Prefeitura de São Paulo, Manual Técnico de Arborização Urbana, 3ª ed., 2015, Tabelas 01 e 03]: calçada com menos de **1,90 m** não recebe árvore; de **1,90 a 2,09 m**, canteiro de **0,60 m** e tronco adulto de até **0,50 m** (árvore pequena); acima de **2,80 m**, canteiro de **1,40 m** e tronco de até **1,20 m**. Distância mínima da esquina: **5 m**; entre árvores: **5 m** (pequenas), **8 m** (médias), **12 m** (grandes). Faixa livre para pedestres de **1,20 m**. No construtor, as árvores das calçadas da cidade ao redor (Fase 34).
- **Ponto de ônibus** [Secundária, WRI Brasil, Caderno Técnico para Projetos de Mobilidade Urbana]: largura mínima de **2,40 m** (**1,20 m** para o abrigo e **1,20 m** para embarque e desembarque), com **1,20 m** livres atrás; baia de no mínimo **36 m** para ônibus padron de até **12 m**. **Área de parada** pintada na rua: **2,70 m** a partir do meio-fio [Norma municipal, CET-SP, Manual de Sinalização Urbana, vol. 10]. FIFA e UEFA não trazem números para o transporte público; não achamos um. No construtor, o ponto de ônibus e a entrada do metrô (Fase 33).
- **Vaga de automóvel** [Norma municipal, Código de Obras de Porto Velho]: **12,50 m²**, com **2,50 m** de largura (2,50 × 5,00 m). Outras cidades pedem um pouco menos (São Paulo: 2,20 × 4,50 m). **Corredor** para vagas a 90°: **5,00 m** [Secundária, guias de projeto de garagem]. No construtor, as vagas VIP (Fase 33) e os estacionamentos do entorno usam 2,50 × 5,00 m.
- **Capacidade mínima sentada** [Norma, UEFA]: 200 / 1.500 / 4.500 / **8.000** (categorias 1 a 4).
- **Iluminação para TV, categoria 4 UEFA** [Norma, regulamento de 2025]: **1.400 lux** no plano horizontal e **1.000 lux** no vertical.
- **Altura livre sobre a rua** [Norma, DNER/DNIT, Manual de Projeto Geométrico de Rodovias Rurais, 5.5.4]: o gabarito vertical tradicional no Brasil é de **5,50 m**; em casos específicos pode cair a 4,50 m. No construtor, só o que fica acima de 5,50 m pode avançar do lote sobre a rua (Fase 32). Até onde pode avançar não tem norma nem medida publicada (nem da Bombonera): o limite é o outro lado da rua desenhada, decisão do dono em 2026-12-13.
- **Veículos** [Secundária e cálculo; pesquisa de 2026-12-18, Fase 37]: um hatch compacto vendido no Brasil mede cerca de **4,0 × 1,72 × 1,47 m** (ficha publicada por AutoPapo); compactos e SUVs de entrada de 4,1 a 4,2 m têm **2,57 a 2,60 m** entre os eixos. No construtor, o carro usa 4,0 × 1,72 × 1,47 m e 2,5 m entre eixos (cabe na vaga de 2,50 × 5,00 m). **Pneu** [Cálculo, leitura do código do pneu]: 185/65 R15 = aro de 381 mm + 2 × 120 mm de flanco ≈ **0,62 m** de diâmetro (carro); 295/80 R22.5 = 571 mm + 2 × 236 mm ≈ **1,04 m** (ônibus e caminhão). **Faróis**: a Resolução CONTRAN 294/2008 (Anexo I, 4.15.4.2) pedia dispositivos de iluminação entre **0,25 m** e **1,00 m** do chão; foi substituída pela 667/2017, cujo texto com os números não pudemos ler. Os faróis do construtor ficam nessa faixa. Altura do ônibus da linha (3,2 m) e do caminhão de TV (4 m): aparência, abaixo dos 4,40 m do CONTRAN 882.
- **Mobiliário na calçada** [Norma municipal; pesquisa de 2026-12-18, Fase 36]: bancos, lixeiras, postes e placas ficam na **faixa de serviço**, junto ao meio-fio (Manual de Calçadas de Porto Alegre); o Rio pede **0,50 m** entre o meio-fio e o mobiliário (**0,80 m** para os maiores, como abrigos de ônibus; Calçadas Cariocas); São Paulo pede **2,10 m** livres embaixo de coberturas de mobiliário (Cartilha de Calçadas). **Não achamos** norma com a distância entre lixeiras (São Paulo as concentra onde há mais gente, sem distância fixa), nem medidas de banco, nem altura e distância de postes de praça: a NBR 5101 dá classes de iluminação para pedestres (P1 a P4, em lux), não tamanhos de poste, e as normas municipais com tabelas de altura de montagem (Rioluz) não puderam ser lidas. Na Etapa 4 da Fase 36 essas medidas serão de aparência, marcadas assim no código, a menos que uma nova busca ache números.
- **Postes de iluminação** [Secundária; pesquisa de 2026-12-18, Fase 39]: em ruas estreitas residenciais, comerciais e históricas, postes de **8 a 10 m**, espaçados de **2,5 a 3 vezes a altura** (Global Street Design Guide, GDCI/NACTO); guias norte-americanos falam em 3 a 4 alturas e em 25 a 30 pés (7,6 a 9 m) nas ruas locais. Postes de pedestre e de praça: **3 a 4,5 m** (10 a 15 pés), em textos de fabricantes, sem norma. Ainda **sem norma brasileira** com altura e distância (a NBR 5101 dá só níveis de luz). No construtor: rua 8 m a cada 24 m, avenida 10 m a cada 30 m, pedestre 4,5 m a cada 15 m (o mesmo poste dos caminhos da Fase 36); os braços são de aparência.
- **Talude de corte em solo** [Secundária, DER-MG]: **1 (horizontal) : 1,5 (vertical)**; em rocha 1 : 8; aterros 3 : 2. No construtor, o talude da margem do lago do estádio rebaixado usa a inclinação de corte em solo, e a colina em volta do estádio usa a de aterro, 3 : 2 (Fase 32).

## 5. Cobertura

### Proteção contra chuva [Norma, FIFA 2.5]
Medida pelo ângulo entre o assento e a borda da cobertura (linha de gotejamento):
- mais de **30°**: bem protegido
- de **15° a 30°**: proteção moderada, depende do vento
- menos de **15°**: pouca proteção

Isso pode virar um **mapa de calor "quem se molha"** e um aviso no relatório de viabilidade.

### Sistemas estruturais e tamanhos reais

| Sistema | Como funciona | Maior exemplo encontrado | Confiança |
|---|---|---|---|
| Treliça em balanço | vigas que avançam a partir do fundo da arquibancada | **73 m** de balanço (Estádio de Xangai) | [Caso real] |
| Balanço horizontal | idem, em concreto ou aço | **54 m** (Estádio Olímpico de Guangdong) | [Caso real] |
| Mastros com cabos | mastros sustentam a cobertura por cabos | 24 mastros, **58 m** de balanço, diâmetro de **246 m** (King Fahd, Riad) | [Caso real] |
| "Roda de bicicleta" (anel de compressão + anel de tração + cabos) | um anel externo comprimido e um interno tracionado, ligados por cabos, sem pilares no meio | **307 m** de diâmetro (Lusail, Catar); Mané Garrincha com 48 pontos de fixação dos cabos no anel | [Caso real] |
| Arco único | um arco sustenta a cobertura | **315 m** de vão (arco de Wembley) | [Caso real] |
| Retrátil tipo íris | 8 "pétalas" triangulares andando em linha reta em trilhos, parecendo girar | abertura oval de **104 m**; pétalas de ~67 m; abre em ~8 min (Mercedes-Benz Stadium) | [Caso real] |
| Cobertura independente | grande cobertura separada do estádio, apoiada no chão em poucos pontos | toca o chão em **4 pontos** e cobre também uma praça (SoFi Stadium) | [Caso real] |

**Uso no projeto:** cada sistema ganha um **vão máximo plausível**. Acima do maior exemplo real, o relatório avisa "nunca construído"; muito acima, bloqueia.

### Materiais de cobertura e fachada
- **Membrana de PTFE** (fibra de vidro revestida), translúcida e autolimpante: Mané Garrincha. [Caso real]
- **ETFE** (filme plástico translúcido em painéis ou almofadas infladas), muito mais leve que vidro: SoFi (cerca de 300 painéis triangulares), Mercedes-Benz (pétalas do teto). [Caso real]
- **Almofadas de ETFE iluminadas por LED** na fachada, em milhões de cores: Allianz Arena, com cerca de 2.800 almofadas em forma de losango (as fontes variam entre 2.760 e 2.874). [Caso real]
- **Fachada em "vaso"** de painéis triangulares planos sobre estrutura de aço, com aberturas que deixam a luz entrar: Lusail. [Caso real]

## 6. Casos que mostram a liberdade que o editor precisa ter

| Estádio | O que ele ensina | O que o editor precisa permitir |
|---|---|---|
| **La Bombonera** | Forma de "D": três lados com arquibancadas íngremes e um quarto lado mais plano, só de camarotes, porque o terreno não permitia mais. As bandejas superiores avançam por cima da rua. | **Cada lado com parâmetros próprios** (assimetria); um tipo de lado **"paredão de camarotes"**; **limite de terreno** com **balanço sobre a rua** |
| **Mané Garrincha** | Uma colunata circular de **288 colunas de 36 m** e uma cobertura circular com anel de compressão, ao redor de uma arquibancada que acompanha o campo retangular. | **Envoltória separada da arquibancada**: o formato da fachada/cobertura não precisa ser igual ao formato dos anéis |
| **Mercedes-Benz Stadium** | Teto retrátil de pétalas e telão-halo de ~17 m de altura e ~335 m de volta, preso na borda da abertura. | Teto retrátil tipo íris; telão ligado à abertura do teto (o halo já existe na Fase 15) |
| **SoFi Stadium** | Gramado **30 m abaixo do nível da rua** (restrição de altura por causa do aeroporto); cobertura de ETFE que não toca as paredes do estádio; telão oval de dupla face a **37 m** do campo, maior que o próprio campo. | **Estádio rebaixado** no terreno; **cobertura independente**; telão de dupla face |
| **Olympiastadion (Berlim)** | Anel inferior **12 m abaixo do terreno**; a reforma de 2000–2004 baixou o campo mais **2,65 m**. Por fora a terra chega à parede, e o estádio parece baixo visto da rua. | **Estádio rebaixado** com **aterro** em volta, entrada no nível da rua |
| **Michigan Stadium (Ann Arbor)** | Cavado no chão em 1926: o campo fica fundo e as arquibancadas sobem da escavação até o terreno, sem buraco em volta. | **Aterro** em volta |
| **Quzhou Stadium (China, MAD)** | Abrigado na terra: arquibancadas sob colinas de grama suaves, o estádio parece uma cratera verde no parque. | **Colina** encostada na parede |
| **Proposta do BIG para Washington (2016, não construída)** | Um fosso de água em volta do estádio, atravessado por pontes que o ligam aos parques. | **Lago** em volta, com passarelas |
| **Lusail** | Arquibancada vista de fora como um "vaso" dourado; entradas sob a curva da fachada; estádio sobre um **pódio** largo. | Fachada que segue o corte da arquibancada; **pódio/plataforma** de acesso |
| **Estádio Más Monumental (Buenos Aires), reforma de 2020 a 2025** — "Reforma que tirou a pista de atletismo" [Secundária] | A pista saiu, o gramado foi **rebaixado cerca de 1,80 m** ("quase dois metros"; cerca de 35 mil m³ de terra escavada), e **arquibancadas baixas novas** foram construídas nos quatro lados, na frente do anel oval antigo, até a beira do gramado. A distância do torcedor ao campo caiu de **~35 m para ~12 m** e a capacidade subiu de **~72 mil para ~85 mil**. | **Tirar a pista e aproximar a arquibancada** (Fase 35, refeita na Fase 42): o próprio anel inferior é remodelado até perto do campo, com o campo rebaixado 1,80 m (`PITCH_DROP`) |
| **Maracanã** | Cobertura de cabos com um anel de compressão sobre **60 pilares** e três anéis de tração. | Mesma "roda de bicicleta" com pilares visíveis por fora |

### Paredão de camarotes (pesquisa de 2026-12-08)

| Item | Valor | Confiança | Fonte |
|---|---|---|---|
| Andares de camarotes empilhados num lado | **até 4** (Ford Field: "four levels of suites", o maior encontrado); **3** é comum (Nissan Stadium: três níveis de suítes) | [Caso real] / [Secundária] | Site do Ford Field; SuiteHop (Nissan Stadium) |
| Lado plano só de camarotes | La Bombonera tem um quarto lado plano, uma parede de camarotes ("palcos"); as fontes não dizem quantos andares | [Secundária] | EventEscapes (guia de lugares da Bombonera) |

**Uso no projeto:** o paredão vai de **1 a 4 andares**, padrão **3**. Cada andar usa as medidas dos camarotes da Fase 11 (3 m livres + 1 m de laje, 5 m de fundo): são escolhas do projeto, não números de norma.

## 7. Foto realista: o que é possível

| Caminho | O que entrega | Limite | Confiança |
|---|---|---|---|
| **Melhorar o tempo real** (texturas PBR, céu HDRI, oclusão de ambiente, brilho) | O editor fica bem mais bonito, sem esperar | Não chega a parecer foto | [Provável] |
| **Path tracing no navegador** (`three-gpu-pathtracer`, feito para three.js) | Luz fisicamente correta, fiel ao modelo; a imagem melhora aos poucos | Lento em GPU integrada: uma foto pode levar minutos; só serve para foto parada | [Provável] |
| **IA a partir do 3D** (mapa de profundidade + contornos → modelo de difusão com ControlNet) | Pode parecer uma foto de verdade, com texturas, gente e céu | Precisa de servidor e API paga; **inventa detalhes**: a imagem não é fiel ao estádio | [Provável] |

**Materiais (PBR)** [Secundária; pesquisa de 2026-12-18, Fase 38]: nos materiais "fisicamente corretos", o **metal** vale 1 para metais e 0 para o resto, sem meio-termo (Unreal Engine). **Cor medida** (albedo, de 0 a 1; base aberta Physically Based): concreto **0,51**; asfalto novo **0,043**; grama cerca de **0,1**; pneu **0,023**; aço inox cerca de **0,64**; pintura de carro **0,10** (preta, de referência). **Aspereza** (0 = espelho, 1 = fosco): plástico brilhante **0,1** e fosco **0,4** (tabela de materiais da Roblox); vidro de janela **0** (Autodesk). Pintura de carro tem um verniz transparente por cima (PlayCanvas). **Não achamos** aspereza publicada para concreto, asfalto, membrana, grama e pintura: no construtor, aparência, marcada no código. **Efeitos:** a oclusão de ambiente GTAO do three.js é melhor e mais cara que a SSAO (documentação do three.js); o brilho (bloom) também pesa em GPU integrada (fórum do three.js); cada efeito é uma passada a mais na tela inteira.

Recomendação: path tracing como "Foto realista" (fiel) e IA, se um dia entrar, como **"Imagem artística por IA"**, com aviso claro de que é uma interpretação.

**Decisão de 2026-12-18:** a foto realista virou a IA, sem servidor: o usuário gera a imagem no Gemini com a própria conta (Fase 40), com aviso de que é uma interpretação. O path tracing (Fase 41) foi cancelado.

---

## Fontes

- Marquise de estádio (ficha técnica de fabricante, acrescentado em 2026-12-18): https://www.bsfg.co.uk/stadium-canopy/206.0079
- Mobiliário na calçada (acrescentado em 2026-12-18): Manual de Calçadas de Porto Alegre, https://prefeitura.poa.br/sites/default/files/usu_doc/cartadeservicos/Manual%20de%20calçadas%20de%20Porto%20Alegre.pdf ; Calçadas Cariocas, https://desenvolvimentourbano.prefeitura.rio/wp-content/uploads/sites/52/2025/04/25.LIVRETOCalcadas.revCG_A5.pdf ; Cartilha de Calçadas de São Paulo, https://www.prefeitura.sp.gov.br/cidade/secretarias/upload/Cartilha%20de%20Cal%C3%A7adas%202020.PDF ; papeleiras em São Paulo, https://prefeitura.sp.gov.br/web/subprefeituras/w/s%C3%A3o-paulo-tem-cerca-150-mil-papeleiras-para-refor%C3%A7ar-a-limpeza-urbana ; classes de iluminação para pedestres da NBR 5101, https://www.normas.com.br/visualizar/artigo-tecnico/1476/nbr-5101-procedimento-para-a-iluminacao-publica

- FIFA Football Stadiums Guidelines, seção 2.3 Stadium Bowl: https://publications.fifa.com/fr/football-stadiums-guidelines/general-process-guidelines/design/stadium-bowl/
- FIFA, 5.2 Seating and Standing Areas: https://publications.fifa.com/fr/football-stadiums-guidelines/technical-guideline/stadium-guidelines/seating-and-standing-areas
- FIFA, 5.3 Pitch Dimensions and Surrounding Areas: https://publications.fifa.com/fr/football-stadiums-guidelines/technical-guideline/stadium-guidelines/pitch-dimensions-and-surrounding-areas
- FIFA, 5.1 Precinct and Perimeter: https://publications.fifa.com/fr/football-stadiums-guidelines/technical-guideline/stadium-guidelines/precinct-and-perimeter/
- FIFA, 2.5 Roof: https://publications.fifa.com/de/football-stadiums-guidelines/general-process-guidelines/design/roof/
- FIFA, 6.1 Players and Officials: https://publications.fifa.com/de/football-stadiums-guidelines/technical-guideline/main-user-groups/players-and-officials/
- FIFA Stadium Safety and Security Regulations (zona mista e ônibus dos times): https://digitalhub.fifa.com/m/682f5864d03a756b/original/xycg4m3h1r1zudk7rn
- UEFA Stadium Infrastructure Regulations, art. 16 (iluminação): https://documents.uefa.com/r/PxVtjcYr9Ntgwd0wYgq2xw/P1QRtOar3QJL_XQWZllUsg
- UEFA, art. 36 (área de transmissão): https://documents.uefa.com/r/PxVtjcYr9Ntgwd0wYgq2xw/PHTPDdalQIIISrmHzV_tZQ
- Categorias UEFA (resumo): https://en.wikipedia.org/wiki/UEFA_stadium_categories
- SGSA, saída (vazões): https://sgsa.org.uk/physical-factors/circulation/egress/
- SGSA, entrada (660 pessoas por catraca por hora, acrescentado em 2026-12-08): https://sgsa.org.uk/physical-factors/circulation/ingress/
- Green Guide 2.9 (densidade em pé, 47 por 10 m²; acrescentado em 2026-12-10): https://ficheiros.parlamento.pt/DILP/Dossiers_informacao/Violencia_Desporto/green-guide.pdf
- SGSA SG01, setor em pé com barras (acrescentado em 2026-12-10): https://sgsa.org.uk/wp-content/uploads/2024/01/SG01-Safe-standing-in-seated-areas-July-2022.pdf
- SGSA, setores em pé: https://sgsa.org.uk/physical-factors/spectator-accommodation/standing/
- SGSA, exemplo de cálculo (8 min): https://sgsa.org.uk/wp-content/uploads/2024/02/Worked-Example-B-Cricket.pdf
- Linha de visão e valor C: https://en.wikipedia.org/wiki/Sightline_(architecture)
- Green Guide 12.3 (fórmula do valor C e ponto de foco na linha lateral): https://ficheiros.parlamento.pt/DILP/Dossiers_informacao/Violencia_Desporto/green-guide.pdf
- Exemplo de cálculo do valor C, olho a 1,2 m do degrau: https://skill-lync.com/tools/stadium-seating-sightline-calculator e https://nrich.maths.org/problems/stadium-sightline
- Inclinação de 34°: https://archgyan.com/how-to-design-a-stadium/ e https://sightlinecommercial.com/articles/bolstering-fan-engagement-through-structural-enhancements
- La Bombonera (forma de D): https://www.elimparcial.com/deporte/2024/09/22/por-que-el-estadio-de-boca-tiene-la-forma-de-la-letra-d e https://trivela.com.br/america-do-sul/argentina/as-imagens-antigas-da-bombonera-a-caixa-de-bombons-que-alimenta-sonhos-e-pesadelos-ha-80-anos/
- Gabarito vertical de 5,50 m: Manual de Projeto Geométrico de Rodovias Rurais (DNER/IPR), item 5.5.4, https://lief.if.ufrgs.br/pub/cref/pe_Goulart/Material_de_Apoio/Artigos%20Extras/Manual%20Projeto%20Geometrico%20-%20DNER.pdf ; e DAER/RS, Normas de Projetos Rodoviários, https://www.daer.rs.gov.br/upload/arquivos/201607/27143350-normas-projetos-geometrico.pdf
- Talude de corte 1 : 1,5: DER-MG, trabalho de projeto geométrico e terraplenagem de rodovia rural, https://www.der.mg.gov.br/files/335/Trabalhos-Academicos/2211/Projeto-geometrico-e-terraplenagem-para-implatacao-e-pavimentacao-de-rodovia-rural.pdf
- Mané Garrincha (colunas e cobertura): https://bmcnews.com.br/?p=388853 e https://jornaldebrasilia.com.br/brasilia/cobertura-do-estadio-nacional-de-brasilia-segue-em-ritmo-acelerado/
- Mercedes-Benz Stadium: https://www.guinnessworldrecords.com/world-records/553692-largest-aperture-style-retractable-stadium-roof , https://hok.com/projects/view/mercedes-benz-stadium e https://www.aisc.org/modernsteel/news/2017/september/time-lapse-video-captures-mercedes-benz-stadium-construction/
- SoFi Stadium: https://www.architecturalrecord.com/articles/15494-sofi-stadium-and-hollywood-park-by-hks-with-studio-mla , https://www.dezeen.com/?p=2342937 e https://issuu.com/iaks/docs/sb_2-2022_en_gesamt_upload/s/15596780
- Olympiastadion de Berlim (12 m abaixo do terreno; campo baixado 2,65 m na reforma): https://en.wikipedia.org/wiki/Olympiastadion_(Berlin) e https://wsdg.com/projects-items/olympiastadion-berlin/
- Michigan Stadium (escavação de 1926): https://record.umich.edu/articles/i/
- Quzhou Stadium (MAD): https://www.i-mad.com/projects/quzhou-sports-park?page=2 e https://www.archipanic.com/quzhou-stadium/
- Proposta do BIG com fosso e pontes: https://www.cladglobal.com/CLADnews/architecture_design/Bjarke-Ingels-BIG-NFL-Washington-Redskins-Washington-DC-stadium-design-architecture-American-football/322544
- Lusail: https://www.dezeen.com/?p=1844284 e https://www.bdonline.co.uk/briefing/world-cup-qatar-2022-lusail-stadium-by-foster--partners/5120258.article
- Allianz Arena: https://britannica.com/topic/Allianz-Arena e https://en.wikipedia.org/wiki/Allianz_Arena
- Coberturas (recordes): https://www.thorntontomasetti.com/project/shanghai-stadium , https://www.guinnessworldrecords.com/world-records/114027-largest-stadium-tensile-roof , https://www.guinnessworldrecords.com/world-records/81251-longest-single-span-roof-structure , https://structurae.net/en/structures/guangdong-olympic-stadium
- Maracanã (anéis da cobertura): https://www.uai.com.br/?p=191599
- Green Guide 11.4 (alturas de guarda-corpo, acrescentado em 2026-12-10): https://www.westminster.gov.uk/media/document/guide-to-safety-at-sports-grounds
- Paredão de camarotes: https://www.fordfield.com/stadium-info/about-ford-field , https://suitehop.com/venues/nissan-stadium-suites e https://eventescapes.com/venues/la-bombonera/seating-guide
- Path tracing para three.js: https://github.com/gkjohnson/three-gpu-pathtracer
- Reforma que tirou a pista de atletismo (acrescentado em 2026-12-17): https://topfootballstadiums.com/the-transformation-of-the-estadio-mas-monumental/ e https://elmarketingdeportivo.com/monumental-avances-81000-espectadores/
- Árvores na calçada (acrescentado em 2026-12-16): https://www.prefeitura.sp.gov.br/cidade/secretarias/upload/meio_ambiente/MANUALARBORURBrev.pdf
- Lote urbano mínimo (acrescentado em 2026-12-16): https://www.planalto.gov.br/ccivil_03/leis/l6766compilado.htm
- Rua local (acrescentado em 2026-12-16): https://www.camaravinhedo.sp.gov.br/proposicoes/Leis-Complementares/2007/1/0/53989
- Ponto de ônibus (acrescentado em 2026-12-15): https://www.mobilize.org.br/midias/pesquisas/sistemas-de-prioridade-ao-onibus---caderno-tecnico.pdf e https://www.cetsp.com.br/media/392046/msuvol10_parte1_pontodeonibusrev01.pdf
- Vaga de automóvel (acrescentado em 2026-12-15): https://semec.portovelho.ro.gov.br/artigo/19945/secao-viii-das-areas-de-estacionamento ; corredor de 5 m: https://www.projetopark.com.br/largura-corredor-circulacao-garagem/
- Dimensões de ônibus, Resolução CONTRAN nº 882/2021 (acrescentado em 2026-12-15): https://www.legisweb.com.br/legislacao/?id=425133
- Tamanho de catraca (acrescentado em 2026-12-15): https://turnstilesfactory.com/blog/turnstile-gate-size-guide
- Medidas de carro compacto (acrescentado em 2026-12-18): https://autopapo.com.br/noticia/tamanho-carro-segmentos-populares/ ; pneu 185/65 R15: https://www.continental-tires.com/pt/pt/products/car/discover/by-tire-size/185-65-r15/ ; altura dos faróis, Resolução CONTRAN 294/2008: https://www.normasbrasil.com.br/norma/resolucao-294-2008_107229.html
- Corpo sentado, percentis de adultos dos EUA (ANSUR II, 2012; resumo da NCSU, acrescentado em 2026-12-18): https://ergocenter.ncsu.edu/wp-content/uploads/sites/358/2026/02/01-Anthropometry-Summary-Tables.pdf
- Materiais PBR (acrescentado em 2026-12-18): https://physicallybased.info ; https://create.roblox.com/docs/art/modeling/material-reference ; https://help.autodesk.com/cloudhelp/2026/ENU/3DSMax-Lighting-Shading/files/GUID-C1328905-7783-4917-AB86-FC3CC19E8972.htm ; https://dev.epicgames.com/documentation/unreal-engine/physically-based-materials-in-unreal-engine ; https://developer.playcanvas.com/user-manual/graphics/physical-rendering/physical-materials ; GTAO: https://threejs.org/docs/pages/GTAOPass.html ; bloom em GPU Intel: https://discourse.threejs.org/t/unrealbloompass-poor-performance-on-macos-safari-with-intel/42606
- Postes de iluminação (acrescentado em 2026-12-18): https://globaldesigningcities.org/publication/global-street-design-guide/utilities-and-infrastructure/lighting-and-technology/lighting-design-guidance/ ; regra de 3 a 4 alturas: https://www.leappole.com/blog/common-lamp-pole-configurations-for-urban-road-engineering-lighting/
- Renderização por IA a partir do 3D: https://www.studiomatrx.org/students/ai-assisted-design-workflows/diffusion-on-the-viewport e https://docs.comfy.org/tutorials/controlnet/depth-controlnet.md
