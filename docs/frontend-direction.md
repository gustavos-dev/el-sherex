# Direção do frontend

A identidade é **EL SHEREX**. Use Buckshot Roulette como referência de enquadramento e tensão, No, I`m Not a Human como referência de atmosfera e Claude Code como referência para a interface de comandos. Os assets definitivos serão fornecidos depois.

## Cena e interface

- Escritório decorado com iluminação escura e atmosfera opressiva. Personagens em ilustrações 2D estilizadas, angulares e granuladas.
- Composição híbrida de cenário, personagens e interface. Enquadre o adversário de frente, com mesa e arma em destaque.
- Placar no topo esquerdo, log minimalista no topo e Tokens de vida na lateral esquerda. Use **Token** como nome da vida e preserve a lógica atual.
- Inventários na lateral direita, com o adversário acima e o inventário próprio abaixo. Cada jogador tem oito slots e apenas as skills possuídas ocupam slots. O tooltip mostra o nome e o efeito da skill.
- Input central inferior. Clicar em uma skill própria preenche o input. Enter confirma o comando.
- Skills usam `/`, como `/el sherex`. MCPs usam `@`, como `@audio off`. Actions usam `!`, como `!shoot self` e `!shoot enemy`.
- Use textos curtos na interface e elimine rótulos redundantes.

## Carga

- Chame a bala real de **BAN** e a bala falsa de **PRINT**.
- Mostre a composição inicial por cinco segundos, agrupada por tipo e diferenciada por cores. Feche o cartucho, execute uma animação rápida de embaralhamento e só então habilite a arma.
- A composição inicial deixa de ficar consultável após a apresentação. A sequência real permanece protegida no servidor.

Preserve a stack e o core existentes. Reutilize os contratos atuais e evite dependências e abstrações desnecessárias.
