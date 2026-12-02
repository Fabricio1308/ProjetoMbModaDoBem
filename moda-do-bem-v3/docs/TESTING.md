# Testes

Para a V4, execute `npm test`. Instale `@electric-sql/pglite@0.3.14` com `npm install --no-save --package-lock=false` e rode `node scripts/check-postgres-v4.mjs` para ensaiar as migrations. Para navegador, instale `playwright@1.56.1 pngjs@7.0.0 jsqr@1.4.0`, instale Chromium com Playwright e execute `node tests/browser.v4.mjs`. As capturas ficam em artifacts-v4. Para executar a auditoria automatizada em oito rotas, instale também `axe-core@4.10.3` e rode `node tests/browser-a11y.v4.mjs`.

## Testes da V3.1

Use npm test para a suíte local. Ela cobre contratos HTTP, limites do fluxo de confirmação, recuperação, validação de senha, doações e fluxo de pontos. A suíte de autenticação usa um provedor simulado e verifica as requisições que o adaptador envia. Use um projeto Supabase isolado para conferir o provedor real.

O workflow possui um job Chromium separado que abre 320, 375, 390, 768, 1024, 1440 e 1920 px, verifica rolagem, menu, cadastro, formulário sem JavaScript, login, doação, QR com decodificação independente e administração. As capturas são anexadas à execução. Para gerar referências locais da V3.0, aponte MB_BASELINE para a pasta extraída da versão anterior ao executar tests/browser.e2e.mjs.

Lighthouse, testes completos WCAG, leitores de tela, SMTP real e concorrência em PostgreSQL requerem ambiente isolado e execução adicional.
