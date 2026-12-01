import * as Content from "@parvis/core/content";
import { announcementLevelValues } from "@parvis/core/content";
import type { AnnouncementLevel } from "@parvis/core/content";
import { IDSchema } from "@parvis/core/drizzle";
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

const AnnouncementIdInput = Schema.Struct({ id: IDSchema("announcement") });
const TogglePinnedInput = Schema.Struct({
  id: IDSchema("announcement"),
  isPinned: Schema.Boolean,
});

const fetchAnnouncements = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return snapshot.announcements;
});

const createAnnouncementFn = createServerFn({ method: "POST" })
  .validator((data: Content.CreateAnnouncementInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Content.CreateAnnouncementInput)(data);
    const { data: created } = await runAdminEffect(Content.createAnnouncement(validated));
    return created;
  });

const toggleAnnouncementPinnedFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string; readonly isPinned: boolean }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(TogglePinnedInput)(data);
    const { data: updatedId } = await runAdminEffect(
      Content.setAnnouncementPinned(validated.id, validated.isPinned),
    );
    return { updatedId, isPinned: validated.isPinned };
  });

const deleteAnnouncementFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(AnnouncementIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Content.softDeleteAnnouncement(validated.id));
    return { deletedId };
  });

export const Route = createFileRoute("/announcements")({
  loader: () => fetchAnnouncements(),
  component: AnnouncementsAdminPage,
});

function levelBadgeTone(level: AnnouncementLevel): "neutral" | "violet" | "red" {
  if (level === "urgent") {
    return "red";
  }
  if (level === "important") {
    return "violet";
  }
  return "neutral";
}

function AnnouncementsAdminPage() {
  const announcements = Route.useLoaderData();
  const router = useRouter();
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [pinnedOverrides, setPinnedOverrides] = React.useState<Record<string, boolean>>({});

  // Create form fields
  const [level, setLevel] = React.useState<AnnouncementLevel>("info");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [ctaLabel, setCtaLabel] = React.useState("");
  const [ctaUrl, setCtaUrl] = React.useState("");
  const [endsAtIso, setEndsAtIso] = React.useState("");
  const [isPinned, setIsPinned] = React.useState(true);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createAnnouncementFn({
        data: {
          level,
          title: title.trim(),
          body: body.trim(),
          ctaLabel: ctaLabel.trim() !== "" ? ctaLabel.trim() : null,
          ctaUrl: ctaUrl.trim() !== "" ? ctaUrl.trim() : null,
          endsAtIso: endsAtIso.trim() !== "" ? endsAtIso.trim() : null,
          isPinned,
        },
      });
      setStatusMessage(`Published parish announcement "${title.trim()}".`);
      setTitle("");
      setBody("");
      setCtaLabel("");
      setCtaUrl("");
      setEndsAtIso("");
      setShowCreateForm(false);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to publish announcement.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePin(id: string, itemTitle: string, nextPinned: boolean) {
    setPinnedOverrides((prev) => ({ ...prev, [id]: nextPinned }));
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await toggleAnnouncementPinnedFn({ data: { id, isPinned: nextPinned } });
      setStatusMessage(`${nextPinned ? "Pinned" : "Unpinned"} "${itemTitle}" on the homepage.`);
      await router.invalidate();
    } catch (error) {
      setPinnedOverrides((prev) => ({ ...prev, [id]: !nextPinned }));
      setErrorMessage(error instanceof Error ? error.message : "Failed to update pin status.");
    }
  }

  async function handleArchive(id: string, itemTitle: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteAnnouncementFn({ data: { id } });
      setStatusMessage(`Archived announcement "${itemTitle}".`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive announcement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parish Announcements"
        description="Time-bound notices, Holy Day reminders, and urgent weather alerts shown on the parish Site."
        action={
          <ParvisButton onClick={() => setShowCreateForm((prev) => !prev)}>
            {showCreateForm ? "Close Form" : "New Announcement"}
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
            Publish Parish Announcement
          </h2>
          <form
            onSubmit={(e) => {
              void handleCreate(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Title
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Advent Parish Penance Service"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Priority Level
              <select
                value={level}
                onChange={(e) => {
                  const found = announcementLevelValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setLevel(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {announcementLevelValues.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              Message
              <textarea
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Multiple priests will be available for Confession in the main sanctuary starting at 7:00 PM."
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Action Button Label (optional)
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="View Holy Day Schedule"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Action URL (optional)
              <input
                type="text"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="/mass-times"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Expires On (optional)
              <input
                type="date"
                value={endsAtIso}
                onChange={(e) => setEndsAtIso(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <div className="flex items-end justify-between sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm text-[var(--parvis-ink)]">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                Pin to parish homepage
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
                  {busy ? "Publishing..." : "Publish Announcement"}
                </ParvisButton>
              </div>
            </div>
          </form>
        </ParvisCard>
      )}

      <div className="space-y-3">
        {announcements.length === 0 ? (
          <ParvisCard>
            <p className="text-sm text-[var(--parvis-ink-muted)]">
              No active parish announcements. Publish one above to highlight upcoming parish news.
            </p>
          </ParvisCard>
        ) : (
          announcements.map((item) => {
            const pinned = pinnedOverrides[item.id] ?? item.isPinned;
            return (
              <ParvisCard key={item.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                        {item.title}
                      </h2>
                      <ParvisBadge tone={levelBadgeTone(item.level)}>{item.level}</ParvisBadge>
                      {pinned && <ParvisBadge tone="green">Pinned</ParvisBadge>}
                    </div>
                    <p className="mt-1.5 max-w-2xl text-sm text-[var(--parvis-ink-muted)]">
                      {item.body}
                    </p>
                    {item.ctaLabel !== null && item.ctaUrl !== null && (
                      <p className="mt-1.5 text-xs text-[var(--parvis-accent)]">
                        CTA: {item.ctaLabel} → {item.ctaUrl}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--parvis-ink-muted)]">Pin</span>
                      <Switch
                        checked={pinned}
                        onCheckedChange={(checked) => {
                          void handleTogglePin(item.id, item.title, checked);
                        }}
                        aria-label={`Pin announcement ${item.title}`}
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
                        void handleArchive(item.id, item.title);
                      }}
                    >
                      Archive
                    </ParvisButton>
                  </div>
                </div>
              </ParvisCard>
            );
          })
        )}
      </div>
    </div>
  );
}
