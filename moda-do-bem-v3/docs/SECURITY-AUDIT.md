# Auditoria t�cnica

O n�cleo PostgreSQL usa tabelas no schema privado, privil�gios expl�citos e v�nculo por ponto. Testes cobrem isolamento do fiscal, cr�dito �nico, escopo de carteira, uso �nico e financeiro no SQLite. Verifique concorr�ncia multi-inst�ncia e pol�ticas reais do Supabase antes de ativar o piloto.

## Revis�o t�cnica da V3.1

- Confirma��o de senha e aceite s�o exigidos no servidor.
- O estado de cadastro � criptografado, expira e n�o cont�m senha ou c�digo.
- O adaptador requer confirma��o de e-mail. A migration estende a verifica��o �s opera��es que usam actor().
- O upload valida estrutura e dimens�es de PNG e JPEG. O servidor remove metadados textuais de PNG e segmentos opcionais de JPEG. A verifica��o estrutural n�o substitui uma decodifica��o independente do conte�do.
- A pol�tica CSP autoriza URLs blob apenas para imagens locais do seletor de arquivos. O bucket continua privado.
- A API do Auth � a prote��o distribu�da contra abuso. Os limites reais sob carga na Vercel e a aplica��o da migration em PostgreSQL ainda precisam de valida��o em ambiente isolado.

A su�te local verifica regras e contratos. Os testes com provedor simulado n�o comprovam entrega de e-mail.


A 4.1 restringe o retorno de carteira e usa o verificador de sess�o compartilhado na RPC comercial. A auditoria hospedada e a revis�o manual dos avisos do Supabase permanecem pendentes.
