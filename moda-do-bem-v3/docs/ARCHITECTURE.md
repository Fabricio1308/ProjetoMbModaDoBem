# Arquitetura

A V4 mant�m um mon�lito Node.js. Os portais chamam interfaces de armazenamento em `src/v4`. O piloto SQLite usa reposit�rios de doa��es, log�stica e com�rcio. O adaptador Supabase usa a RPC do n�cleo, com valida��o de escopo e tabelas privadas.

```mermaid
flowchart TB
    browser["Navegador"] --> app["Mon�lito Node.js"]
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

A V3 mant�m Node.js e renderiza��o HTML para aproveitar o desenho e os fluxos do ZIP. O ambiente de edi��o ficou sem acesso ao registro npm. A escolha por m�dulos nativos permitiu instalar e testar sem depend�ncias externas. O JavaScript de navegador aparece apenas onde melhora o fluxo, como na estimativa e revis�o da doa��o.

| Parte | Arquivo |
| --- | --- |
| Regras originais | rules.mjs |
| Valida��o e dom�nios | src/domain.mjs |
| Rotas, cookies e formul�rios | src/http.mjs |
| Componentes HTML | src/views.mjs |
| Adaptador local | src/local.mjs |
| Adaptador hospedado | src/supabase.mjs |
| CSS original e atualiza��o azul | public/site.css e public/v3.css |
| Abertura local e fun��o hospedada | server.mjs e api/index.mjs |

No modo hospedado, as requisi��es do navegador passam pelo servidor Node.js. O servidor encaminha as opera��es para Auth, Storage e RPC usando o token do usu�rio. A fun��o da Vercel n�o cria arquivos de banco em disco.



Na 4.1, /recompensas agrega os cat�logos e preserva as transa��es por origem.
