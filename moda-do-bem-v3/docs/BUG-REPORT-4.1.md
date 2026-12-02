# Relat�rio de bugs e pend�ncias

| ID | Severidade | Reprodu��o e resultado anterior | Corre��o e situa��o |
|---|---|---|---|
| FAB-19 | P1 | Criar oferta na loja, aprovar e abrir /recompensas como doador. A oferta s� aparecia em /beneficios, pois /recompensas consultava o cat�logo legado. | Central em /recompensas, alias com par�metros e regress�o HTTP. O teste falhou na V4.0 e passou na 4.1. |
| FAB-20 | P1 | Aprovar oferta sem aceite de taxa. Cat�logo e resgate divergiam. Sem regra vigente, o resgate aceitava taxa ausente. | Migra��o incremental e regra local exigem taxa vigente aceita, inclusive para isen��o expl�cita. |
| MDB-41-03 | P1 | Voucher reembols�vel expirava sem devolu��o at� abrir a carteira. | Rotina global PostgreSQL e agendamento separado para implanta��o autorizada. |
| MDB-41-04 | P1 | RPC comercial consultava o perfil diretamente, sem aplicar a verifica��o de sess�o usada pelo n�cleo. | A nova vers�o usa o verificador de sess�o compartilhado e revoga a execu��o an�nima. |
| MDB-41-05 | P2 | Carteira PostgreSQL devolvia colunas internas do voucher, inclusive hash e dados comerciais. | Retorno limitado aos campos necess�rios. O c�digo s� sai para o titular com voucher ativo. |
| MDB-41-06 | P1 | O ponto piloto hospedado consultado tinha zero coletores sociais e zero coletores de reciclagem. | Provisionamento e teste no QA pendentes. |
| MDB-41-07 | P1 | Suspens�o ou unidade inativa pode bloquear um voucher ainda v�lido. | Pol�tica por motivo, tratamento administrativo e notifica��es ainda precisam ser conclu�dos na vers�o empacotada. |
