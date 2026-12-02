# Permiss�es

| Papel | Escopo | Opera��es |
| --- | --- | --- |
| Doador | Pr�pria conta | Cadastro, doa��o, contesta��o, saldo, carteira e resgate |
| Fiscalizador | Ponto com v�nculo ativo | Fila, confer�ncia, decis�o, estimativa de ocupa��o e solicita��o de retirada |
| Gestor escolar | Pontos atribu�dos | Consulta � fila e hist�rico operacional limitado |
| Operador log�stico | Retirada designada em ponto autorizado | Registrar retirada, transportar, criar lotes e confirmar entrega |
| Propriet�rio de loja | Pr�pria organiza��o e unidades | Ofertas, funcion�rios, valida��o, condi��es e financeiro da pr�pria organiza��o |
| Funcion�rio comercial | Unidade com v�nculo ativo | Consultar situa��o e confirmar uso de voucher da unidade |
| Financeiro | V�nculo ativo | Taxas, fechamento, estorno e concilia��o |
| Administrador | Opera��o global existente | Cat�logos, pol�ticas de pontos, log�stica, decis�es de disputa e modera��o |
| Superadministrador | Acesso global autorizado | Conceder e revogar v�nculos de ponto e financeiro, ativar regras de reciclagem |

Os v�nculos s�o consultados no servidor. PostgreSQL aplica o acesso por conta, papel e ponto dentro de uma RPC, com tabelas do n�cleo em schema privado e privil�gios diretos revogados. O SQLite piloto executa valida��es antes da opera��o e usa transa��es para as escritas cr�ticas. O mesmo usu�rio pode ter v�rios v�nculos. Aprova��o pr�pria, eleva��o da pr�pria permiss�o ou consumo de voucher pr�prio s�o recusados.


A RPC comercial da 4.1 exige sess�o autenticada v�lida. O painel do lojista continua limitado �s unidades vinculadas.
