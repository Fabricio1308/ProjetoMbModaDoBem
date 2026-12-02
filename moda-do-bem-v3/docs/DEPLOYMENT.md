# Publicação e recuperação

Mantenha o preview V4 protegido. Use flags desligadas até validar a base Supabase isolada. Logística tem uma RPC adicional e exige validar sua migration antes de ligar MB_FEATURE_V4_LOGISTICS. Comércio e financeiro estão disponíveis no piloto local. Consulte ROLLBACK.md antes de qualquer promoção.

## Supabase

1. Separe projetos de teste e produção. Aplique os arquivos em **supabase/migrations** em ordem.
2. Use a URL HTTPS do projeto e sua chave publicável nas variáveis **MB_SUPABASE_URL** e **MB_SUPABASE_PUBLISHABLE_KEY**.
3. Em Authentication, habilite a confirmação por e-mail e cadastre a URL base e o endereço exato **/auth/confirmar** do ambiente nas URLs permitidas.
4. Configure os templates de confirmação, recuperação e troca de e-mail para enviar um link com **token_hash** e **type** para **/auth/confirmar**. Use **signup**, **recovery** ou **email_change** conforme o template. Aproveite **{{ .RedirectTo }}** e **{{ .TokenHash }}**. Exemplo para recuperação:

       {{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery

5. Configure SMTP autorizado antes de abrir cadastro para destinatários externos. Valide entrega, confirmação, expiração e reutilização dos links.
6. Para inicializar a equipe, crie e confirme a conta autorizada no Supabase Auth. Pelo painel SQL do projeto, atualize o papel para **superadmin** usando o UUID da conta. Evite usar nomes ou e-mails em comandos compartilhados.
7. Se habilitar exclusão de conta, forneça **MB_SUPABASE_SECRET_KEY** como segredo exclusivo do servidor e valide o fluxo com uma conta fictícia.

Referências [templates de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates) e [controle do Storage](https://supabase.com/docs/guides/storage/security/access-control).

## Vercel

Use o projeto privado de teste para preview. O código na branch é mantido no diretório **moda-do-bem-v3**. Se vincular esse repositório à Vercel, selecione o diretório como raiz e escolha Node.js 24. A entrada para o runtime está em **api/index.mjs** e a configuração em **vercel.json**.

Cadastre as variáveis apenas no ambiente correspondente. Ajuste **MB_SITE_ORIGIN** para a URL HTTPS canônica do ambiente e mantenha **MB_ALLOW_INDEX=0** em preview. Verifique a proteção de previews antes de compartilhar uma URL. Requisições sem autorização devem encontrar a tela de acesso da Vercel. Com autorização, confira a página inicial, /healthz, cadastro e áreas privadas.

Referências [proteção de deployments](https://vercel.com/docs/deployment-protection) e [configuração de runtime](https://vercel.com/docs/functions/configuring-functions/runtime).

## Rollback

Use um deployment anterior verificado ou gere um novo preview a partir do commit anterior. Preserve migrations aplicadas quando a versão anterior for compatível. Se houver incompatibilidade, mantenha o tráfego no deployment anterior enquanto prepara uma migration de correção e valide-a em teste. Preserve e verifique o backup antes das mudanças em produção.


## Preview da V3.1

Use um deployment exclusivo de preview e preserve o apontamento do endereço público da V3.0. Copie apenas variáveis válidas para o ambiente de teste. Mantenha MB_ALLOW_INDEX=0. Configure MB_AUTH_FLOW_SECRET somente após validar Auth e SMTP, e MB_FEATURE_V31_DB após aplicar as duas migrations incrementais. Consulte EMAIL-SETUP.md.


A V4 publicada possui comércio PostgreSQL. A candidata 4.1 exige migration adicional e teste no projeto isolado antes da promoção. Preserve a configuração de autenticação do ambiente.
