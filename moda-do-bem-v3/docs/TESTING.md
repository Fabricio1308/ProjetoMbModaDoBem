# Testes da V3.1

Use npm test para a suíte local. Ela cobre contratos HTTP, limites do fluxo de confirmação, recuperação, validação de senha, doações e fluxo de pontos. A suíte de autenticação usa um provedor simulado e verifica as requisições que o adaptador envia. Use um projeto Supabase isolado para conferir o provedor real.

O workflow possui um job Chromium separado que abre 320, 375, 390, 768, 1024, 1440 e 1920 px, verifica rolagem, menu, cadastro, formulário sem JavaScript, login, doação, QR com decodificação independente e administração. As capturas são anexadas à execução. Para gerar referências locais da V3.0, aponte MB_BASELINE para a pasta extraída da versão anterior ao executar tests/browser.e2e.mjs.

Lighthouse, testes completos WCAG, leitores de tela, SMTP real e concorrência em PostgreSQL requerem ambiente isolado e execução adicional.
