# Instruções para agentes

EL SHEREX usa Node.js, Express, Socket.IO e HTML, CSS e JavaScript sem framework. Consulte o [README](README.md) para executar o jogo e validar partidas.

## Colaboração

- `main` é a versão estável. Abra pull requests para integrar mudanças.
- Claude Code trabalha no redesign do frontend em `feat/frontend-redesign`. Consulte [a direção aprovada](docs/frontend-direction.md) antes de alterar a interface.
- Codex mantém o core, as regras, o servidor, o multiplayer e os testes. Use `feat/core-updates` quando houver trabalho nessas áreas.
- Preserve alterações e histórico existentes. Force push, sobrescrita de histórico e descarte de alterações existentes são proibidos. Justifique no pull request qualquer mudança no contrato entre cliente e servidor.

## Desenvolvimento

- Preserve a stack e prefira mudanças pequenas que reutilizem o código existente.
- Mantenha a fila real de cartuchos e a validação das ações no servidor. A visão de cada jogador só pode incluir suas próprias informações privadas.
- Rode `npm test` antes de abrir um pull request. Para mudanças na interface ou no fluxo multiplayer, use também a validação com dois contextos do Chrome descrita no README.
- Mantenha credenciais, dependências instaladas e configurações pessoais fora do Git.
