# Jornadas de teste

Execute `npm ci`, `npm test` e `npm run demo:v4` a partir da raiz do projeto. Os testes de navegador usam Playwright e dados fict�cios. Abra a demonstra��o em http://127.0.0.1:3000.

1. Registre uma doa��o social e outra destinada � reciclagem. Acompanhe o QR e o extrato do doador.
2. Consulte o QR com o fiscal do ponto e conclua parcialmente. Confira pontua��o e hist�rico.
3. Atualize a ocupa��o, solicite retirada, agende com a equipe, opere a retirada e confira o lote.
4. Envie a oferta pelo portal, aprove com a equipe, configure a taxa e aceite pelo lojista. Abra /recompensas com o doador.
5. Resgate, abra a carteira, confira o QR no balc�o e confirme a utiliza��o.
6. Consulte o lan�amento no financeiro. Fechamento e concilia��o usam uma compet�ncia encerrada.

No QA hospedado, execute os mesmos passos com contas separadas e confira os dados PostgreSQL e as respostas HTTP ap�s cada etapa.
