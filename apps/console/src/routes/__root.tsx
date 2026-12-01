import { HeadContent, Link, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import type * as React from "react";
import appCss from "../styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Parvis Console · Multi-Parish & Diocesan Platform" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: ConsoleLayout,
});

const navItems = [
  { to: "/", label: "Fleet Overview" },
  { to: "/tenants", label: "Parishes & Pastorates" },
  { to: "/domains", label: "Domains & Routing" },
] as const;

function ConsoleLayout() {
  return (
    <ConsoleDocument>
      <div className="min-h-screen flex flex-col md:flex-row">
        <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[var(--parvis-border)] bg-[var(--parvis-surface)] p-5 flex flex-col justify-between">
          <div>
            <Link to="/" className="block">
              <p className="font-[family-name:var(--parvis-font-serif)] text-xl font-semibold tracking-tight text-[var(--parvis-ink)]">
                Parvis Console
              </p>
              <p className="text-xs text-[var(--parvis-ink-subtle)]">
                Multi-Parish &amp; Diocesan Host
              </p>
            </Link>

            <nav aria-label="Console navigation" className="mt-6 space-y-1">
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

          <div className="mt-8 border-t border-[var(--parvis-border)] pt-4 space-y-1 text-xs text-[var(--parvis-ink-subtle)]">
            <p className="font-medium text-[var(--parvis-ink-muted)]">Open-source MIT Console</p>
            <p>Powers parvis.church &amp; self-hosted dioceses via Turso + Cloudflare.</p>
          </div>
        </aside>

        <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-5xl">
          <Outlet />
        </main>
      </div>
    </ConsoleDocument>
  );
}

function ConsoleDocument({ children }: { children: React.ReactNode }) {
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
