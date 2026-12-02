# Publica��o e recupera��o

Mantenha o preview V4 protegido. Use flags desligadas at� validar a base Supabase isolada. Log�stica tem uma RPC adicional e exige validar sua migration antes de ligar MB_FEATURE_V4_LOGISTICS. Com�rcio e financeiro est�o dispon�veis no piloto local. Consulte ROLLBACK.md antes de qualquer promo��o.

## Supabase

1. Separe projetos de teste e produ��o. Aplique os arquivos em **supabase/migrations** em ordem.
2. Use a URL HTTPS do projeto e sua chave public�vel nas vari�veis **MB_SUPABASE_URL** e **MB_SUPABASE_PUBLISHABLE_KEY**.
3. Em Authentication, habilite a confirma��o por e-mail e cadastre a URL base e o endere�o exato **/auth/confirmar** do ambiente nas URLs permitidas.
4. Configure os templates de confirma��o, recupera��o e troca de e-mail para enviar um link com **token_hash** e **type** para **/auth/confirmar**. Use **signup**, **recovery** ou **email_change** conforme o template. Aproveite **{{ .RedirectTo }}** e **{{ .TokenHash }}**. Exemplo para recupera��o:

       {{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery

5. Configure SMTP autorizado antes de abrir cadastro para destinat�rios externos. Valide entrega, confirma��o, expira��o e reutiliza��o dos links.
6. Para inicializar a equipe, crie e confirme a conta autorizada no Supabase Auth. Pelo painel SQL do projeto, atualize o papel para **superadmin** usando o UUID da conta. Evite usar nomes ou e-mails em comandos compartilhados.
7. Se habilitar exclus�o de conta, forne�a **MB_SUPABASE_SECRET_KEY** como segredo exclusivo do servidor e valide o fluxo com uma conta fict�cia.

Refer�ncias [templates de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates) e [controle do Storage](https://supabase.com/docs/guides/storage/security/access-control).

## Vercel

Use o projeto privado de teste para preview. O c�digo na branch � mantido no diret�rio **moda-do-bem-v3**. Se vincular esse reposit�rio � Vercel, selecione o diret�rio como raiz e escolha Node.js 24. A entrada para o runtime est� em **api/index.mjs** e a configura��o em **vercel.json**.

Cadastre as vari�veis apenas no ambiente correspondente. Ajuste **MB_SITE_ORIGIN** para a URL HTTPS can�nica do ambiente e mantenha **MB_ALLOW_INDEX=0** em preview. Verifique a prote��o de previews antes de compartilhar uma URL. Requisi��es sem autoriza��o devem encontrar a tela de acesso da Vercel. Com autoriza��o, confira a p�gina inicial, /healthz, cadastro e �reas privadas.

Refer�ncias [prote��o de deployments](https://vercel.com/docs/deployment-protection) e [configura��o de runtime](https://vercel.com/docs/functions/configuring-functions/runtime).

## Rollback

Use um deployment anterior verificado ou gere um novo preview a partir do commit anterior. Preserve migrations aplicadas quando a vers�o anterior for compat�vel. Se houver incompatibilidade, mantenha o tr�fego no deployment anterior enquanto prepara uma migration de corre��o e valide-a em teste. Preserve e verifique o backup antes das mudan�as em produ��o.


## Preview da V3.1

Use um deployment exclusivo de preview e preserve o apontamento do endere�o p�blico da V3.0. Copie apenas vari�veis v�lidas para o ambiente de teste. Mantenha MB_ALLOW_INDEX=0. Configure MB_AUTH_FLOW_SECRET somente ap�s validar Auth e SMTP, e MB_FEATURE_V31_DB ap�s aplicar as duas migrations incrementais. Consulte EMAIL-SETUP.md.


A V4 publicada possui com�rcio PostgreSQL. A candidata 4.1 exige migration adicional e teste no projeto isolado antes da promo��o. Preserve a configura��o de autentica��o do ambiente.
