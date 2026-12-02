# Segurança

Reporte problemas por um canal privado com os mantenedores. Inclua rota, impacto e revisão afetada. Use dados fictícios ao descrever a situação.

## Controles

- Sessões em cookies HttpOnly e SameSite, com Secure em HTTPS.
- Token CSRF e validação da origem em operações POST.
- CSP, proteção contra framing, no-sniff e ausência de cache para conteúdo privado.
- Acesso administrativo verificado no servidor e nas funções PostgreSQL.
- Tabelas privadas com RLS e sem acesso direto pelos perfis de aplicação. Funções privilegiadas ficam em esquema separado.
- Bucket privado com caminhos por conta. O aplicativo valida formato e limita fotos a 1 MB.
- Autenticação gerenciada pelo Supabase no ambiente hospedado. O servidor usa sua chave publicável e o token do usuário.
- Extrato, saldo, estoque e resgate são atualizados em transação. A trilha administrativa evita registrar senhas e códigos emitidos.

Somente o fluxo opcional de exclusão de conta em modo Supabase requer MB_SUPABASE_SECRET_KEY. Configure-a como segredo de servidor e use chaves distintas por ambiente. Estabeleça o prazo de retenção e o canal de atendimento antes de operar com dados reais.

