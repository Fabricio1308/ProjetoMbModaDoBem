# Como contribuir

1. Abra uma branch a partir da revisão de trabalho atual.
2. Execute npm ci e use npm run demo para validar o fluxo.
3. Atualize os dois adaptadores quando alterar uma operação de negócio. Inclua uma migration aditiva quando o contrato SQL mudar.
4. Rode npm run check, npm test e npm run build.
5. Abra um pull request com a mudança, o resultado dos testes e as migrations envolvidas.

Use somente dados fictícios em testes. Registre qualquer limitação que dependa de um ambiente externo.

