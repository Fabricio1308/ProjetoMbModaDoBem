# Moda do Bem 3.1

A versão evolui a V3.0 mantendo Node.js, HTML renderizado no servidor, SQLite para demonstração e Supabase para hospedagem.

| Funcionalidade | V3.0 | V3.1 | Validação e estado |
| --- | --- | --- | --- |
| Home, navegação e cadastro | Página clara e navegação com quebra de linhas | Hero editorial, menu móvel, identidade azul, cadastro em duas colunas e senha confirmada | Build e contratos HTTP locais |
| Código por e-mail | Confirmação por link | Rotas para cadastro, reenvio e recuperação por código. Link permanece disponível | Contrato com provedor simulado. A entrega real depende de Auth e SMTP configurados |
| Doação e acompanhamento | Três etapas com seleção padrão | Quatro etapas, categorias visuais, estimativa, foto com prévia, compressão opcional e cópia do protocolo | Testes locais de registro, imagem, isolamento, cancelamento e pontuação |
| Doador e administração | Painéis com navegação horizontal | Área lateral para o doador, resumo administrativo e módulos em menu móvel | Build e testes locais. Adoção visual documentada em DESIGN-SYSTEM.md |
| Pontos e recompensas | Débito transacional e extrato | Regras preservadas, filtros, distinção de oferta encerrada e progresso de resgate | Testes locais de estoque, débito, concorrência e idempotência |
| Onboarding e conquistas | Níveis básicos | Passos iniciais, sete conquistas derivadas de eventos e comprovante imprimível | Testes locais. Migrations em espera para implantação autorizada |
| Central de ajuda e notificações | FAQ e lista | Central com explicações e filtros de lidas e não lidas | Build e contratos locais |
| PostgreSQL, acessibilidade, performance | Revisões pendentes | Migrations incrementais e roteiro de validação atualizado | PostgreSQL isolado, métricas Lighthouse e auditoria integral ainda pendentes |

Supabase Authentication, SMTP e configuração de redirecionamento precisam ser validados antes de ativar o código em um ambiente hospedado. Os dados de produção e as duas migrations anteriores foram preservados. Os pontos e os valores das recompensas seguem as regras existentes.

## Escopo restante

- Testar SMTP em caixa autorizada, limites reais e concorrência em PostgreSQL.
- Completar auditoria WCAG, Lighthouse e revisão visual em todos os módulos.
- Evoluir notificações de conquistas, mensageria de negócio, estatísticas administrativas e filtros avançados.
- Avaliar tema escuro, PWA e OAuth quando a configuração existir.
