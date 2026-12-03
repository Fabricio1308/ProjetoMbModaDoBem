# Permissões

| Papel | Escopo | Operações |
| --- | --- | --- |
| Doador | Própria conta | Cadastro, doação, contestação, saldo, carteira e resgate |
| Fiscalizador | Ponto com vínculo ativo | Fila, conferência, decisão, estimativa de ocupação e solicitação de retirada |
| Gestor escolar | Pontos atribuídos | Consulta à fila e histórico operacional limitado |
| Operador logístico | Retirada designada em ponto autorizado | Registrar retirada, transportar, criar lotes e confirmar entrega |
| Proprietário de loja | Própria organização e unidades | Ofertas, funcionários, validação, condições e financeiro da própria organização |
| Funcionário comercial | Unidade com vínculo ativo | Consultar situação e confirmar uso de voucher da unidade |
| Financeiro | Vínculo ativo | Taxas, fechamento, estorno e conciliação |
| Administrador | Operação global existente | Catálogos, políticas de pontos, logística, decisões de disputa e moderação |
| Superadministrador | Acesso global autorizado | Conceder e revogar vínculos de ponto e financeiro, ativar regras de reciclagem |

Os vínculos são consultados no servidor. PostgreSQL aplica o acesso por conta, papel e ponto dentro de uma RPC, com tabelas do núcleo em schema privado e privilégios diretos revogados. O SQLite piloto executa validações antes da operação e usa transações para as escritas críticas. O mesmo usuário pode ter vários vínculos. Aprovação própria, elevação da própria permissão ou consumo de voucher próprio são recusados.


A RPC comercial da 4.1 exige sessão autenticada válida. O painel do lojista continua limitado às unidades vinculadas.
