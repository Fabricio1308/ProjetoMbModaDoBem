# Banco e regras de neg�cio

Tabelas V4 separam os grupos declarados, os v�nculos e os resultados. Dados anteriores s�o representados na leitura como um grupo social. IDs, protocolos, datas, pontua��o e saldo s�o preservados. Consulte [migra��o](DATABASE-MIGRATION.md).

## Modelo

- **profiles** associa o perfil ao Supabase Auth e guarda o saldo atual.
- **categories**, **collection_points**, **campaigns**, **partners** e **rewards** s�o os cat�logos administrativos.
- **donations** registra categoria, conserva��o e quantidade. **donation_history** registra transi��es.
- **points_ledger** registra cada cr�dito e d�bito. **reward_redemptions** registra solicita��es, protocolos e vouchers.
- **notifications** e **audit_log** guardam eventos de conta e atos da equipe.
- **moda-private** guarda imagens opcionais por conta.

| Perfil | Permiss�es |
| --- | --- |
| Doador | Conta, doa��es pr�prias, extrato, notifica��es e resgates |
| Operador | Recebimento, an�lise e acompanhamento operacional |
| Administrador | Opera��es da equipe, cat�logos, vouchers e auditoria |
| Superadministrador | Opera��es da equipe, cat�logos e altera��o de pap�is |

O total estimado usa a regra vigente no registro. Na aprova��o, uma corre��o de categoria, conserva��o ou quantidade recalcula o cr�dito. A transa��o gerencia saldo e extrato na mesma opera��o. O resgate bloqueia a linha de saldo e a de estoque, verifica disponibilidade, cria o protocolo e registra o d�bito. A chave de idempot�ncia permite repetir uma requisi��o de resgate com seguran�a.

## Migra��o da V2

O ZIP de refer�ncia cont�m o esquema SQLite, sem dados populados. Para uma futura base existente, execute primeiro **node scripts/legacy-report.mjs caminho/do/banco.sqlite** com o aplicativo V2 parado ou sobre um backup SQLite consistente. O script confere a estrutura, os totais e os desvios de saldo sem listar nomes, e-mails, CPF ou c�digos.

1. Preserve o banco legado e fa�a um ensaio em um projeto Supabase isolado, com dados fict�cios.
2. Crie uma tabela de equival�ncia entre os IDs legados e os UUIDs de destino. Mapeie usu�rios para contas Supabase Auth. Como os hashes scrypt da V2 s�o espec�ficos do app, use o fluxo de redefini��o de senha para migrar o acesso.
3. Mapeie pending para aguardando entrega, approved para aprovada e rejected para recusada. Preserve datas, categoria, conserva��o, quantidades, pontos e identificadores de protocolo. Relacione entregas hist�ricas � Etec Ant�nio Furlan, preservando o status de disponibilidade.
4. Migre cr�ditos e d�bitos para o extrato e reconcilie com o saldo original. Registre qualquer diferen�a de forma audit�vel. Importe vouchers e fotos por opera��o privada, com registro de proveni�ncia.
5. Compare totais, saldos por conta, estados e vouchers. Planeje o corte em janela de manuten��o e conserve o backup original.

O script � um diagn�stico de migra��o. O carregamento de contas e registros precisa ser preparado sobre uma base autorizada.


## Mudan�as da V3.1

As duas novas migrations acrescentam a checagem de e-mail confirmado �s opera��es protegidas, o registro de conclus�o do onboarding e uma leitura isolada dos eventos de conquistas. A data das conquistas deriva das doa��es e resgates persistidos. Valide em banco isolado e aplique em ordem. Ative MB_FEATURE_V31_DB apenas ap�s aplicar as duas migrations.


A migration V4.1 introduz o tipo voucher_refund para novos lan�amentos PostgreSQL. A opera��o de expira��o processa lotes de at� 500 vouchers.
