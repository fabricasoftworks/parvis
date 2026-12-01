import { createFileRoute } from "@tanstack/react-router";
import { createAdminAuthForRequest } from "../../../lib/parish-server.ts";

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await createAdminAuthForRequest(request);
        return auth.handler(request);
      },
      POST: async ({ request }) => {
        const auth = await createAdminAuthForRequest(request);
        return auth.handler(request);
      },
    },
  },
});
