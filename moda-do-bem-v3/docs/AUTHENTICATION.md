# Autenticação da V3.1

O cadastro em modo Supabase utiliza a senha e os dois aceites. Quando o modo de código está habilitado, a confirmação inicial encaminha para /verificar-email. A recuperação utiliza /recuperar/codigo e um tipo de verificação distinto. O Supabase emite e verifica os códigos. O fluxo também aceita os links de /auth/confirmar.

O e-mail permanece em um cookie temporário criptografado e associado ao CSRF do navegador. A página mostra o endereço mascarado. O código é tratado como texto para preservar zeros iniciais. O botão de reenvio tem intervalo de 60 segundos e limite por fluxo. Os limites distribuídos do Supabase continuam sendo a proteção principal, inclusive quando o navegador apaga o cookie. O aplicativo não usa cabeçalhos de IP enviados pelo cliente como identidade confiável. Revise a política de IP do Supabase antes de ativar encaminhamento de IP em um proxy.

Uma sessão comum exige email_confirmed_at no adaptador. A migration 20261202013100 estende a exigência às operações do banco que usam actor() e adiciona a persistência do onboarding. Em recuperação, o navegador recebe uma sessão temporária sem refresh e é direcionado para a redefinição. O modo SQLite permite entrar imediatamente em uma conta fictícia ou local e opera separado da hospedagem.

- **Modo de código:** defina MB_AUTH_FLOW_SECRET com 32 bytes aleatórios em base64url após validar os templates.
- **Comprimento:** defina MB_AUTH_OTP_DIGITS de acordo com o Auth. O valor inicial é 6.
- **Onboarding:** defina MB_FEATURE_V31_DB=1 após aplicar a migration no ambiente autorizado.

Ao trocar a chave do fluxo, solicitações pendentes devem ser reiniciadas. Use uma chave independente em cada ambiente. Não use valores de exemplo em serviços hospedados.

Referências [templates Supabase](https://supabase.com/docs/guides/auth/auth-email-templates), [verificação](https://supabase.com/docs/reference/javascript/auth-verifyotp) e [limites do serviço](https://supabase.com/docs/guides/auth/rate-limits).
