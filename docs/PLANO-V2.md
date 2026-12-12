# Plano da versão 2: realismo e liberdade total

## Revisão de 2026-12-12: arquitetura livre (proposta, esperando aprovação)

Novas diretrizes do dono do projeto. Esta seção vale sobre a proposta original abaixo.

### O que mudou
1. **Saíram de vez** as escadas externas (Fase 14) e a envoltória separada (Fase 29 antiga, com colunata, vaso e pódio), por serem incomuns no futebol mundial. Já retiradas do código; estádios e links antigos abrem sem elas. As rampas em espiral ficaram.
2. **Pontos arrastáveis também na cobertura**, com trava no que seria absurdo.
3. **Mais de 100 opções** de fachada e cobertura, das simples às tecnológicas, que combinam ou contrastam, e **muitos animais**. A lista completa, com 140 opções, está em `docs/CATALOGO.md`.
4. Inspiração em estádios reais, **sem cópia** (continua valendo o "Fora do projeto" do `VISAO.md`).

### A ideia central: poucos motores, muitas linhas de dados
Programar 140 desenhos um a um seria caro e impossível de manter. Em vez disso:
- **7 motores de fachada, 9 de cobertura e 1 de peças de animais** são código, com testes.
- Cada opção do catálogo é **uma linha de dados** com os parâmetros do motor.
- O `StadiumSpec` guarda só o `id` da opção e o que o usuário mudou (cor, intensidade, tamanho). O link continua curto.
- Desenhos finos (furos, renda, rosetas, listras) são **texturas geradas por código**, não geometria. É o que permite rodar na GPU integrada.

### Cobertura com pontos arrastáveis
- **12 pontos na borda de dentro** (quanto a cobertura avança sobre o campo), **12 na borda de fora** (o beiral) e **12 de altura** (onde ela sobe e desce).
- Cada ponto anda só na sua direção: para dentro e para fora, ou para cima e para baixo. Assim a borda nunca se cruza, qualquer que seja o arrasto.
- Mesma simetria da planta livre: nos dois, laterais, fundos ou livre.
- **O ponto trava e diz o motivo** quando:
  - a cobertura encostaria nas cadeiras (a folga livre já usada hoje, 3,5 m);
  - o vão passaria do que o sistema aguenta. Recordes em `REFERENCIAS.md` §5: 73 m em balanço, 58 m com mastros, 307 m com roda de cabos, 315 m com arco. Acima do recorde, aviso de "nunca construído"; a folga até o bloqueio se decide na etapa;
  - a inclinação ficaria absurda entre dois pontos vizinhos.

### Animais
Pele na fachada + cobertura + peças esculpidas por fora (cabeça, orelhas, juba, cauda, asas, chifres). As peças nunca tapam a visão do campo, e a pele pode ser usada sozinha. O estilo é estilizado, em formas simples, e não realista: cabe melhor no navegador e fica com cara de arquitetura.

### Fases (detalhe no `ROADMAP.md`)
| Fase | Conteúdo |
|---|---|
| **29** | Fachadas: motores, galeria e 60 opções |
| **30** | Coberturas: pontos arrastáveis, vão máximo por sistema, motores e 44 opções |
| **31** | Animais: motor de peças e 36 conjuntos |
| 32 a 36 | Terreno, entorno, cidade, materiais e foto realista (eram 31 a 35) |

A antiga Fase 30 (sistemas estruturais de cobertura) entrou na nova Fase 30: roda de cabos, arco e íris viraram opções do catálogo. A cobertura independente, apoiada em poucos pontos, volta para "Outras ideias".

### Economia de tokens
1. **Dividir por dificuldade.** A conversa principal faz os motores, a interface e as decisões. O agente `catalogo-arquitetura` (`.claude/agents/`, modelo Sonnet, mais barato) só preenche linhas de dados, em lotes de até 15.
2. **Contexto pequeno.** O agente lê as linhas do lote, os tipos e um exemplo. Não lê a arquitetura nem o roadmap, e responde em até 15 linhas.
3. **Teste no lugar de inspeção.** Um teste só percorre o catálogo inteiro: peças dentro da área permitida, frente das peças visível, limite de peças e triângulos, ids únicos, textos preenchidos e link de ida e volta. Uma linha nova já nasce testada.
4. **Folha de contato.** A conferência visual é uma imagem com 12 opções juntas, e não uma imagem por opção.
5. **Uma conversa nova por etapa.** Cada etapa termina com commit e ROADMAP em dia, então dá para usar `/clear` e recomeçar sem arrastar o histórico, que é o maior gasto de uma conversa longa.
6. **Aprovar por fase, não por lote.** Os motores continuam com plano e aprovação. Os lotes de dados seguem o `CATALOGO.md` já aprovado, sem um plano novo para cada um.

### Desempenho
- Só uma fachada e uma cobertura ficam montadas na cena. As miniaturas da galeria são desenhos 2D, sem 3D.
- Limite de peças e triângulos por opção: definido no primeiro motor, medindo contra as almofadas, que são a fachada mais pesada de hoje (77 fps no estádio grande, em 2026-12-12).
- Abaixo de 30 fps, a etapa para e o dono é avisado.

### Riscos
- **Semelhança com estádio real:** nomes genéricos e combinações sugeridas diferentes das reais.
- **Opções parecidas demais:** a folha de contato existe para pegar isso; o que não se distinguir sai ou muda.
- **Painel confuso:** a galeria terá filtros por nível (simples, médio, sofisticado) e por tema, e mostrará primeiro as simples.

---

# Proposta original (2026-12-08)

Proposta escrita em 2026-12-08, a partir do pedido do dono do projeto e da pesquisa em `docs/REFERENCIAS.md`.
**Aprovada em 2026-12-08, com ajustes.** O plano final está no `ROADMAP.md` (Fases 23 a 34): câmera sentada na Fase 24, superelipse (25) antes da assimetria (26), pausa para teste com pessoas reais depois da 26, planta livre na 27, imagem por IA fora das fases ("Outras ideias"). Este arquivo fica como registro da proposta original.

## O pedido, nas palavras do dono

Mais detalhes e opções para estádios super realistas e com medidas reais, e poder de criação ultra detalhado. Exemplos: um lado diferente dos outros (como os camarotes da Bombonera), cobertura com formato diferente da arquitetura (como no Mané Garrincha) e arquiteturas futuristas (como Mercedes-Benz e SoFi). Uma ferramenta para editar cada setor, por arrasto (como o "Liquify" do Photoshop) ou por barras, com o sistema **bloqueando o que seria impossível construir**. Mais realismo no entorno: entradas de torcedores, entrada dos ônibus dos times, estacionamento, ruas, urbanismo e prédios. Foto final o mais realista possível.

## Três decisões de base (propostas)

### 1. Arrastar pontos de controle, não deformar a malha livremente
Um "Liquify" de verdade deformaria a malha 3D à mão. Isso quebra o princípio **dados primeiro** (o `StadiumSpec` deixaria de descrever o estádio), não tem como ser validado (não dá para saber se uma malha amassada é construível) e não cabe num link compartilhável.

**Proposta:** a mesma sensação de arrastar, mas sobre **pontos de controle** que são dados do spec:
- **Vista de cima (planta):** contorno da arquibancada e da envoltória definidos por uma **superelipse** (um único slider "do oval ao retângulo") e, no modo avançado, por **pontos de controle arrastáveis** de uma curva (spline).
- **Vista de lado (corte):** alças para fileiras, altura e inclinação de cada lado.
- Cada arrasto passa pelo **motor de viabilidade** antes de ser aceito: o ponto "trava" no limite e mostra o motivo.

A superelipse é `|x/a|^n + |y/b|^n = 1`: com n = 2 é uma elipse; quanto maior o n, mais perto de um retângulo de cantos arredondados. Ela cobre os formatos atuais (oval, arredondado, quase quadrado) com um parâmetro contínuo.

### 2. Bloquear só o impossível; normas viram avisos
Se tudo o que foge da norma for bloqueado, a liberdade criativa morre e o projeto vira um formulário da FIFA. Proposta de três níveis:
- **Bloqueio**: geometria incoerente ou fisicamente absurda. Exemplos: arquibancada atravessando o campo, anel superior sem apoio, cobertura com vão acima de qualquer sistema estrutural real com folga grande.
- **Aviso**: fora das normas ou acima de recordes reais. Exemplos: inclinação acima de 34°, valor C abaixo de 60 mm, assento a mais de 190 m do canto oposto, mais de 28 cadeiras entre corredores, vão maior que o maior já construído.
- **Informação**: dados úteis, como "tempo estimado de saída: 7 min", "catracas necessárias: 96" ou "categoria UEFA estimada: 4".

Uma chave **"Seguir normas FIFA/UEFA"** transforma os avisos em bloqueios para quem quiser realismo estrito.

### 3. "Viável" quer dizer "plausível", não "aprovado por engenheiro"
O projeto não faz cálculo estrutural de verdade, e não deve prometer isso. Os limites vêm de **normas e de recordes reais** (ver `REFERENCIAS.md`), e o texto da interface deve dizer "plausível" ou "fora do que já foi construído", nunca "seguro".

---

## Fases propostas (numeração a confirmar)

Cada fase segue as regras do `CLAUDE.md`: plano antes de codar, etapas pequenas, testes nas funções de `core/`, medição de fps no fechamento e migração do spec sem quebrar links antigos.

### Fase 23: Motor de viabilidade
- `core/feasibility.ts`: lista de regras puras. Cada regra devolve `{ id, nível: 'bloqueio' | 'aviso' | 'info', mensagem, fonte }`, e `fonte` aponta para a linha de `REFERENCIAS.md`
- Painel "Viabilidade" com semáforo (verde, amarelo, vermelho) e a lista de mensagens; clicar numa mensagem destaca o setor na cena
- Chave "Seguir normas FIFA/UEFA"
- Primeiras regras: inclinação, valor C, profundidade do degrau, cadeiras entre corredores, distância de visão de 190 m, faixa ao redor do campo, tempo de saída, vão da cobertura por sistema
- Calculadoras "info": tempo de saída, catracas necessárias, categoria UEFA estimada, "quem se molha" pela regra dos 15°/30°
- **Pronto quando:** todos os modelos prontos passam sem bloqueio, cada regra tem teste e o painel atualiza sem cair de fps

### Fase 24: Corte por valor C
- Novo modo de inclinação "por visibilidade": o usuário escolhe o valor C (60, 90 ou 120 mm) e o código calcula a altura de cada degrau, gerando a curva parabólica real
- Mapa de calor na cena: qualidade de visão por cadeira (valor C e distância)
- **Pronto quando:** o corte gerado bate com a fórmula em testes e o mapa de calor roda no estádio grande

### Fase 25: Lados independentes e assimetria (caso Bombonera)
- Cada lado e cada canto pode **sobrescrever** os parâmetros do anel: fileiras, inclinação, altura, recuo e número de anéis
- Novo tipo de lado **"paredão de camarotes"**: parede reta e alta de camarotes empilhados, com pouca ou nenhuma arquibancada
- As junções entre lados diferentes precisam fechar sem buracos (degraus de transição nos cantos)
- **Pronto quando:** dá para montar um estádio em "D" e as junções não têm frestas em nenhum ângulo de câmera

### Fase 26: Planta livre (o "Liquify")
- Slider de superelipse para o contorno da arquibancada
- Modo avançado: pontos de controle arrastáveis na vista de cima (spline fechada), com simetria opcional (espelhar em X, em Y, nos dois ou livre)
- Arrasto validado pelo motor de viabilidade: o ponto trava no limite e mostra o motivo
- **Pronto quando:** dá para chegar a um oval, a um quase retângulo e a uma forma livre sem bloqueios falsos, e a capacidade bate com as cadeiras desenhadas

### Fase 27: Envoltória separada (caso Mané Garrincha e Lusail)
- O formato da **fachada e da cobertura** fica separado do formato da arquibancada: círculo, oval, superelipse ou livre
- Regra: a envoltória contém a arquibancada, com uma largura mínima de circulação entre as duas
- Estilos de envoltória: **colunata** (número, altura e diâmetro das colunas), **vaso** (fachada que acompanha o corte da arquibancada, com painéis triangulares), **pódio** (plataforma de acesso sob o estádio)
- **Pronto quando:** um campo retangular dentro de uma colunata circular funciona com cobertura e fachada coerentes

### Fase 28: Sistemas estruturais de cobertura
- A cobertura ganha um **sistema**, cada um com seu vão máximo plausível (`REFERENCIAS.md`, seção 5): treliça em balanço, mastros com cabos, roda de bicicleta (anéis de compressão e tração), arco único, cobertura independente apoiada em poucos pontos, retrátil tipo íris (pétalas)
- A estrutura aparece na cena: cabos, anéis, mastros, arco, pilares
- **Pronto quando:** cada sistema tem o seu limite testado e um modelo pronto que o usa

### Fase 29: Terreno e implantação
- **Lote** com limite desenhado ou por medidas; o estádio precisa caber, e as bandejas superiores podem avançar sobre a rua (como na Bombonera), com aviso
- **Estádio rebaixado:** o gramado pode ficar abaixo do nível da rua (até ~30 m, caso SoFi), com taludes ou muros
- **Pódio** de acesso
- **Pronto quando:** o lote bloqueia o que não cabe, e o estádio rebaixado tem entrada pelo meio da arquibancada

### Fase 30: Entorno operacional (o estádio funcionando)
- **Perímetros:** grade externa (2,5 m) e blocos de catracas, com número calculado pela capacidade e pelos 60 min de entrada
- **Portões** de torcida na fachada, setorizados; saídas separadas das catracas
- **Ônibus dos times:** via e área de embarque ligadas aos vestiários, com zona mista
- **Área de transmissão** para caminhões de TV, do tamanho da categoria UEFA escolhida
- **Estacionamentos:** público fora do perímetro; vagas VIP, imprensa e emergência dentro
- **Transporte:** ponto de ônibus e estação de metrô ou trem opcionais
- **Pronto quando:** cada elemento aparece na cena e entra no relatório de viabilidade (ex.: "faltam 12 catracas")

### Fase 31: Cidade ao redor
- Quadras geradas por código: ruas, calçadas, prédios genéricos com altura e densidade ajustáveis, praças e árvores
- Tudo com instancing e menos detalhe de longe; orçamento de fps definido antes de começar
- **Pronto quando:** cidade densa ao redor do estádio grande sem cair abaixo de 45 fps na qualidade Alta

### Fase 32: Materiais realistas
- Texturas PBR geradas por código ou leves: concreto, metal, ETFE, membrana, vidro, asfalto, grama
- Céu HDRI, oclusão de ambiente e brilho no modo foto
- **Pronto quando:** o editor continua com o fps atual e o modo foto fica visivelmente melhor

### Fase 33: Foto realista (path tracing)
- No modo foto, botão "Foto realista": renderização progressiva com `three-gpu-pathtracer`, com barra de progresso e opção de parar
- Avisar o tempo estimado na GPU do usuário
- **Pronto quando:** uma foto do estádio grande termina no notebook de desenvolvimento em tempo aceitável (meta a definir na fase)

### Fase 34 (opcional, decidir depois): Imagem artística por IA
- Exportar profundidade + contornos e enviar a uma API de geração de imagem
- **Exige backend, chave de API e custo por imagem.** A imagem inventa detalhes e não é fiel ao estádio: deve ser rotulada como interpretação artística
- Só começar se o dono aprovar o custo e o backend

---

## Riscos

- **Desempenho:** cada fase acrescenta geometria. Medir fps em toda etapa, como já é feito; cidade e path tracing são os maiores riscos
- **Spec:** as Fases 25 a 29 mudam a estrutura do `StadiumSpec` (provável versão 3). A migração precisa manter todos os links antigos abrindo
- **Complexidade para o leigo:** tudo isso vai em "mais opções". O básico continua sendo modelo pronto + poucas escolhas (regra do `VISAO.md`)
- **Escopo:** são mais 10 a 12 fases. Sugestão: depois da Fase 26, publicar e mostrar a pessoas reais antes de seguir
