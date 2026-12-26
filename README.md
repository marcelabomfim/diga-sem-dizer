# Diga Sem Dizer!

Jogo de palavras proibidas em português. O modo clássico foi preservado em `/classic.html` com as 152 cartas originais, equipes, cronômetro e pontuação.

## Modo Grupo

- Sala de convite por código e link WhatsApp; visitantes entram com um nome.
- Somente o capitão controla as rodadas, configurações e fila. Jogadores sem celular podem ser adicionados manualmente, e quem conectar depois pode solicitar vínculo ao nome, com aprovação.
- Cartas são escolhidas no servidor e só são enviadas ao dispositivo autorizado. No espelhamento, o capitão deliberadamente mantém a carta visível na tela física compartilhada, inclusive quando adivinha.
- Modos de exibição: celulares individuais, celular do capitão espelhado e TV/notebook independente com código de exibição separado. Nos dois modos de TV, uma nova rodada fica oculta até o capitão revelar.
- Cronômetro, placar e limite de rodadas opcionais, desativados por padrão; níveis fácil, médio (padrão), difícil e misto. O nível difícil adiciona cartas ao modo grupo sem alterar o baralho clássico.
- Salas têm número de revisão para impedir acertos duplicados e concorrência de alterações. O tempo é controlado pelo servidor. Dispositivos sincronizam via polling automático (cerca de 1,8 s durante a partida, 3 s na espera); reabertura no mesmo navegador recupera o token local.
- As salas expiram 12 horas após a última alteração. Os nomes, placar e estado do jogo são mantidos temporariamente no banco, sem cadastro. A palavra atual não fica em localStorage e respostas da API não são armazenadas em cache.

## Configurar e publicar na Vercel

A API em `/api/room.js` é uma função Node da Vercel e utiliza um banco Redis por API REST. **Não publique a atualização na branch principal sem configurar o banco e testar o preview.**

1. Crie ou vincule uma base Upstash Redis com plano gratuito no projeto da Vercel (confira os limites e não ative upgrade automático).
2. Defina as variáveis **somente no servidor** para Preview e Production:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
   - Alternativamente, a integração Vercel pode definir `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
3. Implemente o preview da branch `feat/modo-grupo` e teste em dois navegadores/dispositivos distintos. Confirme que os segredos nunca são enviados ao participante da vez e que ações sem permissão recebem HTTP 403.
4. Teste a TV e o espelhamento físico em uma partida, depois faça merge e confirme o deploy de produção.

Nenhum segredo deve ser colocado no código, localStorage de administrador, commits ou variáveis públicas. O token de sessão é aleatório, próprio de cada dispositivo; o código da TV é distinto do convite.
Se o banco não estiver configurado, a API retorna erro explícito e o modo clássico permanece disponível.

## Testes locais

```sh
npm test
npm run dev
```

Acesse http://localhost:3000. O servidor de desenvolvimento usa memória volátil apenas para testes locais; não é uma configuração de produção. Use navegadores ou perfis separados para simular vários jogadores e uma TV.
