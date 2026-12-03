# Banco e regras de negócio

Tabelas V4 separam os grupos declarados, os vínculos e os resultados. Dados anteriores são representados na leitura como um grupo social. IDs, protocolos, datas, pontuação e saldo são preservados. Consulte [migração](DATABASE-MIGRATION.md).

## Modelo

- **profiles** associa o perfil ao Supabase Auth e guarda o saldo atual.
- **categories**, **collection_points**, **campaigns**, **partners** e **rewards** são os catálogos administrativos.
- **donations** registra categoria, conservação e quantidade. **donation_history** registra transições.
- **points_ledger** registra cada crédito e débito. **reward_redemptions** registra solicitações, protocolos e vouchers.
- **notifications** e **audit_log** guardam eventos de conta e atos da equipe.
- **moda-private** guarda imagens opcionais por conta.

| Perfil | Permissões |
| --- | --- |
| Doador | Conta, doações próprias, extrato, notificações e resgates |
| Operador | Recebimento, análise e acompanhamento operacional |
| Administrador | Operações da equipe, catálogos, vouchers e auditoria |
| Superadministrador | Operações da equipe, catálogos e alteração de papéis |

O total estimado usa a regra vigente no registro. Na aprovação, uma correção de categoria, conservação ou quantidade recalcula o crédito. A transação gerencia saldo e extrato na mesma operação. O resgate bloqueia a linha de saldo e a de estoque, verifica disponibilidade, cria o protocolo e registra o débito. A chave de idempotência permite repetir uma requisição de resgate com segurança.

## Migração da V2

O ZIP de referência contém o esquema SQLite, sem dados populados. Para uma futura base existente, execute primeiro **node scripts/legacy-report.mjs caminho/do/banco.sqlite** com o aplicativo V2 parado ou sobre um backup SQLite consistente. O script confere a estrutura, os totais e os desvios de saldo sem listar nomes, e-mails, CPF ou códigos.

1. Preserve o banco legado e faça um ensaio em um projeto Supabase isolado, com dados fictícios.
2. Crie uma tabela de equivalência entre os IDs legados e os UUIDs de destino. Mapeie usuários para contas Supabase Auth. Como os hashes scrypt da V2 são específicos do app, use o fluxo de redefinição de senha para migrar o acesso.
3. Mapeie pending para aguardando entrega, approved para aprovada e rejected para recusada. Preserve datas, categoria, conservação, quantidades, pontos e identificadores de protocolo. Relacione entregas históricas à Etec Antônio Furlan, preservando o status de disponibilidade.
4. Migre créditos e débitos para o extrato e reconcilie com o saldo original. Registre qualquer diferença de forma auditável. Importe vouchers e fotos por operação privada, com registro de proveniência.
5. Compare totais, saldos por conta, estados e vouchers. Planeje o corte em janela de manutenção e conserve o backup original.

O script é um diagnóstico de migração. O carregamento de contas e registros precisa ser preparado sobre uma base autorizada.


## Mudanças da V3.1

As duas novas migrations acrescentam a checagem de e-mail confirmado às operações protegidas, o registro de conclusão do onboarding e uma leitura isolada dos eventos de conquistas. A data das conquistas deriva das doações e resgates persistidos. Valide em banco isolado e aplique em ordem. Ative MB_FEATURE_V31_DB apenas após aplicar as duas migrations.


A migration V4.1 introduz o tipo voucher_refund para novos lançamentos PostgreSQL. A operação de expiração processa lotes de até 500 vouchers.
