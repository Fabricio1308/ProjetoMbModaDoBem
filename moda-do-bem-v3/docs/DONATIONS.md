# Doações

O doador agrupa roupas por categoria, conservação e modalidade. O limite inicial é de até 30 peças, configurável por ponto. Os locais exibem horário, instruções, disponibilidade, preferência e último uso. Os grupos equivalentes são consolidados no servidor. Cada solicitação possui um único protocolo e QR, sem nome, endereço ou e-mail no conteúdo.

A modalidade social usa a regra vigente da categoria e registra seu identificador no grupo. Reciclagem depende dos critérios locais e tem pontuação zero até a ativação de uma regra autorizada. Fotos são opcionais, privadas e limitadas a 1 MB em JPEG ou PNG.

```mermaid
stateDiagram-v2
  [*] --> Aguardando
  Aguardando --> Recebida
  Aguardando --> Cancelada
  Recebida --> Aprovada
  Recebida --> Parcial
  Recebida --> Recusada
```

A mesma solicitação repetida com o mesmo ID da conta retorna ao registro existente.
