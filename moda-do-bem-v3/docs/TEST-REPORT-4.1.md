# Relatório de testes 4.1

| Cenário | Ambiente | Evidência | Status |
|---|---|---|---|
| Oferta aprovada na central | HTTP e SQLite | Teste autenticado falhou na V4.0 e passou com o catálogo integrado | Aprovado |
| Taxa pendente, voucher e pagamento | SQLite com dados fictícios | tests/v4.test.mjs | Aprovado |
| Núcleo, doação, logística, comércio e concorrência | PostgreSQL nativo descartável | Primeira implementação validada no Linux. A instância simulava somente os componentes Auth e Storage. | Aprovado na primeira implementação |
| Doação mista, aprovação parcial, oferta, resgate e balcão | Playwright Chromium | Primeira implementação com QR independente e câmera de fiscalização sintética | Aprovado na primeira implementação |
| Recompensas de 320 a 1440 px | Chromium, Firefox e WebKit | Seis larguras por navegador na primeira implementação | Aprovado na primeira implementação |
| Supabase Auth, Storage e Vercel | QA hospedado | Revisão automática rejeitou a primeira migration no novo projeto QA | Bloqueado |
| Dispositivos físicos e jornada hospedada integral | Safári no iOS, Chrome no Android e preview | Sem execução física ou hospedada | Não executado |

No Windows, a suíte padrão passou com 16 de 16 testes. As evidências coletadas no Linux antecedem a reconstrução do ambiente e não representam um novo teste da versão empacotada. A aprovação final do piloto exige testes hospedados.
