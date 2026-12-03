# Moda do Bem 4.0

## Escopo verificado

Piloto modular com doador, fiscal, logística, parceiros e financeiro na mesma aplicação Node.js. A produção anterior continua a usar suas configurações existentes. O piloto local usa SQLite. A implementação PostgreSQL cobre doações, fiscalização, logística e vínculos por ponto. Comércio e financeiro ainda usam SQLite. Nenhuma taxa de produção ou pontuação de reciclagem é semeada.

| Módulo | Base V3.1 | Evolução e arquivos | Validação | Estado |
| --- | --- | --- | --- | --- |
| Cadastro e conta | E-mail, senha, código opcional e recuperação | Reutiliza Auth, sessões e cookies V3.1 em `src/http.mjs` e `src/supabase.mjs` | Testes herdados e login fictício no Chrome | Preservado. A confirmação no provedor depende da configuração do Supabase |
| Doações | Uma categoria e uma quantidade | Grupos, destinos, instruções, último ponto, favoritos, foto e QR único em `src/v4/local-donations.mjs` e `donation-views.mjs` | SQLite, Chromium e PostgreSQL isolado | Implementado. Ativação hospedada requer migrations |
| Fiscalização | Fila compartilhada da equipe | Vínculo por ponto, fila, câmera com entrada manual, correções, aprovação parcial, contestação e crédito atômico | SQLite, Chromium com código manual, decodificação independente de QR e PostgreSQL isolado | Implementado. Ensaio com câmera física e decisão de política de reversão pendentes |
| Coletores e logística | Sem operação integrada | Cadastro, capacidade, ocupação, alertas, retirada, agenda, rota, peso, lote e recebimento em `local-logistics.mjs` | SQLite, PostgreSQL isolado e Chromium | Implementado. Ativação hospedada, anexos logísticos e indicadores avançados pendentes |
| Partners e ofertas | Parceiro e recompensa em catálogo administrativo | Aprovação do lojista, unidades, vínculos, moderação, revisões e condições comerciais em `local-commerce.mjs` | SQLite e Chromium | Disponível localmente. Integração hospedada e busca por distância real pendentes |
| Marketplace e carteira | Resgates e vales no histórico | Busca por cidade, CEP, unidade e categoria, saldo, QR, regras, expiração e cancelamento com devolução | SQLite e Chromium | Disponível localmente. Scheduler de expiração global pendente |
| Validação comercial | Uso marcado pela equipe | Consulta por código ou câmera e utilização por unidade com bloqueio de repetição | SQLite, Chrome, QR decodificado por biblioteca independente | Disponível localmente. Câmera física e operação offline pendentes |
| Taxas, cobrança e Pix | Sem financeiro por utilização | Versões e aceite, taxa em centavos, fechamento mensal, estorno, crédito e conciliação parcial de Pix | SQLite com fixtures fictícias | Disponível localmente. Configuração contratual, PostgreSQL, Pix automatizado e suspensão automática pendentes |
| Administração | Catálogo e painel V3.1 | Operação por ponto, políticas, permissões, moderação comercial e painéis operacionais | SQLite, integração PostgreSQL de doações e Chromium | Painéis por domínio. Painel executivo com séries consolidadas, RLS dos demais domínios e dados de um piloto real pendentes |
| Segurança e privacidade | CSRF, CSP, autenticação, RLS | Validação por escopo, idempotência, isolamento de dados, registros críticos e câmera sob ação explícita | Testes automatizados locais e PostgreSQL isolado para o núcleo | Auditoria integral, concorrência multi-instância, retenção e plano de anonimização específicos pendentes |

## Evidências

- 12 testes da V3.1 e 4 testes adicionais da V4.
- Três suítes SQL executadas com PostgreSQL em memória via PGlite e dados fictícios. A infraestrutura de Auth e Storage foi representada por tabelas mínimas de teste. A instância Supabase publicada não recebeu essas migrations.
- Chromium em 320, 390, 768, 1024 e 1440 px nas páginas exercitadas. Fluxo de doação mista, conferência, carteira, leitura de QR e validação comercial.
- Medição de automação local de 0,557 s para registrar uma doação e 0,512 s para consultar e confirmar um voucher. Essas medições excluem a aprendizagem e o manuseio físico e não substituem teste de usabilidade com participantes.
- Verificação com axe em oito rotas móveis sem violações automáticas nos critérios avaliados. Revisão manual permanece necessária.
- Câmera da fiscalização exercitada no Chromium com QR em vídeo sintético.
- GitHub, Supabase, Vercel e Linear foram consultados para revisão e preparação da entrega. A utilização de cada integração remota consta no resultado da entrega.

## Riscos restantes antes do piloto hospedado

Concluir operações PostgreSQL de comércio e financeiro. Testar o provisionamento de contas e vínculos em uma instância isolada. Exercitar a câmera em aparelhos físicos, acessibilidade integral, concorrência real, tarefas programadas, notificações operacionais, procedimentos de uso e regras comerciais. Revisar o plano de retenção de dados antes de usar dados reais.


As limitações acima descrevem a entrega inicial. A V4 hospedada recebeu comércio PostgreSQL posteriormente. Consulte RELEASE-4.1.md para o estado da candidata.
