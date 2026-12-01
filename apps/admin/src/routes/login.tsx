import { ParvisButton, ParvisCard, Tabs, TabsList, TabsPanel, TabsTab } from "@parvis/ui";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import * as React from "react";
import { authClient } from "../lib/auth-client.ts";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const router = useRouter();
  const navigate = useNavigate();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    const res = await authClient.signIn.magicLink({
      email,
      callbackURL: "/",
    });
    if (res.error) {
      setError(res.error.message ?? "Could not send magic link.");
      return;
    }
    setStatus("Sign-in link sent! Check your parish inbox (or server logs in local dev).");
  }

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    const res = await authClient.signIn.email({
      email,
      password,
      callbackURL: "/",
    });
    if (res.error) {
      setError(res.error.message ?? "Invalid email or password.");
      return;
    }
    setStatus("Signed in! Redirecting...");
    await router.invalidate();
    await navigate({ to: "/" });
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <ParvisCard className="p-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--parvis-accent)]">
          Parvis CMS
        </p>
        <h1 className="mt-1 font-[family-name:var(--parvis-font-serif)] text-2xl font-semibold">
          Parish Staff Sign In
        </h1>
        <p className="mt-1 text-sm text-[var(--parvis-ink-muted)]">
          Use a one-click email magic link or your parish password.
        </p>

        <Tabs defaultValue="magic" className="mt-6">
          <TabsList className="grid grid-cols-2 rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] p-1">
            <TabsTab
              value="magic"
              className="rounded py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] cursor-pointer"
            >
              Magic Link
            </TabsTab>
            <TabsTab
              value="password"
              className="rounded py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] cursor-pointer"
            >
              Password
            </TabsTab>
          </TabsList>

          <TabsPanel value="magic" className="mt-5">
            <form
              onSubmit={(e) => {
                void handleMagicLink(e);
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="magic-email"
                  className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
                >
                  Parish Email
                </label>
                <input
                  id="magic-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="office@stjosephparish.org"
                  className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
                />
              </div>
              <ParvisButton type="submit" className="w-full">
                Send Sign-In Link
              </ParvisButton>
            </form>
          </TabsPanel>

          <TabsPanel value="password" className="mt-5">
            <form
              onSubmit={(e) => {
                void handlePasswordSignIn(e);
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="pw-email"
                  className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
                >
                  Parish Email
                </label>
                <input
                  id="pw-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="office@stjosephparish.org"
                  className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="pw-password"
                  className="block text-xs font-medium text-[var(--parvis-ink-muted)]"
                >
                  Password
                </label>
                <input
                  id="pw-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm focus:border-[var(--parvis-accent)] focus:outline-none"
                />
              </div>
              <ParvisButton type="submit" className="w-full">
                Sign In with Password
              </ParvisButton>
            </form>
          </TabsPanel>
        </Tabs>

        {status !== null && (
          <p className="mt-4 rounded-[var(--parvis-radius-sm)] bg-[var(--parvis-liturgy-green-soft)] px-3 py-2 text-xs text-[var(--parvis-liturgy-green)]">
            {status}
          </p>
        )}
        {error !== null && (
          <p className="mt-4 rounded-[var(--parvis-radius-sm)] bg-[var(--parvis-liturgy-red-soft)] px-3 py-2 text-xs text-[var(--parvis-liturgy-red)]">
            {error}
          </p>
        )}
      </ParvisCard>
    </div>
  );
}
