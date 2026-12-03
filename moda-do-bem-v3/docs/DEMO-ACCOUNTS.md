# Demonstração local

Execute `npm run demo:v4`. Cada inicialização usa um banco temporário e gera uma senha local exibida no terminal.

| Perfil | Conta fictícia | Rota |
|---|---|---|
| Doador | doador@example.test | /doar, /recompensas, /carteira |
| Fiscalizador | fiscal@example.test | /fiscal |
| Logística | logistica@example.test | /logistica |
| Lojista | lojista@example.test | /partners, /financeiro |
| Balcão | atendimento@example.test | /partners/validar |
| Equipe | equipe@example.test | /admin, /partners, /financeiro |

As contas hospedadas devem ser provisionadas separadamente com acesso privado no QA.
