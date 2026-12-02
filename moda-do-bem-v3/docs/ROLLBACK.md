# Recuperação e rollback

1. Em falha após ativar um piloto hospedado, desligue os módulos V4 e volte o alias para a implantação validada anterior na Vercel.
2. Mantenha as migrations aditivas e as tabelas novas para preservar o histórico. Solicitações V4 já abertas precisam ser fiscalizadas com o núcleo habilitado em ambiente protegido ou reconciliadas em manutenção autorizada.
3. Exporte a lista dos IDs afetados, saldos e estados, com acesso restrito. Compare com o backup e documente o resultado.
4. Para alterações em dados, desenvolva e valide uma migration compensatória. Preserve o extrato com lançamentos de compensação auditáveis.
5. Em ambiente local, desligue o processo antes de copiar ou voltar o SQLite. Preserve o WAL quando a cópia não for feita com o banco fechado.

O endereço público deve ser verificado depois de qualquer promoção ou rollback. Desligar as flags não apaga dados.
