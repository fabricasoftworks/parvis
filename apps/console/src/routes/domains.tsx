import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { loadConsoleOverview } from "../lib/console-server.ts";

const fetchDomains = createServerFn({ method: "GET" }).handler(async () => {
  const { overview } = await loadConsoleOverview();
  return overview.domains;
});

export const Route = createFileRoute("/domains")({
  loader: () => fetchDomains(),
  component: ConsoleDomainsPage,
});

function ConsoleDomainsPage() {
  const domains = Route.useLoaderData();

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Custom Domains & Shared Routing"
        description="Cloudflare for SaaS custom hostnames and shared diocesan path-prefix routes synced to Edge KV."
        action={<ParvisButton>Add Custom Domain</ParvisButton>}
      />

      <ParvisCard className="p-0 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] text-xs uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            <tr>
              <th className="px-4 py-3">Route</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">SSL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--parvis-border)]">
            {domains.map((domain) => (
              <tr key={domain.id} className="hover:bg-[var(--parvis-bg)]">
                <td className="px-4 py-3 font-mono text-xs font-semibold">
                  {domain.hostname}
                  {domain.pathPrefix ?? ""}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--parvis-ink-muted)]">
                  {domain.pathPrefix !== null ? "Shared Domain Path" : "Custom Hostname"}
                </td>
                <td className="px-4 py-3">
                  <ParvisBadge tone={domain.verificationStatus === "verified" ? "green" : "white"}>
                    {domain.verificationStatus}
                  </ParvisBadge>
                </td>
                <td className="px-4 py-3">
                  <ParvisBadge tone={domain.sslStatus === "verified" ? "green" : "white"}>
                    {domain.sslStatus}
                  </ParvisBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ParvisCard>
    </div>
  );
}
