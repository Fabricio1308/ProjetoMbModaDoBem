# Instruções para trabalhar neste projeto

- Mantenha as rotas em português e preserve os redirecionamentos da V2.
- Preserve o SVG original da marca. Use as cores e os componentes de public/v3.css.
- Considere src/http.mjs, src/local.mjs e src/supabase.mjs ao alterar um fluxo.
- Preserve a invariância de saldo e estoque, a idempotência e os limites de cada perfil.
- Faça mudanças do banco com migrations aditivas. Use dados fictícios em verificações.
- Mantenha os portais V4 em src/v4 e preserve os fluxos com flags desligadas.
- Execute npm run check, npm test e npm run build antes de concluir.
- Evite incluir arquivos de ambiente, chaves, dados SQLite e informações pessoais em commits.



- Valide /recompensas com oferta aprovada, taxa vigente e aceite. Faça o ensaio hospedado em projeto de QA separado.
