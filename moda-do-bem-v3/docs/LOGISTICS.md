# Logística

As operações estão implementadas em SQLite e em PostgreSQL, com os mesmos vínculos e transições. Use a flag MB_FEATURE_V4_LOGISTICS somente após testar a migration em banco isolado.

Uma retirada solicita, entra em análise, recebe agenda e operador, segue para retirada em andamento e termina com o registro de ocupação residual. Os gestores filtram cidade, UF, escola, modalidade e prioridade. Destinos aprovados registram contato e critérios.

Cada lote consolida retiradas da mesma modalidade e preserva suas origens. A restrição de unicidade impede incluir a mesma retirada em dois lotes. São armazenados peso bruto, tara e quantidade estimada. O recebimento registra peso líquido recebido, quantidade recebida e referência do comprovante. Os indicadores usam o peso recebido quando assim rotulados.
