import * as Media from "@parvis/core/media";
import { createFileRoute } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { runAdminEffect } from "../../../lib/parish-server.ts";

export const Route = createFileRoute("/api/media/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const pathname = new URL(request.url).pathname;
        const rawKey = pathname.replace(/^\/api\/media\/+/, "");
        const key = decodeURIComponent(rawKey);
        if (key === "" || key.includes("..")) {
          return new Response("Invalid media key", { status: 400 });
        }

        const { data: maybeObj } = await runAdminEffect(
          Effect.gen(function* () {
            const storage = yield* Media.MediaStorage;
            return yield* storage.get(key);
          }),
          { request, actor: { type: "public" } },
        );

        if (Option.isNone(maybeObj)) {
          return new Response("Not found", { status: 404 });
        }

        const obj = maybeObj.value;
        const copy = new Uint8Array(obj.body.byteLength);
        copy.set(obj.body);
        return new Response(copy, {
          status: 200,
          headers: {
            "Content-Type": obj.contentType,
            "Content-Length": String(obj.sizeBytes),
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});
