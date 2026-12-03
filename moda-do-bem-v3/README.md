# Moda do Bem 4.0

O piloto V4 acrescenta doações em grupos, fiscalização, coletores, logística, parceiros, carteira e financeiro. Consulte [estado da entrega](docs/RELEASE-4.0.md), [permissões](docs/PERMISSIONS.md) e [API](docs/API.md).

Aplicação em português para registrar doações de roupas, acompanhar a entrega e trocar pontos por recompensas disponíveis. A V3.1 preserva o SVG original e as regras de negócio. Renova a abertura, o cadastro, a área de trabalho e a doação em etapas.

## Executar localmente

Use Node.js 24 ou 26 e npm. O modo local usa SQLite no próprio Node.js.

    npm ci
    npm start

Abra http://127.0.0.1:3000. O banco local começa sem contas e com o ponto histórico da Etec Antônio Furlan marcado como indisponível. Para experimentar o fluxo completo com dados fictícios, execute:

    npm run demo

Abra a mesma URL. Entre com **doador@example.test** para acompanhar a doação ou **equipe@example.test** para usar a administração. A senha de demonstração dos dois perfis é **ModaBem-Demo-2026!**. O banco da demonstração fica separado do banco local normal.

Para cadastrar um superadministrador local do seu ambiente, defina uma senha forte em **MB_ADMIN_PASSWORD** e execute **npm run admin -- equipe@example.test "Equipe Moda do Bem"**. No Windows, se o PowerShell bloquear o script de npm, execute **npm.cmd** no lugar de **npm**.

## Demonstração da V4

Na pasta que contém `package.json`, execute `npm ci` e `npm run demo:v4`. No PowerShell, use `npm.cmd ci` e `npm.cmd run demo:v4` se necessário. Abra http://127.0.0.1:3000. A aplicação cria um SQLite temporário com contas, ponto e ofertas fictícios. O terminal exibe os acessos para doador, fiscal, logística, lojista, atendimento e equipe.

O preview hospedado só pode ativar doações, fiscalização e logística depois da validação das migrations. Comércio e financeiro estão disponíveis no piloto SQLite desta entrega.

## Operações

- Doação em etapas, com estimativa, foto opcional, QR e comprovante imprimível.
- Histórico, filtros, cancelamento de doação pendente, notificações, extrato e níveis de participação.
- Catálogo, estoque, resgate transacional, protocolo e registro administrativo de voucher emitido pelo parceiro.
- Campanhas publicáveis e locais com busca por cidade ou CEP.
- Administração por perfil, aprovação ou recusa, ajustes das peças, auditoria e exportação CSV.
- Confirmação e recuperação por e-mail em modo Supabase, conforme configuração do serviço de e-mail.

## Verificar e publicar

    npm run check
    npm test
    npm run build

O projeto entrega HTML no servidor e usa JavaScript progressivo nos formulários. A verificação de build confere a sintaxe dos módulos. O empacotamento da função acontece na Vercel. Em hospedagem, a função usa PostgreSQL, Auth e Storage do Supabase.

Consulte **docs/ARCHITECTURE.md**, **docs/DATABASE.md**, **docs/DEPLOYMENT.md**, **docs/ROADMAP.md** e **docs/VALIDACAO.md**.


A foto de abertura é uma imagem gerada para esta versão e ilustra as roupas que podem ser doadas.

## Verificação por código

Consulte **docs/AUTHENTICATION.md** e **docs/EMAIL-SETUP.md** para preparar o Supabase e ativar o código sem afetar a confirmação por link.


## Versão 4.1

A candidata integra o catálogo comercial PostgreSQL à central de recompensas. Consulte [a entrega e a validação](docs/RELEASE-4.1.md).
