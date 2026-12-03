# Relatório de bugs e pendências

| ID | Severidade | Reprodução e resultado anterior | Correção e situação |
|---|---|---|---|
| FAB-19 | P1 | Criar oferta na loja, aprovar e abrir /recompensas como doador. A oferta só aparecia em /beneficios, pois /recompensas consultava o catálogo legado. | Central em /recompensas, alias com parâmetros e regressão HTTP. O teste falhou na V4.0 e passou na 4.1. |
| FAB-20 | P1 | Aprovar oferta sem aceite de taxa. Catálogo e resgate divergiam. Sem regra vigente, o resgate aceitava taxa ausente. | Migração incremental e regra local exigem taxa vigente aceita, inclusive para isenção explícita. |
| MDB-41-03 | P1 | Voucher reembolsável expirava sem devolução até abrir a carteira. | Rotina global PostgreSQL e agendamento separado para implantação autorizada. |
| MDB-41-04 | P1 | RPC comercial consultava o perfil diretamente, sem aplicar a verificação de sessão usada pelo núcleo. | A nova versão usa o verificador de sessão compartilhado e revoga a execução anônima. |
| MDB-41-05 | P2 | Carteira PostgreSQL devolvia colunas internas do voucher, inclusive hash e dados comerciais. | Retorno limitado aos campos necessários. O código só sai para o titular com voucher ativo. |
| MDB-41-06 | P1 | O ponto piloto hospedado consultado tinha zero coletores sociais e zero coletores de reciclagem. | Provisionamento e teste no QA pendentes. |
| MDB-41-07 | P1 | Suspensão ou unidade inativa pode bloquear um voucher ainda válido. | Política por motivo, tratamento administrativo e notificações ainda precisam ser concluídos na versão empacotada. |
