# Validação da V3

## Execução local

- Verificação de sintaxe e build Node.js concluídos.
- Seis testes automatizados concluídos. Cobrem pontuação das quatro categorias, navegação pública, rotas legadas, cadastro, login, logout, CSRF, isolamento de doações, upload, QR, cancelamento, recusa, crédito único, resgates concorrentes, voucher e revogação de sessão.
- Demonstração inicializada com catálogo e contas fictícias em banco separado. A suíte exercita a camada HTTP com objetos Request e Response.

## Supabase

- Duas migrations aplicadas no projeto isolado de teste.
- Consulta de leitura confirmou quatro categorias, bucket privado, bloqueio de mutações anônimas, bloqueio de UPDATE direto em perfis e ausência das contas fictícias do teste.
- O consultor de segurança gerou sete avisos informativos de RLS sem política em tabelas cujo acesso direto foi revogado. As operações passam pelas funções com verificação de perfil.
- O teste transacional completo do PostgreSQL está em tests/postgres.sql. A execução remota desse roteiro ficou pendente. A concorrência dos resgates foi exercitada no modo local.

## Comparação com a V2

| Área | V2 | V3 |
| --- | --- | --- |
| Início | Hero editorial, foto de roupas e passos | Composição preservada, tema azul, SVG original, imagem nova de roupas, campanhas, FAQ e indicadores reais |
| Doações | Formulário único | Etapas com estimativa, foto opcional, protocolo, QR e histórico |
| Área do doador | Saldo e listas | Indicadores, contribuições por mês, filtros, extrato, notificações e níveis |
| Administração | Doações pendentes e emissão | Recebimento, análise, catálogos, permissões, vouchers, auditoria e CSV |
| Dados | SQLite local | SQLite para desenvolvimento e Supabase para hospedagem |

O navegador do ambiente não abriu o servidor local, e a automação do Edge foi interrompida por não conseguir confirmar a URL ativa. A verificação de layout por screenshots, a auditoria integral WCAG e as medições Lighthouse ainda precisam de execução.

## Performance

A V3 renderiza HTML no servidor, usa CSS local e mantém um script de interação sem dependências. A imagem principal recebe prioridade de carregamento e as imagens das seções inferiores usam carregamento sob demanda. O adaptador PostgreSQL indexa donos, status, históricos e extratos. As listas privadas têm limites. As páginas autenticadas desabilitam cache.

Não houve medição Lighthouse. A integridade das permissões foi verificada nos testes locais e nas consultas registradas acima. A verificação real de e-mail depende de callbacks e SMTP configurados.

