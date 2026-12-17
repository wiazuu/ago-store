const labels: Record<string, string> = {
  "customer.welcome": "Boas-vindas e confirmação de e-mail",
  "customer.password_reset": "Nova senha do cliente",
  "admin.password_reset": "Nova senha do painel",
  "admin.new_order": "Aviso de novo pedido à equipe",
  "admin.late_payment": "Aviso de reembolso necessário",
  "inventory.low": "Aviso de estoque baixo",
  "order.paid": "Pagamento confirmado",
  "order.preparing": "Pedido em separação",
  "order.ready": "Pronto para retirada",
  "order.out_for_delivery": "Pedido enviado",
  "order.delivered": "Pedido entregue",
  "order.picked_up": "Pedido retirado",
  "order.cancelled": "Pedido cancelado",
  "order.returned": "Devolução registrada",
  "order.refunded": "Reembolso feito",
  "order.payment_failed": "Pagamento não aprovado",
};
export const emailTypeLabel = (type: string) =>
  labels[type] ?? (type.startsWith("subscription.") ? "Aviso de assinatura antiga" : type);
