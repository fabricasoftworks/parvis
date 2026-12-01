import * as Bulletin from "@parvis/core/bulletin";
import { createFileRoute } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import { runAdminEffect } from "../../../lib/parish-server.ts";

const MAX_BULLETIN_BYTES = 25 * 1024 * 1024; // 25 MB

export const Route = createFileRoute("/api/bulletins/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const formData = await request.formData();
        const title = formData.get("title");
        const publishedForDate = formData.get("publishedForDate");
        const summary = formData.get("summary");
        const file = formData.get("file");

        if (typeof title !== "string" || title.trim() === "") {
          return Response.json({ error: "Bulletin title is required." }, { status: 400 });
        }
        if (typeof publishedForDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(publishedForDate)) {
          return Response.json(
            { error: "Sunday date must be in YYYY-MM-DD format." },
            { status: 400 },
          );
        }
        if (file === null || typeof file === "string" || file.size === 0) {
          return Response.json({ error: "Please select a PDF file to upload." }, { status: 400 });
        }
        if (file.size > MAX_BULLETIN_BYTES) {
          return Response.json(
            { error: "Bulletin PDF exceeds the 25 MB upload limit." },
            { status: 413 },
          );
        }

        const contentType = file.type !== "" ? file.type : "application/pdf";
        const bytes = new Uint8Array(await file.arrayBuffer());

        const { data: result } = await runAdminEffect(
          Bulletin.uploadBulletin({
            title: title.trim(),
            publishedForDate,
            summary: typeof summary === "string" && summary.trim() !== "" ? summary.trim() : null,
            filename: file.name,
            contentType,
            bytes,
            mediaBaseUrl: "/api/media",
          }).pipe(
            Effect.map((bulletin) => ({ ok: true as const, bulletin })),
            Effect.catchTags({
              "@parvis/core/UnauthorizedError": (err) =>
                Effect.succeed({ ok: false as const, status: 401 as const, error: err.message }),
              "@parvis/core/ForbiddenError": (err) =>
                Effect.succeed({ ok: false as const, status: 403 as const, error: err.reason }),
            }),
          ),
          { request },
        );

        if (!result.ok) {
          return Response.json({ error: result.error }, { status: result.status });
        }

        return Response.json({ bulletin: result.bulletin }, { status: 201 });
      },
    },
  },
});
