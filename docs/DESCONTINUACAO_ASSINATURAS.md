# Encerramento das assinaturas de refeições

A loja não vende mais assinaturas. As que já existem na Stripe **continuam cobrando** até alguém agir: nem a migração nem o deploy cancelam, pausam ou apagam nenhuma.

## O que o sistema faz

| Situação             | Comportamento                                                                      |
| -------------------- | ---------------------------------------------------------------------------------- |
| Nova assinatura      | Impossível: o checkout só aceita pagamento único                                   |
| Assinatura existente | Segue ativa na Stripe e visível em **Comercial, Assinaturas antigas**              |
| Cliente              | Pode pausar ou cancelar em **Minha conta**. Não pode reativar                      |
| Equipe               | Pode encerrar a renovação, uma assinatura por vez, com confirmação                 |
| Avisos da Stripe     | O webhook continua registrando renovação próxima, falha de cobrança e cancelamento |
| Histórico            | Pedidos, assinaturas e pagamentos antigos permanecem no banco                      |

**Encerrar renovação** usa `cancel_at_period_end`: o cliente mantém o que já pagou e a próxima cobrança não acontece. A ação fica na auditoria.

A loja não gera pedido quando uma assinatura antiga é renovada. Enquanto houver assinatura ativa, a entrega precisa ser combinada fora do sistema.

## Passo a passo

1. Antes de publicar, exporte as assinaturas ativas no painel da Stripe (**Billing, Subscriptions, Export**).
2. Compare o total com a tela **Assinaturas antigas**. Se uma assinatura só existir na Stripe, trate-a por lá.
3. Decida por cliente: entregar até o fim do período pago, ou reembolsar a parte não entregue.
4. Avise cada cliente antes da próxima cobrança, com a data do fim e o contato para dúvidas.
5. Encerre as renovações no painel, uma a uma.
6. Quando o período terminar, confira na Stripe se a assinatura ficou como cancelada. A tela da loja muda sozinha pelo webhook.
7. Reembolsos de assinatura são feitos na Stripe. A tela de pedidos reembolsa apenas pedidos da loja.

## Eventos que devem continuar ligados

`customer.subscription.updated`, `customer.subscription.deleted`, `invoice.upcoming` e `invoice.payment_failed`. Só remova do webhook quando não houver nenhuma assinatura ativa.
