# Contratos

Formulários HTML usam POST, cookies HttpOnly/SameSite, CSRF e validação de origem. As rotas que exigem sessão redirecionam uma navegação anônima para o login. A API PostgreSQL exige JWT Supabase Auth.

| Rota | Método | Contrato |
| --- | --- | --- |
| /doar | GET, POST | Campos numerados category_N, condition_N, destination_N e quantity_N, ID, ponto, campanha e foto opcional |
| /doar/favorito | POST | point e active |
| /doacoes/{id} | GET | Solicitação do titular, grupos declarados, decisão e histórico |
| /doacoes/{id}/qr | GET | SVG do protocolo, sob autorização da solicitação |
| /doacoes/{id}/contestar | POST | Justificativa da contestação |
| /fiscal | GET, POST | Fila dos pontos vinculados ou consulta do protocolo por code |
| /fiscal/finalizar | POST | code, grupos corrigidos por posição com justificativas e motivo geral |
| /admin/operacao | GET, POST | Cadastro e atualização de escola, vínculo, política e regra aprovada |
| /admin/operacao/contestacao | POST | id, outcome e reason |
| /logistica | GET, POST | Filtros, coletor, ocupação, retirada, agendamento, lote e recebimento |
| /partners | GET, POST | Organização, unidade, vínculo, oferta e aceite |
| /partners/validar | GET, POST | Câmera, entrada manual e consulta por código |
| /partners/utilizar | POST | Uso atômico do voucher informado |
| /beneficios | GET, POST | Catálogo filtrado ou resgate por version e request idempotente |
| /carteira | GET | Histórico de vouchers da conta |
| /carteira/{id}/qr | GET | QR do voucher ativo pertencente à conta |
| /carteira/cancelar | POST | Cancelamento do voucher e devolução quando prevista |
| /financeiro | GET, POST | Consultar e registrar condições, estornos, cobranças e conciliação |
| /financeiro/exportar | GET | CSV com neutralização de fórmulas e dados do escopo autorizado |

A RPC `public.moda_v4_logistics(op,args)` cobre a fila e as operações de coletores, retiradas, destinos e lotes. A RPC `public.moda_v4(op,args)` cobre roles, options, favorite, create, queue, find, finalize, detail, dispute, resolve, admin e save. O adaptador converte os resultados em telas. Operações inexistentes ou fora do escopo retornam erro. Injeção de dados por formulário não altera as permissões nem as regras de pontos.


GET /beneficios redireciona para /recompensas com os filtros. O POST comercial anterior continua disponível.
