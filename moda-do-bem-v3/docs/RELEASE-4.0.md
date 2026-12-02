# Moda do Bem 4.0

## Escopo verificado

Piloto modular com doador, fiscal, log�stica, parceiros e financeiro na mesma aplica��o Node.js. A produ��o anterior continua a usar suas configura��es existentes. O piloto local usa SQLite. A implementa��o PostgreSQL cobre doa��es, fiscaliza��o, log�stica e v�nculos por ponto. Com�rcio e financeiro ainda usam SQLite. Nenhuma taxa de produ��o ou pontua��o de reciclagem � semeada.

| M�dulo | Base V3.1 | Evolu��o e arquivos | Valida��o | Estado |
| --- | --- | --- | --- | --- |
| Cadastro e conta | E-mail, senha, c�digo opcional e recupera��o | Reutiliza Auth, sess�es e cookies V3.1 em `src/http.mjs` e `src/supabase.mjs` | Testes herdados e login fict�cio no Chrome | Preservado. A confirma��o no provedor depende da configura��o do Supabase |
| Doa��es | Uma categoria e uma quantidade | Grupos, destinos, instru��es, �ltimo ponto, favoritos, foto e QR �nico em `src/v4/local-donations.mjs` e `donation-views.mjs` | SQLite, Chromium e PostgreSQL isolado | Implementado. Ativa��o hospedada requer migrations |
| Fiscaliza��o | Fila compartilhada da equipe | V�nculo por ponto, fila, c�mera com entrada manual, corre��es, aprova��o parcial, contesta��o e cr�dito at�mico | SQLite, Chromium com c�digo manual, decodifica��o independente de QR e PostgreSQL isolado | Implementado. Ensaio com c�mera f�sica e decis�o de pol�tica de revers�o pendentes |
| Coletores e log�stica | Sem opera��o integrada | Cadastro, capacidade, ocupa��o, alertas, retirada, agenda, rota, peso, lote e recebimento em `local-logistics.mjs` | SQLite, PostgreSQL isolado e Chromium | Implementado. Ativa��o hospedada, anexos log�sticos e indicadores avan�ados pendentes |
| Partners e ofertas | Parceiro e recompensa em cat�logo administrativo | Aprova��o do lojista, unidades, v�nculos, modera��o, revis�es e condi��es comerciais em `local-commerce.mjs` | SQLite e Chromium | Dispon�vel localmente. Integra��o hospedada e busca por dist�ncia real pendentes |
| Marketplace e carteira | Resgates e vales no hist�rico | Busca por cidade, CEP, unidade e categoria, saldo, QR, regras, expira��o e cancelamento com devolu��o | SQLite e Chromium | Dispon�vel localmente. Scheduler de expira��o global pendente |
| Valida��o comercial | Uso marcado pela equipe | Consulta por c�digo ou c�mera e utiliza��o por unidade com bloqueio de repeti��o | SQLite, Chrome, QR decodificado por biblioteca independente | Dispon�vel localmente. C�mera f�sica e opera��o offline pendentes |
| Taxas, cobran�a e Pix | Sem financeiro por utiliza��o | Vers�es e aceite, taxa em centavos, fechamento mensal, estorno, cr�dito e concilia��o parcial de Pix | SQLite com fixtures fict�cias | Dispon�vel localmente. Configura��o contratual, PostgreSQL, Pix automatizado e suspens�o autom�tica pendentes |
| Administra��o | Cat�logo e painel V3.1 | Opera��o por ponto, pol�ticas, permiss�es, modera��o comercial e pain�is operacionais | SQLite, integra��o PostgreSQL de doa��es e Chromium | Pain�is por dom�nio. Painel executivo com s�ries consolidadas, RLS dos demais dom�nios e dados de um piloto real pendentes |
| Seguran�a e privacidade | CSRF, CSP, autentica��o, RLS | Valida��o por escopo, idempot�ncia, isolamento de dados, registros cr�ticos e c�mera sob a��o expl�cita | Testes automatizados locais e PostgreSQL isolado para o n�cleo | Auditoria integral, concorr�ncia multi-inst�ncia, reten��o e plano de anonimiza��o espec�ficos pendentes |

## Evid�ncias

- 12 testes da V3.1 e 4 testes adicionais da V4.
- Tr�s su�tes SQL executadas com PostgreSQL em mem�ria via PGlite e dados fict�cios. A infraestrutura de Auth e Storage foi representada por tabelas m�nimas de teste. A inst�ncia Supabase publicada n�o recebeu essas migrations.
- Chromium em 320, 390, 768, 1024 e 1440 px nas p�ginas exercitadas. Fluxo de doa��o mista, confer�ncia, carteira, leitura de QR e valida��o comercial.
- Medi��o de automa��o local de 0,557 s para registrar uma doa��o e 0,512 s para consultar e confirmar um voucher. Essas medi��es excluem a aprendizagem e o manuseio f�sico e n�o substituem teste de usabilidade com participantes.
- Verifica��o com axe em oito rotas m�veis sem viola��es autom�ticas nos crit�rios avaliados. Revis�o manual permanece necess�ria.
- C�mera da fiscaliza��o exercitada no Chromium com QR em v�deo sint�tico.
- GitHub, Supabase, Vercel e Linear foram consultados para revis�o e prepara��o da entrega. A utiliza��o de cada integra��o remota consta no resultado da entrega.

## Riscos restantes antes do piloto hospedado

Concluir opera��es PostgreSQL de com�rcio e financeiro. Testar o provisionamento de contas e v�nculos em uma inst�ncia isolada. Exercitar a c�mera em aparelhos f�sicos, acessibilidade integral, concorr�ncia real, tarefas programadas, notifica��es operacionais, procedimentos de uso e regras comerciais. Revisar o plano de reten��o de dados antes de usar dados reais.


As limita��es acima descrevem a entrega inicial. A V4 hospedada recebeu com�rcio PostgreSQL posteriormente. Consulte RELEASE-4.1.md para o estado da candidata.
