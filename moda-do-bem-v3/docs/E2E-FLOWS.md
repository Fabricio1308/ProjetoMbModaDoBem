# Jornadas de teste

Execute `npm ci`, `npm test` e `npm run demo:v4` a partir da raiz do projeto. Os testes de navegador usam Playwright e dados fictícios. Abra a demonstração em http://127.0.0.1:3000.

1. Registre uma doação social e outra destinada à reciclagem. Acompanhe o QR e o extrato do doador.
2. Consulte o QR com o fiscal do ponto e conclua parcialmente. Confira pontuação e histórico.
3. Atualize a ocupação, solicite retirada, agende com a equipe, opere a retirada e confira o lote.
4. Envie a oferta pelo portal, aprove com a equipe, configure a taxa e aceite pelo lojista. Abra /recompensas com o doador.
5. Resgate, abra a carteira, confira o QR no balcão e confirme a utilização.
6. Consulte o lançamento no financeiro. Fechamento e conciliação usam uma competência encerrada.

No QA hospedado, execute os mesmos passos com contas separadas e confira os dados PostgreSQL e as respostas HTTP após cada etapa.
