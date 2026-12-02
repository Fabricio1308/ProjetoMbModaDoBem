# Auditoria de partida e ponto de recuperação

Base Git `d149f3ff76cd123b7dfc10b04090e821949ea2ba` em feature/moda-do-bem-v3.1. O piloto foi implementado em cópia separada e branch feature/modadobem-v4. A base passou em sintaxe, build e 12 testes locais antes das alterações.

| Área | Estado observado | Dependência | Estratégia de preservação e aceitação |
| --- | --- | --- | --- |
| Arquitetura | Node.js ESM, HTML no servidor, SQLite e Supabase | Rotas HTTP, arquivos públicos, função Vercel | Módulos incrementais e flags desligadas por padrão. Testes legados continuam passando |
| Auth | Cadastro com política do provedor, senha e recuperação | Supabase Auth, cookies e SMTP | Fluxos e credenciais preservados. Validar SMTP e sessões no ambiente do piloto |
| Doações | Uma categoria por registro, com protocolo e histórico | Catálogo, pontos e Storage | Grupos separados sem regravar o legado. Preservar protocolo, estados e saldo |
| Pontos | Crédito de doação e débito de resgate | Extrato e restrições únicas | Mantém o extrato e aplica crédito idempotente após conferência |
| Equipe | Papéis globais de operador, administrador e superadministrador | Perfis e RPC | Adiciona vínculos por ponto com negação por padrão |
| Recompensas | Catálogo e emissão administrativa de vales | Parceiros, estoque, extrato | Preserva resgates antigos e oferece carteira comercial complementar |
| Supabase | Duas migrations registradas no projeto conectado | Projeto compartilhado com o site público | Preparar migrations incrementais e ensaiar em banco isolado |
| Vercel | Projeto com proteção para previews e um alias público | Deploy e ambiente Preview | Subir preview protegido, preservar alias público |
| Design | Identidade azul e componentes V3.1 | CSS, SVG de marca e formulários | Preservar marca. Testar novas rotas em telas móveis e desktop |

A execução do teste legado em PostgreSQL isolado revelou uma referência a variável local sem rótulo no bloco PL/pgSQL. A correção foi introduzida como migration aditiva. A auditoria inicial e os testes do piloto não substituem um ensaio de capacidade com carga representativa.
