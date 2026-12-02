# Validação da V3.1

- Baseline da V3.0 confirmada no ZIP e na home e no cadastro publicados.
- Os 12 testes com Node Test Runner, npm run check e npm run build passaram localmente.
- Os testes com provedor simulado cobrem o contrato de cadastro, reenvio, recuperação, 429, zero inicial, e-mail mascarado e sessão sem refresh na recuperação.
- Consulte TESTING.md para o roteiro Chromium e as capturas.
- O envio SMTP, a aplicação das migrations e a concorrência real em PostgreSQL aguardam ambiente isolado e configuração.
