# Catálogo de arquitetura: fachadas e coberturas

Lista das opções das Fases 29 a 31 (`ROADMAP.md`): **104 opções** (60 fachadas e 44 coberturas), todas feitas. Os 36 animais saíram com a Fase 31, cancelada em 2026-12-13. Aprovado pelo dono em 2026-12-12. Cada linha vira **uma linha de dados** em `src/core/catalog/`, nunca um componente novo. Quem preenche é o agente `catalogo-arquitetura`.

**Regras**
- Nomes e formas são originais. Estádios reais só inspiram uma ideia geral (malha, pregas, almofadas, escamas). Nada de réplica, nome, marca ou combinação que identifique um estádio real.
- `id` não muda depois de publicado: ele fica guardado no link.
- **Par** é só uma sugestão ("combina com"); qualquer fachada aceita qualquer cobertura.
- Nível: **S** simples e comum, **M** médio, **X** sofisticado ou tecnológico.

## Motores (o código; poucos e reaproveitados)

| Fachada | O que gera | Parâmetros |
|---|---|---|
| **P** painéis | placa repetida em grade | forma, tamanho, relevo, giro, desencontro, mistura de cores |
| **B** barras | malha de barras | traçado (vertical, losango, ninho, trama, torcida), espessura, camadas |
| **R** recortes | pele com furos desenhados por textura | desenho do furo, tamanho, variação, brilho à noite |
| **D** dobras | pele em relevo | perfil (prega, cristal, onda), profundidade, passo |
| **L** linhas | faixas horizontais | altura, inclinação, ondulação |
| **A** arcos | arcos, colunas e contrafortes colados à parede | vão, altura, forma do arco |
| **M** mosaico | peças de cores misturadas | paleta, tamanho, peças vazadas |

Toda fachada também escolhe um **perfil** visto de lado: reto, abre para fora, fecha para dentro, barriga, cintura, topo ondulado.

| Cobertura | O que gera | Parâmetros |
|---|---|---|
| **l** laje | plano em balanço | espessura, inclinação, borda |
| **d** dobras | pregas e leques | passo, altura, sentido |
| **o** ondas | casca curva | número de ondas, altura, assimetria |
| **t** tendas | lona tensionada | picos, altura, vão entre picos |
| **c** cabos | mastros, anéis e cabos | número, altura, anel |
| **a** arcos | arcos sobre a cobertura | número, altura, direção |
| **g** malha | casca triangulada ou em colmeia | tamanho da célula, curvatura |
| **p** pétalas | peças que abrem e fecham | número, abertura |
| **b** trama | barras cruzadas com painéis translúcidos | densidade, camadas |

## Fachadas (60)

| id | Nome | Motor | Ideia | Nível | Par |
|---|---|---|---|---|---|
| f01 | Parede pintada | P | já existe | S | c01 |
| f02 | Concreto aparente | P | já existe | S | c01 |
| f03 | Painéis metálicos | P | já existe | S | c02 |
| f04 | Almofadas de membrana | P | já existe | X | c32 |
| f05 | Treliça em X | B | já existe | M | c05 |
| f06 | Pele de vidro | P | já existe | M | c07 |
| f07 | Tijolo à vista | M | tijolos em fiadas, tons próximos | S | c03 |
| f08 | Tijolo rendilhado | R | tijolos vazados em xadrez | M | c03 |
| f09 | Ripas de madeira | B | ripas verticais com espaço irregular | M | c12 |
| f10 | Brise vertical | B | lâminas verticais na mesma direção | S | c06 |
| f11 | Brise torcido | B | lâminas que giram da base ao topo | X | c16 |
| f12 | Venezianas | L | lâminas horizontais inclinadas | S | c06 |
| f13 | Escamas metálicas | P | placas curvas sobrepostas | M | c40 |
| f14 | Losangos inflados | P | almofadas em losango, cada uma com a sua cor | X | c23 |
| f15 | Colmeia | P | hexágonos em relevo | M | c32 |
| f16 | Triângulos facetados | P | triângulos com inclinações diferentes | X | c31 |
| f17 | Pirâmides | P | pontas quadradas em relevo | M | c10 |
| f18 | Pixels | M | quadrados nas cores do clube, do denso ao ralo | M | c01 |
| f19 | Degradê de placas | M | placas do escuro embaixo ao claro em cima | M | c02 |
| f20 | Camuflagem | M | manchas grandes de três tons | M | c02 |
| f21 | Mosaico de barro | M | tons de terra com janelas irregulares acesas | X | c35 |
| f22 | Azulejo geométrico | M | azulejos de figuras repetidas | M | c03 |
| f23 | Vitral | M | vidros coloridos com moldura escura | X | c33 |
| f24 | Ninho de vigas | B | vigas cruzadas em várias direções | X | c26 |
| f25 | Losangos de aço | B | malha de losangos em dois sentidos | M | c32 |
| f26 | Trama de cesto | B | fitas largas por cima e por baixo | M | c42 |
| f27 | Cordas tensas | B | cabos finos da base ao topo, cruzados | M | c19 |
| f28 | Galhos | B | pilares que se abrem em galhos | X | c44 |
| f29 | Teia | B | fios radiais com anéis | M | c20 |
| f30 | Bolhas vazadas | R | furos ovais de tamanhos variados | X | c14 |
| f31 | Células | R | recortes de células irregulares | X | c34 |
| f32 | Chapa perfurada | R | furos redondos pequenos em degradê | M | c06 |
| f33 | Folhagem recortada | R | recortes de folhas | M | c12 |
| f34 | Renda | R | flores e arcos repetidos | X | c17 |
| f35 | Constelação | R | pontos de luz espalhados, acesos à noite | X | c04 |
| f36 | Chuva | R | riscos verticais de comprimentos diferentes | M | c14 |
| f37 | Código de barras | R | fendas verticais de larguras variadas | M | c01 |
| f38 | Pregas de lona | D | tecido plissado em zigue-zague | X | c22 |
| f39 | Cristal | D | facetas grandes e afiadas, translúcidas | X | c10 |
| f40 | Ondas do mar | D | ondas horizontais em relevo | M | c13 |
| f41 | Cortina | D | ondas verticais suaves | M | c14 |
| f42 | Bandeira ao vento | D | faixas de duas cores onduladas | M | c24 |
| f43 | Sanfona | D | pregas retas e regulares | S | c09 |
| f44 | Dunas | D | camadas de areia com curvas | M | c13 |
| f45 | Lâmina negra | L | pele escura lisa com fitas de luz | X | c04 |
| f46 | Anéis empilhados | L | faixas horizontais recuadas | M | c05 |
| f47 | Fitas onduladas | L | faixas que sobem e descem em volta | X | c13 |
| f48 | Espiral | L | uma fita contínua que sobe girando | X | c18 |
| f49 | Terraços verdes | L | varandas com plantas | M | c12 |
| f50 | Arcada clássica | A | arcos redondos em dois andares | S | c03 |
| f51 | Arcada ogival | A | arcos em ponta | M | c17 |
| f52 | Colunata colada | A | colunas altas sobre a parede | S | c01 |
| f53 | Contrafortes | A | costelas de concreto inclinadas | S | c01 |
| f54 | Pilares em V | A | pilares em V com vidro atrás | M | c05 |
| f55 | Pórticos de aço | A | quadros de aço aparentes | S | c05 |
| f56 | Jardim vertical | P | placas de plantas em vários verdes | M | c12 |
| f57 | Painéis solares | P | placas escuras inclinadas para o sol | X | c08 |
| f58 | Pedra bruta | M | blocos de pedra de tamanhos diferentes | S | c03 |
| f59 | Contêineres | P | caixas coloridas empilhadas | M | c05 |
| f60 | Casca de navio | D | chapas curvas sobrepostas, como um casco | X | c11 |

## Coberturas (44)

| id | Nome | Motor | Ideia | Nível | Par |
|---|---|---|---|---|---|
| c01 | Laje plana | l | já existe | S | f02 |
| c02 | Metálica | l | já existe | S | f03 |
| c03 | Telhado de telhas | l | água inclinada com telhas | S | f07 |
| c04 | Lâmina fina | l | borda muito fina com fita de luz | X | f45 |
| c05 | Treliça aparente | l | já existe como estrutura; vira opção pronta | S | f55 |
| c06 | Persianas | l | lâminas com frestas de luz | M | f12 |
| c07 | Vidro com caixilhos | l | quadros de vidro | M | f06 |
| c08 | Telhado solar | l | placas solares em fileiras | X | f57 |
| c09 | Leque plissado | d | pregas que se abrem a partir do campo | X | f41 |
| c10 | Origami | d | dobras em triângulos | X | f39 |
| c11 | Cascos virados | d | quilhas lado a lado | X | f60 |
| c12 | Cobertura verde | l | grama e arbustos no topo | M | f56 |
| c13 | Onda contínua | o | borda que sobe e desce em volta | M | f47 |
| c14 | Nuvem | o | gomos baixos e arredondados | M | f41 |
| c15 | Casca orgânica | o | casca única que desce até a fachada | X | f40 |
| c16 | Asa | o | duas laterais altas, fundos baixos | M | f11 |
| c17 | Borda de caldeirão | o | borda curva voltada para fora | M | f44 |
| c18 | Espiral aberta | o | começa baixa e termina alta | X | f48 |
| c19 | Membrana tensionada | t | já existe | M | f27 |
| c20 | Picos de tenda | t | cones de lona em volta | M | f29 |
| c21 | Almofadas translúcidas | t | almofadas infladas entre vigas | X | f06 |
| c22 | Velas | t | triângulos de lona, um por setor | M | f42 |
| c23 | Guarda-sóis | t | módulos quadrados com um mastro cada | M | f09 |
| c24 | Circo | t | picos altos em duas cores | M | f42 |
| c25 | Mastros e cabos | c | já existe como estrutura; vira opção pronta | M | f54 |
| c26 | Roda de cabos | c | anel externo e interno com raios | X | f25 |
| c27 | Agulha central | c | roda de cabos com agulha no meio | X | f37 |
| c28 | Estaiada | c | mastros inclinados nos quatro cantos | M | f10 |
| c29 | Arco único | a | um arco alto de ponta a ponta | M | f25 |
| c30 | Arcos gêmeos | a | dois arcos sobre as laterais | M | f50 |
| c31 | Cúpula triangulada | g | triângulos de aço e vidro | X | f16 |
| c32 | Colmeia translúcida | g | hexágonos curvos | X | f15 |
| c33 | Claraboia em vitral | g | malha com painéis coloridos | X | f23 |
| c34 | Bolhas unidas | g | várias cúpulas pequenas coladas | X | f31 |
| c35 | Abóbada | g | já existe (em arco), com variações | M | f50 |
| c36 | Íris | p | pétalas que giram ao abrir | X | f16 |
| c37 | Pétalas de flor | p | pétalas fixas voltadas para fora | X | f34 |
| c38 | Teto retrátil em painéis | p | já existe | M | f03 |
| c39 | Persiana retrátil | p | lona que recolhe em pregas | X | f38 |
| c40 | Escamas | b | placas sobrepostas em volta | X | f13 |
| c41 | Ninho fechado | b | vigas cruzadas com membrana entre elas | X | f25 |
| c42 | Trama de cesto | b | fitas largas cruzadas | M | f26 |
| c43 | Estrela | b | vigas que formam uma estrela vista de cima | M | f22 |
| c44 | Copa de árvore | b | galhos com folhas translúcidas | X | f28 |

## Animais (cancelados)

Cancelada em 2026-12-13 (decisão do dono): no teste no navegador, as peças estilizadas ficaram longe da qualidade realista que o projeto pede. Nada dela entrou no código.

## De onde vieram as ideias

Cinco descrições do dono e os 14 casos do artigo da revista Casa e Jardim ("14 estádios com arquitetura única ao redor do mundo", 19/06/2026). O que aproveitamos é a ideia geral: emaranhado de vigas; lona plissada; casca com bolhas; almofadas que mudam de cor; mosaico de barro aceso à noite; fachada preta com cabos em treliça; cristal dobrado com LED; escamas perfuradas; cúpulas unidas; animal com a cabeça mais alta que o resto; espiral com placas solares; contorno ondulado para deixar luz aos vizinhos; cúpula que serve de tela; tela metálica como bandeira e agulha central.
