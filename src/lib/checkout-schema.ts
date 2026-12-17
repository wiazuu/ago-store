import { z } from "zod";
import { digitsOnly } from "@/lib/text";

export const MAX_ITEM_QUANTITY = 99;

const itemsSchema = z
  .array(
    z.object({
      variantId: z.string().uuid(),
      qty: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
    }),
  )
  .max(50);
const attemptId = z.string().regex(/^[a-zA-Z0-9-]{8,64}$/);

export const quoteRequestSchema = z.object({
  items: itemsSchema,
  coupon: z.string().trim().max(40).nullable().optional(),
  fulfillmentType: z.enum(["delivery", "pickup"]).default("delivery"),
  cep: z.string().trim().max(12).optional().default(""),
});
export type QuoteRequest = z.input<typeof quoteRequestSchema>;

export const checkoutRequestSchema = z.object({
  attemptId,
  // Tentativa anterior que o cliente abandonou na página da Stripe.
  replacesAttemptId: attemptId.nullable().optional(),
  // Total exibido ao cliente. Se o preço mudou no meio do caminho, pedimos nova confirmação.
  expectedTotalCents: z.number().int().min(0).optional(),
  items: itemsSchema.min(1),
  coupon: z.string().trim().max(40).nullable().optional(),
  customer: z.object({
    name: z.string().trim().min(3).max(100),
    email: z.string().trim().toLowerCase().email().max(150),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((value) => digitsOnly(value).length >= 10, "Telefone inválido"),
    cpf: z
      .string()
      .trim()
      .max(20)
      .refine((value) => digitsOnly(value).length === 11, "CPF inválido"),
  }),
  delivery: z
    .object({
      fulfillmentType: z.enum(["delivery", "pickup"]),
      scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      deliveryWindow: z.enum(["manha", "tarde", "noite"]),
      cep: z.string().trim().max(12).default(""),
      street: z.string().trim().max(140).default(""),
      number: z.string().trim().max(20).default(""),
      complement: z.string().trim().max(80).optional().default(""),
      district: z.string().trim().max(80).default(""),
      city: z.string().trim().max(80).default(""),
      state: z
        .string()
        .trim()
        .max(2)
        .default("")
        .transform((value) => value.toUpperCase()),
      notes: z.string().trim().max(240).optional().default(""),
    })
    .superRefine((delivery, context) => {
      if (delivery.fulfillmentType === "pickup") return;
      const require = (valid: boolean, path: string, message: string) => {
        if (!valid) context.addIssue({ code: "custom", path: [path], message });
      };
      require(digitsOnly(delivery.cep).length === 8, "cep", "CEP inválido");
      require(delivery.street.length >= 3, "street", "Informe a rua");
      require(Boolean(delivery.number), "number", "Informe o número");
      require(delivery.district.length >= 2, "district", "Informe o bairro");
    }),
});

export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;
