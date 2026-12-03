# Auditoria técnica

O núcleo PostgreSQL usa tabelas no schema privado, privilégios explícitos e vínculo por ponto. Testes cobrem isolamento do fiscal, crédito único, escopo de carteira, uso único e financeiro no SQLite. Verifique concorrência multi-instância e políticas reais do Supabase antes de ativar o piloto.

## Revisão técnica da V3.1

- Confirmação de senha e aceite são exigidos no servidor.
- O estado de cadastro é criptografado, expira e não contém senha ou código.
- O adaptador requer confirmação de e-mail. A migration estende a verificação às operações que usam actor().
- O upload valida estrutura e dimensões de PNG e JPEG. O servidor remove metadados textuais de PNG e segmentos opcionais de JPEG. A verificação estrutural não substitui uma decodificação independente do conteúdo.
- A política CSP autoriza URLs blob apenas para imagens locais do seletor de arquivos. O bucket continua privado.
- A API do Auth é a proteção distribuída contra abuso. Os limites reais sob carga na Vercel e a aplicação da migration em PostgreSQL ainda precisam de validação em ambiente isolado.

A suíte local verifica regras e contratos. Os testes com provedor simulado não comprovam entrega de e-mail.


A 4.1 restringe o retorno de carteira e usa o verificador de sessão compartilhado na RPC comercial. A auditoria hospedada e a revisão manual dos avisos do Supabase permanecem pendentes.
