import { IDSchema } from "@parvis/core/drizzle";
import * as Parish from "@parvis/core/parish";
import { clergyCategoryValues } from "@parvis/core/parish";
import type { ClergyCategory } from "@parvis/core/parish";
import {
  ParvisBadge,
  ParvisButton,
  ParvisCard,
  ParvisSectionHeader,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@parvis/ui";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import * as React from "react";
import { loadAdminParishOverview, runAdminEffect } from "../lib/parish-server.ts";

const ChurchIdInput = Schema.Struct({ id: IDSchema("church") });
const StaffIdInput = Schema.Struct({ id: IDSchema("clergyStaff") });

const fetchParishSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return {
    profile: snapshot.profile,
    churches: snapshot.churches,
    clergyStaff: snapshot.clergyStaff,
  };
});

const updateProfileFn = createServerFn({ method: "POST" })
  .validator((data: Parish.UpdateParishProfileInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Parish.UpdateParishProfileInput)(data);
    const { data: updated } = await runAdminEffect(Parish.updateProfile(validated));
    return updated;
  });

const createChurchFn = createServerFn({ method: "POST" })
  .validator((data: Parish.CreateChurchInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Parish.CreateChurchInput)(data);
    const { data: created } = await runAdminEffect(Parish.createChurch(validated));
    return created;
  });

const deleteChurchFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(ChurchIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Parish.softDeleteChurch(validated.id));
    return { deletedId };
  });

const createStaffFn = createServerFn({ method: "POST" })
  .validator((data: Parish.CreateClergyStaffInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Parish.CreateClergyStaffInput)(data);
    const { data: created } = await runAdminEffect(Parish.createClergyStaff(validated));
    return created;
  });

const deleteStaffFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(StaffIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Parish.softDeleteClergyStaff(validated.id));
    return { deletedId };
  });

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

export const Route = createFileRoute("/settings")({
  loader: () => fetchParishSettings(),
  component: ParishSettingsAdminPage,
});

function ParishSettingsAdminPage() {
  const { profile, churches, clergyStaff } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Profile form state
  const [parishName, setParishName] = React.useState(profile.name);
  const [tagline, setTagline] = React.useState(profile.tagline ?? "");
  const [diocese, setDiocese] = React.useState(profile.diocese ?? "");
  const [pastorName, setPastorName] = React.useState(profile.pastorName ?? "");
  const [phone, setPhone] = React.useState(profile.phone ?? "");
  const [email, setEmail] = React.useState(profile.email ?? "");
  const [officeHours, setOfficeHours] = React.useState(profile.officeHours ?? "");
  const [timezone, setTimezone] = React.useState(profile.timezone);
  const [givingUrl, setGivingUrl] = React.useState(profile.links?.givingUrl ?? "");
  const [livestreamUrl, setLivestreamUrl] = React.useState(profile.links?.livestreamUrl ?? "");
  const [liturgicalThemeAuto, setLiturgicalThemeAuto] = React.useState(profile.liturgicalThemeAuto);

  // New church form state
  const [churchName, setChurchName] = React.useState("");
  const [churchSlug, setChurchSlug] = React.useState("");
  const [churchSlugEdited, setChurchSlugEdited] = React.useState(false);
  const [churchShortName, setChurchShortName] = React.useState("");
  const [churchPhone, setChurchPhone] = React.useState("");

  // New clergy/staff form state
  const [staffName, setStaffName] = React.useState("");
  const [staffRoleTitle, setStaffRoleTitle] = React.useState("");
  const [staffCategory, setStaffCategory] = React.useState<ClergyCategory>("clergy");
  const [staffEmail, setStaffEmail] = React.useState("");

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const nextLinks =
        givingUrl.trim() !== "" || livestreamUrl.trim() !== ""
          ? {
              ...(givingUrl.trim() !== "" ? { givingUrl: givingUrl.trim() } : undefined),
              ...(livestreamUrl.trim() !== ""
                ? { livestreamUrl: livestreamUrl.trim() }
                : undefined),
            }
          : null;

      await updateProfileFn({
        data: {
          name: parishName.trim(),
          tagline: tagline.trim() !== "" ? tagline.trim() : null,
          diocese: diocese.trim() !== "" ? diocese.trim() : null,
          pastorName: pastorName.trim() !== "" ? pastorName.trim() : null,
          phone: phone.trim() !== "" ? phone.trim() : null,
          email: email.trim() !== "" ? email.trim() : null,
          officeHours: officeHours.trim() !== "" ? officeHours.trim() : null,
          timezone: timezone.trim() || "America/Chicago",
          links: nextLinks,
          liturgicalThemeAuto,
        },
      });
      setStatusMessage("Saved Parish Profile settings.");
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to save Parish Profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChurch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const resolvedSlug = churchSlug.trim() !== "" ? churchSlug.trim() : slugify(churchName);
    if (resolvedSlug === "") {
      setErrorMessage("Please enter a valid Church name or URL slug.");
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createChurchFn({
        data: {
          name: churchName.trim(),
          slug: resolvedSlug,
          shortName: churchShortName.trim() !== "" ? churchShortName.trim() : null,
          phone: churchPhone.trim() !== "" ? churchPhone.trim() : null,
          sortOrder: churches.length,
        },
      });
      setStatusMessage(`Added Church building "${churchName.trim()}" (/churches/${resolvedSlug}).`);
      setChurchName("");
      setChurchSlug("");
      setChurchSlugEdited(false);
      setChurchShortName("");
      setChurchPhone("");
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to add Church building.");
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveChurch(id: string, name: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteChurchFn({ data: { id } });
      setStatusMessage(`Archived Church "${name}".`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive Church.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createStaffFn({
        data: {
          name: staffName.trim(),
          roleTitle: staffRoleTitle.trim(),
          category: staffCategory,
          email: staffEmail.trim() !== "" ? staffEmail.trim() : null,
          sortOrder: clergyStaff.length,
        },
      });
      setStatusMessage(`Added "${staffName.trim()}" to Clergy & Staff directory.`);
      setStaffName("");
      setStaffRoleTitle("");
      setStaffEmail("");
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to add staff member.");
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveStaff(id: string, name: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteStaffFn({ data: { id } });
      setStatusMessage(`Removed "${name}" from directory.`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to remove staff member.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parish Profile & Pastorate Churches"
        description="Configure parish identity, online giving links, multi-church Pastorate buildings, and public clergy/staff."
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

      <Tabs defaultValue="profile" className="space-y-5">
        <TabsList className="inline-flex rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] p-1">
          <TabsTab
            value="profile"
            className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] data-[selected]:shadow-xs cursor-pointer"
          >
            Parish Profile
          </TabsTab>
          <TabsTab
            value="churches"
            className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] data-[selected]:shadow-xs cursor-pointer"
          >
            Churches ({churches.length})
          </TabsTab>
          <TabsTab
            value="staff"
            className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] data-[selected]:shadow-xs cursor-pointer"
          >
            Clergy &amp; Staff ({clergyStaff.length})
          </TabsTab>
        </TabsList>

        <TabsPanel value="profile">
          <ParvisCard>
            <form
              onSubmit={(e) => {
                void handleSaveProfile(e);
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Parish / Pastorate Name
                <input
                  type="text"
                  required
                  value={parishName}
                  onChange={(e) => setParishName(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Diocese
                <input
                  type="text"
                  value={diocese}
                  onChange={(e) => setDiocese(e.target.value)}
                  placeholder="Diocese of Dallas"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
                Tagline / Welcome Line
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Pastor
                <input
                  type="text"
                  value={pastorName}
                  onChange={(e) => setPastorName(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Timezone (IANA)
                <input
                  type="text"
                  required
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="America/Chicago"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 font-mono text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Office Phone
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Office Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
                Office Hours
                <input
                  type="text"
                  value={officeHours}
                  onChange={(e) => setOfficeHours(e.target.value)}
                  placeholder="Mon–Fri 9:00 AM – 4:00 PM"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Online Giving URL
                <input
                  type="url"
                  value={givingUrl}
                  onChange={(e) => setGivingUrl(e.target.value)}
                  placeholder="https://giving.parishsoft.com/..."
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Livestream URL
                <input
                  type="url"
                  value={livestreamUrl}
                  onChange={(e) => setLivestreamUrl(e.target.value)}
                  placeholder="https://youtube.com/@parish"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <div className="flex items-center justify-between pt-2 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-sm text-[var(--parvis-ink)]">
                  <input
                    type="checkbox"
                    checked={liturgicalThemeAuto}
                    onChange={(e) => setLiturgicalThemeAuto(e.target.checked)}
                  />
                  Automatically adapt site accent color to the liturgical season
                </label>

                <ParvisButton type="submit" disabled={busy}>
                  {busy ? "Saving..." : "Save Parish Profile"}
                </ParvisButton>
              </div>
            </form>
          </ParvisCard>
        </TabsPanel>

        <TabsPanel value="churches" className="space-y-4">
          <ParvisCard>
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Add Church Building (Multi-Church Pastorate)
            </h2>
            <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
              Add additional Church buildings when two or more churches share a Pastorate site and
              schedule.
            </p>
            <form
              onSubmit={(e) => {
                void handleAddChurch(e);
              }}
              className="mt-4 grid gap-4 sm:grid-cols-2"
            >
              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Church Name
                <input
                  type="text"
                  required
                  value={churchName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setChurchName(next);
                    if (!churchSlugEdited) {
                      setChurchSlug(slugify(next));
                    }
                  }}
                  placeholder="St. Mark Mission Church"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                URL Slug (/churches/...)
                <input
                  type="text"
                  required
                  value={churchSlug}
                  onChange={(e) => {
                    setChurchSlugEdited(true);
                    setChurchSlug(e.target.value);
                  }}
                  placeholder="st-mark-mission"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 font-mono text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Short Label / Bulletin Code (optional)
                <input
                  type="text"
                  value={churchShortName}
                  onChange={(e) => setChurchShortName(e.target.value)}
                  placeholder="St. Mark (SM)"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Phone (optional)
                <input
                  type="text"
                  value={churchPhone}
                  onChange={(e) => setChurchPhone(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <div className="sm:col-span-2">
                <ParvisButton type="submit" disabled={busy}>
                  {busy ? "Adding..." : "Add Church Building"}
                </ParvisButton>
              </div>
            </form>
          </ParvisCard>

          <div className="space-y-3">
            {churches.map((church) => (
              <ParvisCard
                key={church.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                      {church.name}
                    </h3>
                    {church.isPrimary && <ParvisBadge tone="green">Primary</ParvisBadge>}
                    {church.shortName !== null && <ParvisBadge>{church.shortName}</ParvisBadge>}
                  </div>
                  <p className="mt-1 text-xs text-[var(--parvis-ink-subtle)]">
                    /churches/{church.slug}
                    {church.phone !== null ? ` · ${church.phone}` : ""}
                  </p>
                </div>
                {!church.isPrimary && (
                  <ParvisButton
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      void handleArchiveChurch(church.id, church.name);
                    }}
                  >
                    Archive
                  </ParvisButton>
                )}
              </ParvisCard>
            ))}
          </div>
        </TabsPanel>

        <TabsPanel value="staff" className="space-y-4">
          <ParvisCard>
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Add Clergy or Parish Staff
            </h2>
            <form
              onSubmit={(e) => {
                void handleAddStaff(e);
              }}
              className="mt-4 grid gap-4 sm:grid-cols-2"
            >
              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Name
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Fr. Andrew Semler"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Role / Title
                <input
                  type="text"
                  required
                  value={staffRoleTitle}
                  onChange={(e) => setStaffRoleTitle(e.target.value)}
                  placeholder="Pastor"
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Category
                <select
                  value={staffCategory}
                  onChange={(e) => {
                    const found = clergyCategoryValues.find((v) => v === e.target.value);
                    if (found !== undefined) {
                      setStaffCategory(found);
                    }
                  }}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                >
                  {clergyCategoryValues.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Parish Email (optional)
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                />
              </label>

              <div className="sm:col-span-2">
                <ParvisButton type="submit" disabled={busy}>
                  {busy ? "Adding..." : "Add to Directory"}
                </ParvisButton>
              </div>
            </form>
          </ParvisCard>

          <div className="space-y-3">
            {clergyStaff.map((member) => (
              <ParvisCard
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                      {member.name}
                    </h3>
                    <ParvisBadge tone={member.category === "clergy" ? "violet" : "neutral"}>
                      {member.category}
                    </ParvisBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--parvis-ink-muted)]">
                    {member.roleTitle}
                    {member.email !== null ? ` · ${member.email}` : ""}
                  </p>
                </div>
                <ParvisButton
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    void handleArchiveStaff(member.id, member.name);
                  }}
                >
                  Remove
                </ParvisButton>
              </ParvisCard>
            ))}
          </div>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
