import { ParvisButton, ParvisCard } from "@parvis/ui";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as React from "react";
import { getAdminSessionStatus } from "../lib/parish-server.ts";

const fetchSetupState = createServerFn({ method: "GET" }).handler(async () => {
  return getAdminSessionStatus();
});

export const Route = createFileRoute("/setup")({
  beforeLoad: async () => {
    const status = await fetchSetupState();
    if (status.user !== null) {
      redirect({ to: "/", throw: true });
    }
    if (status.hasAnyUsers) {
      redirect({ to: "/login", throw: true });
    }
  },
  component: FirstRunSetupPage,
});

function FirstRunSetupPage() {
  const router = useRouter();
  const navigate = useNavigate();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSetup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
        }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const msg =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : `Setup failed (${response.status})`;
        throw new Error(msg);
      }
      await router.invalidate();
      await navigate({ to: "/" });
    } catch (error_) {
      setError(
        error_ instanceof Error ? error_.message : "Could not complete initial parish setup.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <ParvisCard className="p-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--parvis-accent)]">
          First-Run Parish Setup
        </p>
        <h1 className="mt-1 font-[family-name:var(--parvis-font-serif)] text-2xl font-semibold">
          Create Parish Administrator
        </h1>
        <p className="mt-1 text-sm text-[var(--parvis-ink-muted)]">
          This one-time setup creates the first <code className="font-mono">parish_admin</code>{" "}
          account for your Parvis CMS instance. Once created, additional staff can sign in via magic
          link or password.
        </p>

        <form
          onSubmit={(e) => {
            void handleSetup(e);
          }}
          className="mt-6 space-y-4"
        >
          <div>
            <label
              htmlFor="setup-name"
              className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
            >
              Full Name
            </label>
            <input
              id="setup-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Fr. Thomas Aquinas"
              className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setup-email"
              className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
            >
              Parish Email
            </label>
            <input
              id="setup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pastor@stjosephparish.org"
              className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setup-password"
              className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
            >
              Password (at least 8 characters)
            </label>
            <input
              id="setup-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
            />
          </div>

          <ParvisButton type="submit" disabled={busy} className="w-full">
            {busy ? "Creating Parish Admin..." : "Create Admin & Enter Parvis"}
          </ParvisButton>
        </form>

        {error !== null && (
          <p className="mt-4 rounded-[var(--parvis-radius-sm)] bg-[var(--parvis-liturgy-red-soft)] px-3 py-2 text-xs text-[var(--parvis-liturgy-red)]">
            {error}
          </p>
        )}
      </ParvisCard>
    </div>
  );
}
