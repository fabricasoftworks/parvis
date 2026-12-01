import { IDSchema } from "@parvis/core/drizzle";
import * as Group from "@parvis/core/group";
import { groupCategoryValues } from "@parvis/core/group";
import type { GroupCategory } from "@parvis/core/group";
import {
  ParvisBadge,
  ParvisButton,
  ParvisCard,
  ParvisSectionHeader,
  Switch,
  SwitchThumb,
} from "@parvis/ui";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import * as React from "react";
import { loadAdminParishOverview, runAdminEffect } from "../lib/parish-server.ts";

const GroupIdInput = Schema.Struct({ id: IDSchema("group") });
const ToggleSubsiteInput = Schema.Struct({
  id: IDSchema("group"),
  enabled: Schema.Boolean,
});

const fetchGroups = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return snapshot.groups;
});

const createGroupFn = createServerFn({ method: "POST" })
  .validator((data: Group.CreateGroupInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Group.CreateGroupInput)(data);
    const { data: created } = await runAdminEffect(Group.create(validated));
    return created;
  });

const toggleGroupSubsiteFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string; readonly enabled: boolean }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(ToggleSubsiteInput)(data);
    const { data: updatedId } = await runAdminEffect(
      Group.setSubsiteEnabled(validated.id, validated.enabled),
    );
    return { updatedId, enabled: validated.enabled };
  });

const deleteGroupFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(GroupIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Group.softDelete(validated.id));
    return { deletedId };
  });

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

export const Route = createFileRoute("/groups")({
  loader: () => fetchGroups(),
  component: GroupsAdminPage,
});

function GroupsAdminPage() {
  const groups = Route.useLoaderData();
  const router = useRouter();
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [subsiteOverrides, setSubsiteOverrides] = React.useState<Record<string, boolean>>({});

  // Create group form fields
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [slugEdited, setSlugEdited] = React.useState(false);
  const [category, setCategory] = React.useState<GroupCategory>("fellowship");
  const [summary, setSummary] = React.useState("");
  const [meetingSchedule, setMeetingSchedule] = React.useState("");
  const [subsiteEnabled, setSubsiteEnabled] = React.useState(true);

  async function handleCreateGroup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const resolvedSlug = slug.trim() !== "" ? slug.trim() : slugify(name);
    if (resolvedSlug === "") {
      setErrorMessage("Please enter a valid group name or URL slug.");
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createGroupFn({
        data: {
          name: name.trim(),
          slug: resolvedSlug,
          category,
          summary: summary.trim() !== "" ? summary.trim() : null,
          meetingSchedule: meetingSchedule.trim() !== "" ? meetingSchedule.trim() : null,
          subsiteEnabled,
        },
      });
      setStatusMessage(`Created ministry group "${name.trim()}" (/groups/${resolvedSlug}).`);
      setName("");
      setSlug("");
      setSlugEdited(false);
      setSummary("");
      setMeetingSchedule("");
      setShowCreateForm(false);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to create ministry group.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSubsite(groupId: string, groupName: string, checked: boolean) {
    setSubsiteOverrides((prev) => ({ ...prev, [groupId]: checked }));
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await toggleGroupSubsiteFn({ data: { id: groupId, enabled: checked } });
      setStatusMessage(
        `${checked ? "Enabled" : "Disabled"} dedicated sub-site hub for "${groupName}".`,
      );
      await router.invalidate();
    } catch (error) {
      setSubsiteOverrides((prev) => ({ ...prev, [groupId]: !checked }));
      setErrorMessage(error instanceof Error ? error.message : "Failed to update sub-site toggle.");
    }
  }

  async function handleArchiveGroup(groupId: string, groupName: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteGroupFn({ data: { id: groupId } });
      setStatusMessage(`Archived ministry group "${groupName}".`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive ministry group.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parish Groups & Ministries"
        description="Enable dedicated sub-site hubs (/groups/:slug) and delegate editing permissions to ministry leaders."
        action={
          <ParvisButton onClick={() => setShowCreateForm((prev) => !prev)}>
            {showCreateForm ? "Close Form" : "Add Ministry Group"}
          </ParvisButton>
        }
      />

      {statusMessage !== null && (
        <div className="rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] px-4 py-2.5 text-sm text-[var(--parvis-ink)]">
          {statusMessage}
        </div>
      )}

      {errorMessage !== null && (
        <div className="rounded-[var(--parvis-radius-sm)] border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {errorMessage}
        </div>
      )}

      {showCreateForm && (
        <ParvisCard>
          <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
            Add Parish Group or Ministry
          </h2>
          <form
            onSubmit={(e) => {
              void handleCreateGroup(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Group Name
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugEdited) {
                    setSlug(slugify(next));
                  }
                }}
                placeholder="St. Vincent de Paul Society"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Sub-site URL Slug (/groups/...)
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="st-vincent-de-paul"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 font-mono text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Category
              <select
                value={category}
                onChange={(e) => {
                  const found = groupCategoryValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setCategory(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {groupCategoryValues.map((c) => (
                  <option key={c} value={c}>
                    {c.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Meeting Schedule (optional)
              <input
                type="text"
                value={meetingSchedule}
                onChange={(e) => setMeetingSchedule(e.target.value)}
                placeholder="2nd & 4th Tuesdays at 7:00 PM in Parish Hall"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              Summary (optional)
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Brief overview of this ministry's mission and how parishioners can join."
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <div className="flex items-center justify-between sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm text-[var(--parvis-ink)]">
                <input
                  type="checkbox"
                  checked={subsiteEnabled}
                  onChange={(e) => setSubsiteEnabled(e.target.checked)}
                />
                Enable dedicated sub-site hub immediately
              </label>

              <div className="flex items-center gap-2">
                <ParvisButton
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </ParvisButton>
                <ParvisButton type="submit" disabled={busy}>
                  {busy ? "Creating..." : "Create Group"}
                </ParvisButton>
              </div>
            </div>
          </form>
        </ParvisCard>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((group) => {
          const enabled = subsiteOverrides[group.id] ?? group.subsiteEnabled;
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
                {group.meetingSchedule && (
                  <p className="mt-2 text-xs text-[var(--parvis-ink-subtle)]">
                    Meets: {group.meetingSchedule}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--parvis-border)] pt-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[var(--parvis-ink-muted)]">
                    Sub-site Hub
                  </span>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(checked) => {
                      void handleToggleSubsite(group.id, group.name, checked);
                    }}
                    aria-label={`Toggle sub-site for ${group.name}`}
                    className="inline-flex h-6 w-11 items-center rounded-full border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface-subtle)] p-0.5 transition-colors data-[checked]:bg-[var(--parvis-accent)] cursor-pointer"
                  >
                    <SwitchThumb className="block h-5 w-5 rounded-full bg-white shadow-xs transition-transform data-[checked]:translate-x-5" />
                  </Switch>
                </div>
                <ParvisButton
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    void handleArchiveGroup(group.id, group.name);
                  }}
                >
                  Archive
                </ParvisButton>
              </div>
            </ParvisCard>
          );
        })}
      </div>
    </div>
  );
}
