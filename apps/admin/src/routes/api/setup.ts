import * as Auth from "@parvis/core/auth";
import { createFileRoute } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { createAdminAuthForRequest, runAdminEffect } from "../../lib/parish-server.ts";

const SetupInputSchema = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(2), Schema.isMaxLength(120)),
  email: Schema.String.check(Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)),
  password: Schema.String.check(Schema.isMinLength(8), Schema.isMaxLength(128)),
});

export const Route = createFileRoute("/api/setup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { data: alreadyInitialized } = await runAdminEffect(Auth.hasAnyUsers, {
          request,
          actor: { type: "system", reason: "auth.first_run_check" },
        });
        if (alreadyInitialized) {
          return Response.json(
            { error: "This parish already has an administrator. Please sign in instead." },
            { status: 409 },
          );
        }

        const body: unknown = await request.json().catch(() => null);
        const parsed = Schema.decodeUnknownOption(SetupInputSchema)(body);
        if (Option.isNone(parsed)) {
          return Response.json(
            {
              error:
                "Please provide your name, a valid parish email, and a password of at least 8 characters.",
            },
            { status: 400 },
          );
        }

        const { name, email, password } = parsed.value;
        const auth = await createAdminAuthForRequest(request);
        const signUpResponse = await auth.api.signUpEmail({
          asResponse: true,
          body: {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          },
        });

        if (!signUpResponse.ok) {
          const errText = await signUpResponse.text();
          return Response.json(
            { error: errText !== "" ? errText : "Failed to create initial administrator account." },
            { status: signUpResponse.status },
          );
        }

        const setCookie = signUpResponse.headers.get("set-cookie");
        const cookiePair = setCookie !== null ? (setCookie.split(";")[0] ?? "") : "";
        const sessionHeaders = new Headers(cookiePair !== "" ? { cookie: cookiePair } : undefined);
        const resolved = await Auth.resolveActorFromSession(auth, sessionHeaders);

        if (resolved.user === null) {
          return Response.json(
            { error: "Account created, but session verification failed. Please sign in." },
            { status: 500 },
          );
        }

        const { data: promoted } = await runAdminEffect(
          Auth.promoteInitialAdmin(resolved.user.id).pipe(
            Effect.map((userId) => ({ ok: true as const, userId })),
            Effect.catchTag("@parvis/core/ForbiddenError", (err) =>
              Effect.succeed({ ok: false as const, error: err.reason }),
            ),
          ),
          { request, actor: { type: "system", reason: "auth.promote_first_admin" } },
        );

        if (!promoted.ok) {
          return Response.json({ error: promoted.error }, { status: 409 });
        }

        const responseHeaders = new Headers({ "Content-Type": "application/json" });
        if (setCookie !== null) {
          responseHeaders.set("Set-Cookie", setCookie);
        }

        return new Response(
          JSON.stringify({
            user: { ...resolved.user, role: "parish_admin" },
          }),
          { status: 201, headers: responseHeaders },
        );
      },
    },
  },
});
