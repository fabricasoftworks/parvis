import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { Link, createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { loadConsoleOverview } from "../lib/console-server.ts";

const fetchConsoleOverview = createServerFn({ method: "GET" }).handler(async () => {
  return loadConsoleOverview();
});

export const Route = createFileRoute("/")({
  loader: () => fetchConsoleOverview(),
  component: ConsoleOverviewPage,
});

function ConsoleOverviewPage() {
  const { overview, source } = Route.useLoaderData();
  const activeCount = overview.tenants.filter((t) => t.status === "active").length;
  const pastorateCount = overview.tenants.filter((t) => t.kind === "pastorate").length;
  const verifiedDomains = overview.domains.filter(
    (d) => d.verificationStatus === "verified",
  ).length;

  return (
    <div className="space-y-8">
      <ParvisSectionHeader
        title="Platform Fleet Overview"
        description={`Open-source Parvis hosting console · Registry source: ${source === "d1" ? "Cloudflare D1" : "Demo Fleet"}`}
        action={
          <Link to="/tenants">
            <ParvisButton>Provision Parish / Pastorate</ParvisButton>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Active Tenants
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            {pastorateCount} multi-church pastorate(s)
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Verified Domains
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {verifiedDomains}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            {overview.domains.filter((d) => d.pathPrefix !== null).length} shared-domain path
            route(s)
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Turso Databases
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {overview.tenants.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            1 isolated libSQL DB per tenant
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Core Migrations
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {overview.recentMigrations.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">Latest schema: v0000</p>
        </ParvisCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ParvisCard>
          <div className="flex items-center justify-between border-b border-[var(--parvis-border)] pb-3">
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Hosted Parishes &amp; Pastorates
            </h2>
            <Link to="/tenants">
              <ParvisButton variant="ghost" size="sm">
                View all →
              </ParvisButton>
            </Link>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {overview.tenants.map((tenant) => (
              <li
                key={tenant.id}
                className="flex items-center justify-between gap-3 border-b border-[var(--parvis-border)] pb-3 last:border-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold">{tenant.name}</p>
                  <p className="text-xs text-[var(--parvis-ink-muted)]">
                    {tenant.dioceseName ?? "Independent"} · DB: {tenant.tursoDbName}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <ParvisBadge tone={tenant.kind === "pastorate" ? "violet" : "neutral"}>
                    {tenant.kind}
                  </ParvisBadge>
                  <ParvisBadge tone="green">{tenant.status}</ParvisBadge>
                </div>
              </li>
            ))}
          </ul>
        </ParvisCard>

        <ParvisCard>
          <div className="flex items-center justify-between border-b border-[var(--parvis-border)] pb-3">
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Domain &amp; Path Routing
            </h2>
            <Link to="/domains">
              <ParvisButton variant="ghost" size="sm">
                Manage →
              </ParvisButton>
            </Link>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {overview.domains.map((domain) => (
              <li
                key={domain.id}
                className="flex items-center justify-between gap-3 border-b border-[var(--parvis-border)] pb-3 last:border-0 last:pb-0"
              >
                <div>
                  <p className="font-mono text-xs font-semibold">
                    {domain.hostname}
                    {domain.pathPrefix ?? ""}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--parvis-ink-muted)]">
                    {domain.pathPrefix !== null
                      ? "Shared diocesan domain (path-scoped)"
                      : "Dedicated Cloudflare for SaaS hostname"}
                  </p>
                </div>
                <ParvisBadge tone="green">TLS {domain.sslStatus}</ParvisBadge>
              </li>
            ))}
          </ul>
        </ParvisCard>
      </div>
    </div>
  );
}
