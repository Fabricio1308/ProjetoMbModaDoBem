# Arquitetura

A V4 mantém um monólito Node.js. Os portais chamam interfaces de armazenamento em `src/v4`. O piloto SQLite usa repositórios de doações, logística e comércio. O adaptador Supabase usa a RPC do núcleo, com validação de escopo e tabelas privadas.

```mermaid
flowchart TB
    browser["Navegador"] --> app["Monólito Node.js"]
    app --> local["SQLite piloto"]
    app --> api["Supabase Auth e RPC"]
    api --> db["PostgreSQL e Storage"]
```

```mermaid
erDiagram
    PONTO ||--o{ VINCULO : autoriza
    PONTO ||--o{ DOACAO : recebe
    DOACAO ||--|{ GRUPO : agrega
    DOACAO ||--o| FISCALIZACAO : registra
    FISCALIZACAO ||--o{ RESULTADO : detalha
    UNIDADE ||--o{ OFERTA : publica
    OFERTA ||--o{ REVISAO : versiona
    REVISAO ||--o{ VOUCHER : emite
    VOUCHER ||--o| LANCAMENTO : gera
```

## Base preservada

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



Na 4.1, /recompensas agrega os catálogos e preserva as transações por origem.
