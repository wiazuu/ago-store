import { createFileRoute } from "@tanstack/react-router";
import { listFulfillmentDays } from "@/lib/fulfillment.server";

/** Agenda pública do checkout. A edição fica no painel, em /api/admin (calendar.save). */
export const Route = createFileRoute("/api/delivery-calendar")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          {
            days: (await listFulfillmentDays()).map(
              ({ day, deliveryEnabled, pickupEnabled, note }) => ({
                day,
                deliveryEnabled,
                pickupEnabled,
                note,
              }),
            ),
          },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
