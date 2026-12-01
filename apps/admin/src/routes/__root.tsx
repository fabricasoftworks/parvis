import { ParvisBadge, ParvisButton } from "@parvis/ui";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  redirect,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type * as React from "react";
import { authClient } from "../lib/auth-client.ts";
import { getAdminSessionStatus } from "../lib/parish-server.ts";
import appCss from "../styles/app.css?url";

const fetchRootSession = createServerFn({ method: "GET" }).handler(async () => {
  return getAdminSessionStatus();
});

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    const session = await fetchRootSession();
    const isAuthPage = location.pathname === "/login" || location.pathname === "/setup";

    if (!session.hasAnyUsers && location.pathname !== "/setup") {
      redirect({ to: "/setup", throw: true });
    }
    if (session.hasAnyUsers && session.user === null && !isAuthPage) {
      redirect({ to: "/login", throw: true });
    }

    return { session };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Parvis CMS · Parish Administration" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: RootLayout,
});

const navItems = [
  { to: "/", label: "Overview" },
  { to: "/schedules", label: "Mass & Confession" },
  { to: "/bulletins", label: "Bulletins" },
  { to: "/announcements", label: "Announcements" },
  { to: "/pages", label: "Pages" },
  { to: "/groups", label: "Groups & Ministries" },
  { to: "/settings", label: "Parish & Churches" },
] as const;

function RootLayout() {
  const { session } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate();

  async function handleSignOut() {
    await authClient.signOut();
    await router.invalidate();
    await navigate({ to: "/login" });
  }

  return (
    <RootDocument>
      <div className="min-h-screen flex flex-col md:flex-row">
        <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[var(--parvis-border)] bg-[var(--parvis-surface)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <Link to="/" className="block">
                <p className="font-[family-name:var(--parvis-font-serif)] text-xl font-semibold tracking-tight text-[var(--parvis-ink)]">
                  Parvis CMS
                </p>
                <p className="text-xs text-[var(--parvis-ink-subtle)]">Parish Administration</p>
              </Link>
            </div>

            <nav aria-label="Admin navigation" className="mt-6 space-y-1">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: item.to === "/" }}
                  className="block rounded-[var(--parvis-radius-sm)] px-3 py-2 text-sm font-medium text-[var(--parvis-ink-muted)] hover:bg-[var(--parvis-surface-subtle)] hover:text-[var(--parvis-ink)] transition-colors"
                  activeProps={{
                    className:
                      "block rounded-[var(--parvis-radius-sm)] px-3 py-2 text-sm font-semibold bg-[var(--parvis-accent-soft)] text-[var(--parvis-accent)]",
                  }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="mt-8 border-t border-[var(--parvis-border)] pt-4 space-y-3 text-xs text-[var(--parvis-ink-subtle)]">
            {session.user !== null ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold text-[var(--parvis-ink)]">
                    {session.user.name}
                  </p>
                  <ParvisBadge tone={session.authBypassed ? "violet" : "green"}>
                    {session.user.role.replace("_", " ")}
                  </ParvisBadge>
                </div>
                <p className="truncate text-[var(--parvis-ink-muted)]">{session.user.email}</p>
                {!session.authBypassed && (
                  <ParvisButton
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      void handleSignOut();
                    }}
                  >
                    Sign Out
                  </ParvisButton>
                )}
              </div>
            ) : !session.hasAnyUsers ? (
              <Link
                to="/setup"
                className="block font-medium text-[var(--parvis-accent)] hover:underline"
              >
                Complete First-Run Setup →
              </Link>
            ) : (
              <Link
                to="/login"
                className="block font-medium text-[var(--parvis-accent)] hover:underline"
              >
                Sign in (Magic Link / Password)
              </Link>
            )}
            <p>Open-source parish CMS · D1 &amp; Turso ready</p>
          </div>
        </aside>

        <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-5xl">
          <Outlet />
        </main>
      </div>
    </RootDocument>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
