# Visão do produto

## Em uma frase

Um construtor de estádios fictícios no navegador, onde qualquer pessoa monta, personaliza e compartilha o estádio dos sonhos do seu clube imaginário.

## Para quem

- Fãs de futebol e de jogos de construção (como os construtores de cidade) que gostam de desenhar estádios.
- Pessoas leigas em tecnologia: precisa funcionar sem instalar nada e sem cadastro, num computador comum.

## Tipo de experiência

**Caixa de areia criativa.** Sem dinheiro, sem metas obrigatórias, sem derrota. O que prende o usuário é o **orgulho do resultado** e a vontade de **mostrar** o estádio.

## Princípio: personalização profunda

O projeto é um **gerador de estádios**: cada detalhe do estádio deve ter **muitas opções de escolha**, das cores das cadeiras aos anéis, à cobertura e à fachada. O MVP começa com poucas opções por detalhe, e elas crescem depois, uma a uma.

Para que muitas opções não atrapalhem quem é leigo (ver critério de sucesso):

- **Modelos prontos** para começar (ex.: "estádio compacto", "arena moderna", "caldeirão").
- **Básico e avançado:** cada detalhe mostra primeiro poucas escolhas; as opções finas ficam em "mais opções".
- **Padrões bons:** ninguém é obrigado a decidir tudo.
- **Spec preparado para crescer:** cada parte nova do `StadiumSpec` já nasce com espaço para variações (ex.: um campo `style`), mesmo que no início exista só uma opção.

### O que deve ser personalizável (depois do MVP)

Registrado em 2026-12-05 (bancos de reservas acrescentados em 2026-12-06). Detalhes e ordem em `docs/ROADMAP.md` (Fases 10 a 21):

- **Formato dos anéis:** retangular, quadrado, arredondado e oval/elíptico; anel em balanço
- **Setores:** populares, VIP, tribuna de honra, camarotes; modelos e cores de cadeira por setor
- **Coberturas:** vários estilos, materiais e estruturas
- **Dentro do campo:** redes do gol (retangular, véu de noiva), túneis de vestiário, placas de publicidade, padrão do gramado
- **Circulação:** estilos de saídas de emergência e rampas (escadas externas retiradas em 2026-12-12)
- **Telões e placar**
- **Iluminação:** refletores, modo noite, LED na fachada e na cobertura
- **Fachada e estrutura externa:** estilos, colunas e torres estruturais, temas decorativos de inspiração cultural e de paisagem
- **Escudo e logos** do clube fictício, aplicados em várias partes do estádio
- **Cenário do entorno:** cidade, deserto, montanhas, litoral etc.
- **Bancos de reservas:** mandante e visitante no lado principal, em três estilos (no nível do campo com cobertura de acrílico, afundado no chão, embutido na arquibancada), com número de assentos, modelo e cor das cadeiras, distância da linha do meio e área técnica marcada no gramado (Regra 3 da IFAB)

**Estádios reais como inspiração:** o usuário citou estádios reais como referência (formatos ovais, quadrados e retangulares; fachadas de LED; colunas nos cantos; decoração de inspiração cultural). Eles orientam os **estilos genéricos** oferecidos, mas o app não traz réplicas, nomes, escudos ou marcas reais (ver "Fora do projeto").

## Escopo do MVP

1. Campo com medidas oficiais e câmera orbital (girar, aproximar, mover)
2. Arquibancadas geradas por código nos quatro lados e nos quatro cantos do campo
3. Ajuste de cada anel: fileiras, inclinação, altura de cada degrau, distância do campo
4. Até 3 anéis empilhados (inferior, intermediário, superior)
5. Cobertura simples: nenhuma, parcial ou total
6. Identidade do clube fictício: nome do clube, nome do estádio, cor primária, cor secundária e cor das cadeiras
7. Contador de capacidade ao vivo
8. Salvar no navegador e compartilhar por link (sem servidor)

## Fora do MVP (pode vir depois)

- Pintar cadeiras para formar letras e desenhos na arquibancada
- Modo foto: pôr do sol, estádio lotado, refletores acesos
- Foto realista (feita na Fase 40): o site baixa a foto do modo foto e copia um texto pronto, que descreve o estádio; o usuário gera a imagem no Gemini com a própria conta, de graça. Sem servidor nem chave de API. A imagem é uma interpretação da IA
- Câmera "sentado na arquibancada", para admirar o estádio de dentro (feita na Fase 24)
- Galeria pública de estádios (aí sim exige servidor e banco de dados)
- Desafios opcionais (ex.: "30 mil lugares só com anel inferior")
- Todas as opções da seção "O que deve ser personalizável" acima (Fases 10 a 21 do `ROADMAP.md`)

## Versão 2: realismo e liberdade (aprovada em 2026-12-08)

Pedido do dono: estádios super realistas, com medidas reais, e poder de criação ultra detalhado (um lado diferente dos outros, cobertura com formato próprio, arquiteturas futuristas, entorno funcionando, foto o mais realista possível). Fases 23 a 36 do `ROADMAP.md`; números em `docs/REFERENCIAS.md`; plano e revisão de 2026-12-12 em `docs/PLANO-V2.md`; opções de arquitetura em `docs/CATALOGO.md`.

- **Liberdade com dados:** formas livres vêm de **pontos de controle e parâmetros** do `StadiumSpec` (superelipse — feita na Fase 25 —, curva com pontos arrastáveis, lados com medidas próprias, cobertura com pontos arrastáveis), nunca de deformar a malha à mão.
- **Bloquear só o impossível:** normas e recordes viram avisos; quem quiser realismo estrito liga "Seguir normas FIFA/UEFA". (feito na Fase 23: semáforo de viabilidade, avisos com fonte e números do estádio)
- **"Plausível", não "aprovado":** o app não faz cálculo estrutural e nunca diz que um estádio é "seguro".
- **O básico continua simples:** modelo pronto + poucas escolhas; o resto em "mais opções".
- Depois da Fase 26, **pausa para testar com pessoas reais** antes de seguir.

## Página inicial (Fase 44, 2026-12-19)

Quem abre o site vê primeiro uma home: fotos dos estádios feitos no próprio construtor, um estádio 3D girando com números reais do projeto e o botão para começar (ou continuar o estádio salvo). O construtor fica em `/construtor`, e os links `#s=` antigos continuam abrindo direto o estádio compartilhado. Fontes novas e livres: Michroma e Saira.

## Fora do projeto (decisão tomada)

- **Recriar estádios reais ou usar escudos e nomes de clubes reais**, por envolver marcas registradas. Estádios reais podem inspirar estilos genéricos, mas não viram réplicas nem modelos com nomes reais.
- Economia, orçamento, administração do clube
- Visão do assento para comprar ingresso (não faz sentido com estádios fictícios)

## Critério de sucesso do MVP

- Uma pessoa que nunca viu o projeto consegue montar um estádio completo em **menos de 10 minutos**, sem tutorial.
- Roda a **60 fps** no notebook de desenvolvimento (GPU integrada, 8 GB de RAM) com um estádio de 60 mil lugares.
- O link compartilhado abre o mesmo estádio em outro computador.
