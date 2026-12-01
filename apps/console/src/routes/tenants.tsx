import type { Tenant } from "@parvis/platform/tenant";
import {
  ParvisBadge,
  ParvisButton,
  ParvisCard,
  ParvisSearchField,
  ParvisSectionHeader,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@parvis/ui";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as React from "react";
import { loadConsoleOverview } from "../lib/console-server.ts";

const fetchTenants = createServerFn({ method: "GET" }).handler(async () => {
  const { overview } = await loadConsoleOverview();
  return overview.tenants;
});

export const Route = createFileRoute("/tenants")({
  loader: () => fetchTenants(),
  component: ConsoleTenantsPage,
});

function ConsoleTenantsPage() {
  const tenants = Route.useLoaderData();
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q === "") {
      return tenants;
    }
    return tenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.dioceseName ?? "").toLowerCase().includes(q),
    );
  }, [query, tenants]);

  const pastorates = filtered.filter((t) => t.kind === "pastorate");

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parishes & Pastorates"
        description="Every tenant runs on its own isolated Turso libSQL database and R2 media prefix."
        action={<ParvisButton>Provision Tenant</ParvisButton>}
      />

      <Tabs defaultValue="all" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList className="inline-flex rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] p-1">
            <TabsTab
              value="all"
              className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] cursor-pointer"
            >
              All Tenants ({filtered.length})
            </TabsTab>
            <TabsTab
              value="pastorates"
              className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] cursor-pointer"
            >
              Multi-Church Pastorates ({pastorates.length})
            </TabsTab>
          </TabsList>

          <ParvisSearchField
            placeholder="Filter by parish, slug, or diocese..."
            onQueryChange={setQuery}
            className="w-full sm:w-72"
          />
        </div>

        <TabsPanel value="all">
          <TenantList rows={filtered} />
        </TabsPanel>

        <TabsPanel value="pastorates">
          <TenantList rows={pastorates} />
        </TabsPanel>
      </Tabs>
    </div>
  );
}

function TenantList({ rows }: { readonly rows: ReadonlyArray<Tenant> }) {
  return (
    <div className="space-y-3">
      {rows.map((tenant) => (
        <ParvisCard key={tenant.id} className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                {tenant.name}
              </h2>
              <ParvisBadge tone={tenant.kind === "pastorate" ? "violet" : "neutral"}>
                {tenant.kind}
              </ParvisBadge>
              <ParvisBadge tone="green">{tenant.status}</ParvisBadge>
            </div>
            <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
              {tenant.dioceseName ?? "Independent"} · Slug: {tenant.slug} · Schema v
              {tenant.coreSchemaVersion}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[var(--parvis-ink-subtle)]">
              {tenant.tursoUrl} · R2: {tenant.r2Prefix}
            </p>
          </div>
          <ParvisBadge>{tenant.plan.replace("_", " ")}</ParvisBadge>
        </ParvisCard>
      ))}
    </div>
  );
}
