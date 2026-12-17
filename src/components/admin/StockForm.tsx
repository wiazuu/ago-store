import { useState } from "react";
import { NumberField, SelectField, TextField } from "@/components/admin/fields";
import { FormPanel } from "@/components/admin/ui";
import { formatDate, useAdminAction, useAdminQuery } from "@/lib/admin-client";

export type StockTarget = { variantId: string; label: string; onHand?: number };
export type MoveType = "entrada" | "saida" | "ajuste";

const copy = {
  entrada: {
    title: "Registrar entrada",
    quantity: "Quantidade que entrou",
    reasons: ["Compra de fornecedor", "Produção própria", "Transferência recebida"],
  },
  saida: {
    title: "Registrar saída",
    quantity: "Quantidade que saiu",
    reasons: ["Perda ou avaria", "Produto vencido", "Uso interno", "Venda fora da loja virtual"],
  },
  ajuste: {
    title: "Ajustar estoque",
    quantity: "Quantidade contada",
    reasons: ["Contagem de inventário", "Correção de lançamento"],
  },
};

export function StockForm({
  target,
  type,
  onClose,
}: {
  target: StockTarget;
  type: MoveType;
  onClose: () => void;
}) {
  const [quantity, setQuantity] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [lotId, setLotId] = useState("");
  const [lotCode, setLotCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const lots = useAdminQuery("lots", { variantId: target.variantId }, { keep: false });
  const text = copy[type];
  const move = useAdminAction("stock.move", {
    success: ({ onHand }) =>
      `Estoque atualizado: ${onHand} ${onHand === 1 ? "unidade" : "unidades"}.`,
    onDone: onClose,
  });
  return (
    <FormPanel
      title={text.title}
      description={target.label}
      dirty={quantity !== null || Boolean(reason)}
      saving={move.isPending}
      error={move.error}
      submitLabel={text.title}
      onClose={onClose}
      onSubmit={() =>
        move.mutate({
          variantId: target.variantId,
          type,
          quantity: quantity ?? 0,
          reason,
          lotId: lotId || null,
          lot: lotCode.trim() ? { code: lotCode, expiresAt: expiresAt || null } : null,
        })
      }
    >
      {target.onHand !== undefined && (
        <p className="rounded-xl bg-muted p-3 text-sm">
          Estoque atual: <strong>{target.onHand}</strong>
          {quantity !== null && (
            <>
              {" "}
              · depois:{" "}
              <strong>
                {type === "ajuste"
                  ? quantity
                  : target.onHand + (type === "entrada" ? quantity : -quantity)}
              </strong>
            </>
          )}
        </p>
      )}
      <NumberField
        label={text.quantity}
        name="quantity"
        required
        hint={
          type === "ajuste" ? "Informe o total que existe de verdade na prateleira." : undefined
        }
        value={quantity}
        onChange={setQuantity}
      />
      <TextField
        label="Motivo"
        name="reason"
        required
        maxLength={240}
        list={text.reasons}
        value={reason}
        onChange={setReason}
      />
      {type === "entrada" && (
        <div className="grid gap-4 rounded-2xl border p-4 sm:grid-cols-2">
          <TextField
            label="Lote (opcional)"
            name="lot.code"
            maxLength={60}
            value={lotCode}
            onChange={setLotCode}
          />
          <TextField
            label="Validade do lote"
            name="lot.expiresAt"
            type="date"
            value={expiresAt}
            onChange={setExpiresAt}
          />
        </div>
      )}
      {type === "saida" && Boolean(lots.data?.length) && (
        <SelectField
          label="Lote"
          name="lotId"
          value={lotId}
          placeholder="O que vence primeiro"
          options={(lots.data ?? []).map((lot) => ({
            value: lot.id,
            label: `${lot.code} · ${lot.quantity} un${lot.expiresAt ? ` · vence ${formatDate(lot.expiresAt)}` : ""}`,
          }))}
          onChange={setLotId}
        />
      )}
    </FormPanel>
  );
}
