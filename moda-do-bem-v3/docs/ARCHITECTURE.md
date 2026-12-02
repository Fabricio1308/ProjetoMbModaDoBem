# Arquitetura

A V3 mantém Node.js e renderização HTML para aproveitar o desenho e os fluxos do ZIP. O ambiente de edição ficou sem acesso ao registro npm. A escolha por módulos nativos permitiu instalar e testar sem dependências externas. O JavaScript de navegador aparece apenas onde melhora o fluxo, como na estimativa e revisão da doação.

| Parte | Arquivo |
| --- | --- |
| Regras originais | rules.mjs |
| Validação e domínios | src/domain.mjs |
| Rotas, cookies e formulários | src/http.mjs |
| Componentes HTML | src/views.mjs |
| Adaptador local | src/local.mjs |
| Adaptador hospedado | src/supabase.mjs |
| CSS original e atualização azul | public/site.css e public/v3.css |
| Abertura local e função hospedada | server.mjs e api/index.mjs |

No modo hospedado, as requisições do navegador passam pelo servidor Node.js. O servidor encaminha as operações para Auth, Storage e RPC usando o token do usuário. A função da Vercel não cria arquivos de banco em disco.

