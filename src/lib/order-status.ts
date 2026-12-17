export const orderStatusLabels: Record<string, string> = {
  "aguardando-pagamento": "Aguardando pagamento",
  recebido: "Pagamento confirmado",
  "em-separacao": "Em separação",
  embalado: "Pedido embalado",
  "pronto-retirada": "Pronto para retirada",
  enviado: "Enviado",
  entregue: "Entregue",
  retirado: "Retirado",
  cancelado: "Cancelado",
  "pagamento-falhou": "Pagamento não aprovado",
  reembolsado: "Reembolsado",
  devolvido: "Devolvido",
  // Situações usadas antes do empório. Continuam legíveis no histórico.
  "em-preparacao": "Em preparação",
  pronto: "Pronto",
  "saiu-para-entrega": "Saiu para entrega",
};

export const paymentStatusLabels: Record<string, string> = {
  unpaid: "Aguardando confirmação",
  processing: "Boleto emitido, aguardando o banco",
  paid: "Pago",
  no_payment_required: "Sem cobrança",
  failed: "Não aprovado",
  expired: "Prazo encerrado",
  refunded: "Reembolsado",
};

export const orderStatusLabel = (status: string) => orderStatusLabels[status] ?? status;
export const paymentStatusLabel = (status: string) => paymentStatusLabels[status] ?? status;

const legacyEquivalent: Record<string, string> = {
  "em-preparacao": "em-separacao",
  pronto: "embalado",
  "saiu-para-entrega": "enviado",
};
export const currentStatus = (status: string) => legacyEquivalent[status] ?? status;

export const finalStatuses = ["entregue", "retirado", "cancelado", "reembolsado", "devolvido"];
export const isPaid = (paymentStatus: string) =>
  paymentStatus === "paid" || paymentStatus === "no_payment_required";
export const hasShipped = (status: string) =>
  ["enviado", "entregue", "retirado", "devolvido"].includes(currentStatus(status));

type OrderState = { status: string; paymentStatus: string; fulfillmentType: string };

/** Próximas situações que a equipe pode escolher. O servidor usa a mesma regra. */
export function nextStatuses(order: OrderState): string[] {
  const status = currentStatus(order.status);
  const pickup = order.fulfillmentType === "pickup";
  const paid = isPaid(order.paymentStatus);
  if (status === "aguardando-pagamento") return ["cancelado"];
  if (status === "cancelado" || status === "pagamento-falhou") return paid ? ["reembolsado"] : [];
  if (!paid) return [];
  switch (status) {
    case "recebido":
      return ["em-separacao", "reembolsado"];
    case "em-separacao":
      return ["embalado", "reembolsado"];
    case "embalado":
      return [pickup ? "pronto-retirada" : "enviado", "reembolsado"];
    case "pronto-retirada":
      return ["retirado", "reembolsado"];
    case "enviado":
      return ["entregue", "devolvido"];
    case "entregue":
    case "retirado":
      return ["devolvido", "reembolsado"];
    case "devolvido":
      return ["reembolsado"];
    default:
      return [];
  }
}

export function orderSteps(fulfillmentType: string) {
  return [
    "recebido",
    "em-separacao",
    "embalado",
    ...(fulfillmentType === "pickup" ? ["pronto-retirada", "retirado"] : ["enviado", "entregue"]),
  ];
}
