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
- Câmera "sentado na arquibancada", para admirar o estádio de dentro
- Galeria pública de estádios (aí sim exige servidor e banco de dados)
- Desafios opcionais (ex.: "30 mil lugares só com anel inferior")
- Fachada personalizável, telão, placar, camarotes detalhados

## Fora do projeto (decisão tomada)

- **Recriar estádios reais ou usar escudos e nomes de clubes reais**, por envolver marcas registradas
- Economia, orçamento, administração do clube
- Visão do assento para comprar ingresso (não faz sentido com estádios fictícios)

## Critério de sucesso do MVP

- Uma pessoa que nunca viu o projeto consegue montar um estádio completo em **menos de 10 minutos**, sem tutorial.
- Roda a **60 fps** no notebook de desenvolvimento (GPU integrada, 8 GB de RAM) com um estádio de 60 mil lugares.
- O link compartilhado abre o mesmo estádio em outro computador.
