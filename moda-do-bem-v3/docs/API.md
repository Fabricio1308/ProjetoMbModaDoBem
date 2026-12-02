# Contratos

Formul�rios HTML usam POST, cookies HttpOnly/SameSite, CSRF e valida��o de origem. As rotas que exigem sess�o redirecionam uma navega��o an�nima para o login. A API PostgreSQL exige JWT Supabase Auth.

| Rota | M�todo | Contrato |
| --- | --- | --- |
| /doar | GET, POST | Campos numerados category_N, condition_N, destination_N e quantity_N, ID, ponto, campanha e foto opcional |
| /doar/favorito | POST | point e active |
| /doacoes/{id} | GET | Solicita��o do titular, grupos declarados, decis�o e hist�rico |
| /doacoes/{id}/qr | GET | SVG do protocolo, sob autoriza��o da solicita��o |
| /doacoes/{id}/contestar | POST | Justificativa da contesta��o |
| /fiscal | GET, POST | Fila dos pontos vinculados ou consulta do protocolo por code |
| /fiscal/finalizar | POST | code, grupos corrigidos por posi��o com justificativas e motivo geral |
| /admin/operacao | GET, POST | Cadastro e atualiza��o de escola, v�nculo, pol�tica e regra aprovada |
| /admin/operacao/contestacao | POST | id, outcome e reason |
| /logistica | GET, POST | Filtros, coletor, ocupa��o, retirada, agendamento, lote e recebimento |
| /partners | GET, POST | Organiza��o, unidade, v�nculo, oferta e aceite |
| /partners/validar | GET, POST | C�mera, entrada manual e consulta por c�digo |
| /partners/utilizar | POST | Uso at�mico do voucher informado |
| /beneficios | GET, POST | Cat�logo filtrado ou resgate por version e request idempotente |
| /carteira | GET | Hist�rico de vouchers da conta |
| /carteira/{id}/qr | GET | QR do voucher ativo pertencente � conta |
| /carteira/cancelar | POST | Cancelamento do voucher e devolu��o quando prevista |
| /financeiro | GET, POST | Consultar e registrar condi��es, estornos, cobran�as e concilia��o |
| /financeiro/exportar | GET | CSV com neutraliza��o de f�rmulas e dados do escopo autorizado |

A RPC `public.moda_v4_logistics(op,args)` cobre a fila e as opera��es de coletores, retiradas, destinos e lotes. A RPC `public.moda_v4(op,args)` cobre roles, options, favorite, create, queue, find, finalize, detail, dispute, resolve, admin e save. O adaptador converte os resultados em telas. Opera��es inexistentes ou fora do escopo retornam erro. Inje��o de dados por formul�rio n�o altera as permiss�es nem as regras de pontos.


GET /beneficios redireciona para /recompensas com os filtros. O POST comercial anterior continua dispon�vel.
