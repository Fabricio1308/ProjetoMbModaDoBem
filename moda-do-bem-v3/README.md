# Moda do Bem 4.0

O piloto V4 acrescenta doa��es em grupos, fiscaliza��o, coletores, log�stica, parceiros, carteira e financeiro. Consulte [estado da entrega](docs/RELEASE-4.0.md), [permiss�es](docs/PERMISSIONS.md) e [API](docs/API.md).

Aplica��o em portugu�s para registrar doa��es de roupas, acompanhar a entrega e trocar pontos por recompensas dispon�veis. A V3.1 preserva o SVG original e as regras de neg�cio. Renova a abertura, o cadastro, a �rea de trabalho e a doa��o em etapas.

## Executar localmente

Use Node.js 24 ou 26 e npm. O modo local usa SQLite no pr�prio Node.js.

    npm ci
    npm start

Abra http://127.0.0.1:3000. O banco local come�a sem contas e com o ponto hist�rico da Etec Ant�nio Furlan marcado como indispon�vel. Para experimentar o fluxo completo com dados fict�cios, execute:

    npm run demo

Abra a mesma URL. Entre com **doador@example.test** para acompanhar a doa��o ou **equipe@example.test** para usar a administra��o. A senha de demonstra��o dos dois perfis � **ModaBem-Demo-2026!**. O banco da demonstra��o fica separado do banco local normal.

Para cadastrar um superadministrador local do seu ambiente, defina uma senha forte em **MB_ADMIN_PASSWORD** e execute **npm run admin -- equipe@example.test "Equipe Moda do Bem"**. No Windows, se o PowerShell bloquear o script de npm, execute **npm.cmd** no lugar de **npm**.

## Demonstra��o da V4

Na pasta que cont�m `package.json`, execute `npm ci` e `npm run demo:v4`. No PowerShell, use `npm.cmd ci` e `npm.cmd run demo:v4` se necess�rio. Abra http://127.0.0.1:3000. A aplica��o cria um SQLite tempor�rio com contas, ponto e ofertas fict�cios. O terminal exibe os acessos para doador, fiscal, log�stica, lojista, atendimento e equipe.

O preview hospedado s� pode ativar doa��es, fiscaliza��o e log�stica depois da valida��o das migrations. Com�rcio e financeiro est�o dispon�veis no piloto SQLite desta entrega.

## Opera��es

- Doa��o em etapas, com estimativa, foto opcional, QR e comprovante imprim�vel.
- Hist�rico, filtros, cancelamento de doa��o pendente, notifica��es, extrato e n�veis de participa��o.
- Cat�logo, estoque, resgate transacional, protocolo e registro administrativo de voucher emitido pelo parceiro.
- Campanhas public�veis e locais com busca por cidade ou CEP.
- Administra��o por perfil, aprova��o ou recusa, ajustes das pe�as, auditoria e exporta��o CSV.
- Confirma��o e recupera��o por e-mail em modo Supabase, conforme configura��o do servi�o de e-mail.

## Verificar e publicar

    npm run check
    npm test
    npm run build

O projeto entrega HTML no servidor e usa JavaScript progressivo nos formul�rios. A verifica��o de build confere a sintaxe dos m�dulos. O empacotamento da fun��o acontece na Vercel. Em hospedagem, a fun��o usa PostgreSQL, Auth e Storage do Supabase.

Consulte **docs/ARCHITECTURE.md**, **docs/DATABASE.md**, **docs/DEPLOYMENT.md**, **docs/ROADMAP.md** e **docs/VALIDACAO.md**.


A foto de abertura � uma imagem gerada para esta vers�o e ilustra as roupas que podem ser doadas.

## Verifica��o por c�digo

Consulte **docs/AUTHENTICATION.md** e **docs/EMAIL-SETUP.md** para preparar o Supabase e ativar o c�digo sem afetar a confirma��o por link.


## Vers�o 4.1

A candidata integra o cat�logo comercial PostgreSQL � central de recompensas. Consulte [a entrega e a valida��o](docs/RELEASE-4.1.md).
