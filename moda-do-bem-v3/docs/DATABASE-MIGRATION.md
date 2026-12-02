# Migração e reconciliação V4

A linha de base é a branch `feature/moda-do-bem-v3.1`, commit `d149f3ff76cd123b7dfc10b04090e821949ea2ba`. A V3.1 remota estava com duas migrations registradas, core e operations. Os carimbos remotos são diferentes dos arquivos equivalentes do ZIP. Compare conteúdo e histórico antes de usar comandos de sincronização.

1. Em um ambiente isolado, confirme uma cópia consistente do schema, contagem de doações, soma de pontos por conta, saldo de estoque e vouchers por estado. Registre apenas totais.
2. Aplique a migration de operações V4, a correção aditiva da função legada e a migration de logística. As migrations de e-mail e conquistas da V3.1 são independentes e precisam de validação própria.
3. Rode `tests/postgres.sql`, `tests/postgres-v4.sql` e `tests/postgres-v4-logistics.sql` no banco de ensaio. Ambos revertem as amostras. Rode o teste com conexão real, permissões Auth e Storage antes de publicar.
4. Compare os saldos, créditos, quantidades e estados com o ponto de recuperação.
5. Ative a flag do núcleo no preview. Associe funcionários e configure os pontos piloto com dados fictícios.
6. Reavalie após cada fase antes de ampliar. Consulte ROLLBACK.md.

Solicitações antigas mantêm o protocolo, a linha principal, o histórico e o saldo. A V4 representa grupos antigos como um único grupo social na leitura. Essa projeção evita regravar registros antigos e impede um crédito novo para doações já encerradas. Resgates antigos permanecem no histórico V3.1 e são acessíveis pela carteira V4.
