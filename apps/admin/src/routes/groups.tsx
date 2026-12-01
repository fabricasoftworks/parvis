import {
  ParvisBadge,
  ParvisButton,
  ParvisCard,
  ParvisSectionHeader,
  Switch,
  SwitchThumb,
} from "@parvis/ui";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as React from "react";
import { loadAdminParishOverview } from "../lib/parish-server.ts";

const fetchGroups = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return snapshot.groups;
});

export const Route = createFileRoute("/groups")({
  loader: () => fetchGroups(),
  component: GroupsAdminPage,
});

function GroupsAdminPage() {
  const initialGroups = Route.useLoaderData();
  const [subsiteState, setSubsiteState] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(initialGroups.map((g) => [g.id, g.subsiteEnabled])),
  );

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parish Groups & Ministries"
        description="Enable dedicated sub-site hubs (/groups/:slug) and delegate editing permissions to ministry leaders."
        action={<ParvisButton>Add Ministry Group</ParvisButton>}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {initialGroups.map((group) => {
          const enabled = subsiteState[group.id] ?? false;
          return (
            <ParvisCard key={group.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                    {group.name}
                  </h2>
                  <ParvisBadge>{group.category.replace("_", " ")}</ParvisBadge>
                </div>
                <p className="mt-1 text-xs text-[var(--parvis-ink-subtle)]">/groups/{group.slug}</p>
                {group.summary && (
                  <p className="mt-2 text-sm text-[var(--parvis-ink-muted)]">{group.summary}</p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[var(--parvis-border)] pt-3">
                <span className="text-xs font-medium text-[var(--parvis-ink-muted)]">
                  Dedicated Sub-site Hub
                </span>
                <Switch
                  checked={enabled}
                  onCheckedChange={(checked) =>
                    setSubsiteState((prev) => ({
                      ...prev,
                      [group.id]: checked,
                    }))
                  }
                  aria-label={`Toggle sub-site for ${group.name}`}
                  className="inline-flex h-6 w-11 items-center rounded-full border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface-subtle)] p-0.5 transition-colors data-[checked]:bg-[var(--parvis-accent)] cursor-pointer"
                >
                  <SwitchThumb className="block h-5 w-5 rounded-full bg-white shadow-xs transition-transform data-[checked]:translate-x-5" />
                </Switch>
              </div>
            </ParvisCard>
          );
        })}
      </div>
    </div>
  );
}
