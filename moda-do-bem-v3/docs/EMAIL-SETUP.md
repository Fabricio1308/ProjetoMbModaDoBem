# Configuração de e-mail

1. Use um ambiente Supabase de teste autorizado. Em Authentication, habilite a confirmação de e-mail e confira o tamanho e a expiração dos códigos. Use 6 dígitos se for a configuração do ambiente.
2. Cadastre a URL do site e a URL HTTPS exata terminada em /auth/confirmar na lista de redirecionamentos. Em ambiente local, cadastre a URL local em separado.
3. Em Email Templates, copie confirmacao.html para o template de cadastro, recuperacao.html para redefinição e alteracao-email.html para troca de endereço. Os templates estão em supabase/templates. O reenvio de confirmação reutiliza o template de cadastro. O link alternativo aponta para a rota de confirmação da aplicação.
4. Configure um remetente autorizado e o SMTP diretamente no painel. O SMTP padrão do Supabase serve para testar com endereços autorizados do projeto e tem limites restritivos. Para destinatários externos, use um provedor autorizado e verifique os requisitos de domínio e plano antes de ativar.
5. Teste entrega e leitura em uma caixa autorizada. Valide tentativas de reenvio, expiração, reutilização, distinção entre cadastro e recuperação e login de uma conta ainda não confirmada.
6. Ative MB_AUTH_FLOW_SECRET no ambiente de teste após o sucesso desses testes. Guarde a chave fora do GitHub e do ZIP.

A emissão e a confirmação de códigos ficam com o Supabase. Os templates desta entrega cobrem autenticação. Notificações de negócio continuam no próprio site.

Referência [configuração de SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
