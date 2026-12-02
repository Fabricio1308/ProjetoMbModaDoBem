# Relat�rio de testes 4.1

| Cen�rio | Ambiente | Evid�ncia | Status |
|---|---|---|---|
| Oferta aprovada na central | HTTP e SQLite | Teste autenticado falhou na V4.0 e passou com o cat�logo integrado | Aprovado |
| Taxa pendente, voucher e pagamento | SQLite com dados fict�cios | tests/v4.test.mjs | Aprovado |
| N�cleo, doa��o, log�stica, com�rcio e concorr�ncia | PostgreSQL nativo descart�vel | Primeira implementa��o validada no Linux. A inst�ncia simulava somente os componentes Auth e Storage. | Aprovado na primeira implementa��o |
| Doa��o mista, aprova��o parcial, oferta, resgate e balc�o | Playwright Chromium | Primeira implementa��o com QR independente e c�mera de fiscaliza��o sint�tica | Aprovado na primeira implementa��o |
| Recompensas de 320 a 1440 px | Chromium, Firefox e WebKit | Seis larguras por navegador na primeira implementa��o | Aprovado na primeira implementa��o |
| Supabase Auth, Storage e Vercel | QA hospedado | Revis�o autom�tica rejeitou a primeira migration no novo projeto QA | Bloqueado |
| Dispositivos f�sicos e jornada hospedada integral | Saf�ri no iOS, Chrome no Android e preview | Sem execu��o f�sica ou hospedada | N�o executado |

No Windows, a su�te padr�o passou com 16 de 16 testes. As evid�ncias coletadas no Linux antecedem a reconstru��o do ambiente e n�o representam um novo teste da vers�o empacotada. A aprova��o final do piloto exige testes hospedados.
