import { createFileRoute } from "@tanstack/react-router";
import type Stripe from "stripe";
import { checkoutRequestSchema } from "@/lib/checkout-schema";
import { buildVerifiedCheckout, CheckoutError } from "@/lib/checkout-business";
import { StockError } from "@/lib/inventory.server";
import { getStripe } from "@/lib/stripe.server";
import { allowRequest } from "@/lib/rate-limit.server";
import { hasSameOrigin } from "@/lib/security.server";
import {
  abandonAttempt,
  attachStripeSession,
  cancelUnpaidOrder,
  createPendingOrder,
} from "@/lib/orders.server";
import { getCustomerSession } from "@/lib/customer-auth.server";
import { assertFulfillmentAvailable, FulfillmentError } from "@/lib/fulfillment.server";
import { saveCustomerAddress } from "@/lib/customer-account.server";

export const Route = createFileRoute("/api/checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let pendingOrderId: string | null = null;
        try {
          if (!hasSameOrigin(request))
            return Response.json({ error: "Origem não autorizada." }, { status: 403 });
          if (!allowRequest(request, "checkout", 8, 15 * 60 * 1000))
            return Response.json(
              { error: "Muitas tentativas. Aguarde alguns minutos." },
              { status: 429 },
            );
          const parsed = checkoutRequestSchema.safeParse(await request.json().catch(() => null));
          if (!parsed.success)
            return Response.json(
              { error: "Revise os dados do pedido antes de continuar." },
              { status: 400 },
            );

          const payload = parsed.data;
          const stripe = getStripe();
          if (payload.replacesAttemptId && payload.replacesAttemptId !== payload.attemptId)
            await abandonAttempt(payload.replacesAttemptId);
          const { lines, summary, extraDays, orderId } = await buildVerifiedCheckout(payload);
          await assertFulfillmentAvailable({
            day: payload.delivery.scheduledDate,
            type: payload.delivery.fulfillmentType,
            window: payload.delivery.deliveryWindow,
            extraDays,
          });
          const customerSession = await getCustomerSession(request);
          if (customerSession && payload.delivery.fulfillmentType === "delivery")
            await saveCustomerAddress(customerSession.userId, {
              label: "Casa",
              cep: payload.delivery.cep,
              street: payload.delivery.street,
              number: payload.delivery.number,
              complement: payload.delivery.complement,
              district: payload.delivery.district,
              city: payload.delivery.city,
              state: payload.delivery.state,
              isDefault: true,
            });
          const origin = new URL(request.url).origin;
          const addressLine2 = [payload.delivery.complement, payload.delivery.district]
            .filter(Boolean)
            .join(" · ");

          await createPendingOrder({
            id: orderId,
            customerUserId: customerSession?.userId,
            payload,
            lines,
            summary,
          });
          pendingOrderId = orderId;

          const customer = await stripe.customers.create(
            {
              name: payload.customer.name,
              email: payload.customer.email,
              phone: payload.customer.phone,
              address:
                payload.delivery.fulfillmentType === "delivery"
                  ? {
                      line1: `${payload.delivery.street}, ${payload.delivery.number}`,
                      line2: addressLine2 || undefined,
                      city: payload.delivery.city,
                      state: payload.delivery.state,
                      postal_code: payload.delivery.cep,
                      country: "BR",
                    }
                  : undefined,
              metadata: { order_id: orderId },
            },
            { idempotencyKey: `${orderId}:customer` },
          );

          let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
          if (summary.coupon && summary.discountCents > 0) {
            const stripeCoupon = await stripe.coupons.create(
              {
                duration: "once",
                name: `agô · ${summary.coupon}`,
                amount_off: summary.discountCents,
                currency: "brl",
                metadata: { internal_coupon: summary.coupon, order_id: orderId },
              },
              { idempotencyKey: `${orderId}:coupon` },
            );
            discounts = [{ coupon: stripeCoupon.id }];
          }

          const shippingOption: Stripe.Checkout.SessionCreateParams.ShippingOption = {
            shipping_rate_data: {
              type: "fixed_amount",
              fixed_amount: { amount: summary.shippingCents, currency: "brl" },
              display_name: summary.shippingCents === 0 ? "Entrega grátis" : "Entrega agendada",
            },
          };
          const session = await stripe.checkout.sessions.create(
            {
              mode: "payment",
              locale: "pt-BR",
              customer: customer.id,
              client_reference_id: orderId,
              line_items: lines.map((line) => ({
                quantity: line.qty,
                price_data: {
                  currency: "brl",
                  unit_amount: Math.round(line.unitPrice * 100),
                  product_data: {
                    name: [line.name, line.variantName].filter(Boolean).join(" · "),
                    description:
                      (line.components?.length
                        ? line.components.map((item) => `${item.qty}x ${item.name}`).join(", ")
                        : line.description
                      ).slice(0, 240) || undefined,
                    images: line.image.startsWith("https://") ? [line.image] : undefined,
                    metadata: {
                      product_id: line.productId,
                      variant_id: line.variantId,
                      sku: line.sku ?? "",
                    },
                  },
                },
              })),
              discounts,
              shipping_options:
                payload.delivery.fulfillmentType === "delivery" ? [shippingOption] : undefined,
              shipping_address_collection:
                payload.delivery.fulfillmentType === "delivery"
                  ? { allowed_countries: ["BR"] }
                  : undefined,
              customer_update:
                payload.delivery.fulfillmentType === "delivery"
                  ? { address: "auto", name: "auto", shipping: "auto" }
                  : { name: "auto" },
              billing_address_collection: "required",
              submit_type: "pay",
              success_url: `${origin}/pedido/confirmado?session_id={CHECKOUT_SESSION_ID}`,
              cancel_url: `${origin}/checkout?pagamento=cancelado`,
              branding_settings: {
                background_color: "#FFF6E6",
                button_color: "#F5A623",
                border_style: "rounded",
                display_name: "agô",
                font_family: "inter",
              },
              custom_text: {
                submit: {
                  message: "Pagamento seguro. Seus dados financeiros são processados pela Stripe.",
                },
              },
              metadata: {
                order_id: orderId,
                coupon: summary.coupon ?? "",
                delivery_cep: payload.delivery.cep.replace(/\D/g, ""),
                delivery_notes: payload.delivery.notes.slice(0, 200),
                fulfillment_type: payload.delivery.fulfillmentType,
                scheduled_date: payload.delivery.scheduledDate,
                delivery_window: payload.delivery.deliveryWindow,
              },
              payment_intent_data: { metadata: { order_id: orderId, source: "ago_store" } },
            },
            { idempotencyKey: `${orderId}:session` },
          );

          if (!session.url) throw new Error("A Stripe não retornou a página de pagamento.");
          await attachStripeSession(orderId, session.id);
          return Response.json({ url: session.url, orderId });
        } catch (error) {
          // Sem página de pagamento não há pedido: devolve estoque e cupom na hora.
          if (pendingOrderId)
            await cancelUnpaidOrder(pendingOrderId, {
              note: "Não foi possível abrir o pagamento",
              paymentStatus: "failed",
            }).catch((reason) => console.error("ago.checkout.rollback_failed", reason));
          if (error instanceof CheckoutError || error instanceof StockError) {
            const code = error instanceof StockError ? "cart_changed" : error.code;
            return Response.json(
              { error: error.message, code },
              { status: code === "invalid" ? 400 : 409 },
            );
          }
          const message = error instanceof Error ? error.message : "";
          if (message.includes("STRIPE_SECRET_KEY"))
            return Response.json(
              { error: "O pagamento ainda não foi configurado neste ambiente." },
              { status: 503 },
            );
          if (error instanceof FulfillmentError)
            return Response.json({ error: message, code: "schedule" }, { status: 409 });
          console.error("ago.checkout.failed", error);
          return Response.json(
            { error: "Não foi possível abrir o pagamento. Tente novamente." },
            { status: 502 },
          );
        }
      },
    },
  },
});
