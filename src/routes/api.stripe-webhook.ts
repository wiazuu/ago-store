import { createFileRoute } from "@tanstack/react-router";
import Stripe from "stripe";
import { getStripe, getStripeWebhookSecret } from "@/lib/stripe.server";
import {
  applyStripeEvent,
  applyStripeInvoiceEvent,
  applyStripeRefundEvent,
  applyStripeSessionExpired,
  applyStripeSubscriptionEvent,
} from "@/lib/orders.server";

export const Route = createFileRoute("/api/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const signature = request.headers.get("stripe-signature");
        if (!signature) return new Response("Assinatura ausente.", { status: 400 });

        const stripe = getStripe();
        let event: Stripe.Event;
        try {
          event = await stripe.webhooks.constructEventAsync(
            await request.text(),
            signature,
            getStripeWebhookSecret(),
            undefined,
            Stripe.createSubtleCryptoProvider(),
          );
        } catch {
          return new Response("Assinatura inválida.", { status: 400 });
        }

        try {
          if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
          ) {
            const session = event.data.object;
            await applyStripeEvent({
              id: event.id,
              type: event.type,
              sessionId: session.id,
              orderId: session.client_reference_id,
              paymentStatus: session.payment_status,
              subscriptionId:
                typeof session.subscription === "string"
                  ? session.subscription
                  : session.subscription?.id || null,
            });
            console.info("ago.checkout.paid", {
              eventId: event.id,
              sessionId: session.id,
              orderId: session.client_reference_id,
              paymentStatus: session.payment_status,
              amountTotal: session.amount_total,
            });
          }

          if (
            event.type === "customer.subscription.updated" ||
            event.type === "customer.subscription.deleted"
          ) {
            const subscription = event.data.object;
            await applyStripeSubscriptionEvent({
              id: event.id,
              type: event.type,
              subscriptionId: subscription.id,
              // Na Stripe, pausada ou com fim marcado ainda aparece como "active".
              status:
                subscription.status !== "active"
                  ? subscription.status
                  : subscription.cancel_at_period_end || subscription.cancel_at
                    ? "ending"
                    : subscription.pause_collection
                      ? "paused"
                      : "active",
            });
          }

          if (event.type === "invoice.upcoming" || event.type === "invoice.payment_failed") {
            const invoice = event.data.object as Stripe.Invoice & {
              subscription?: string | { id: string } | null;
              parent?: {
                subscription_details?: { subscription?: string | { id: string } | null } | null;
              } | null;
            };
            const reference =
              invoice.subscription || invoice.parent?.subscription_details?.subscription || null;
            await applyStripeInvoiceEvent({
              id: event.id,
              type: event.type,
              subscriptionId: typeof reference === "string" ? reference : reference?.id || null,
            });
          }

          if (event.type === "checkout.session.async_payment_failed") {
            await applyStripeEvent({
              id: event.id,
              type: event.type,
              sessionId: event.data.object.id,
              orderId: event.data.object.client_reference_id,
              paymentStatus: event.data.object.payment_status,
            });
            console.warn("ago.checkout.payment_failed", {
              eventId: event.id,
              sessionId: event.data.object.id,
              orderId: event.data.object.client_reference_id,
            });
          }

          if (event.type === "checkout.session.expired")
            await applyStripeSessionExpired({
              id: event.id,
              orderId: event.data.object.client_reference_id,
            });

          if (event.type === "refund.created" || event.type === "refund.updated") {
            const refund = event.data.object;
            let orderId = refund.metadata?.order_id || null;
            const paymentIntentId =
              typeof refund.payment_intent === "string"
                ? refund.payment_intent
                : refund.payment_intent?.id;
            if (!orderId && paymentIntentId) {
              const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
              orderId = paymentIntent.metadata?.order_id || null;
            }
            await applyStripeRefundEvent({
              id: event.id,
              type: event.type,
              orderId,
              refundStatus: refund.status,
              refundedCents: refund.amount,
            });
          }

          if (event.type === "charge.refunded") {
            const charge = event.data.object;
            let orderId = charge.metadata?.order_id || null;
            const paymentIntentId =
              typeof charge.payment_intent === "string"
                ? charge.payment_intent
                : charge.payment_intent?.id;
            if (!orderId && paymentIntentId) {
              const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
              orderId = paymentIntent.metadata?.order_id || null;
            }
            await applyStripeRefundEvent({
              id: event.id,
              type: event.type,
              orderId,
              refundStatus: "succeeded",
              refundedCents: charge.amount_refunded,
            });
          }

          return Response.json({ received: true });
        } catch (error) {
          // Resposta de erro faz a Stripe reenviar o evento mais tarde.
          console.error("ago.stripe.webhook_failed", {
            eventId: event.id,
            type: event.type,
            error,
          });
          return new Response("Falha ao processar o evento.", { status: 500 });
        }
      },
    },
  },
});
