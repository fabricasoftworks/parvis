import * as Bulletin from "@parvis/core/bulletin";
import { IDSchema } from "@parvis/core/drizzle";
import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import * as React from "react";
import { loadAdminParishOverview, runAdminEffect } from "../lib/parish-server.ts";

const BulletinIdInput = Schema.Struct({ id: IDSchema("bulletin") });

const fetchBulletins = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return snapshot.bulletins;
});

const deleteBulletinFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(BulletinIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Bulletin.softDelete(validated.id));
    return { deletedId };
  });

function formatBytes(bytes: number | null): string | null {
  if (bytes === null) {
    return null;
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const Route = createFileRoute("/bulletins")({
  loader: () => fetchBulletins(),
  component: BulletinsAdminPage,
});

function BulletinsAdminPage() {
  const bulletins = Route.useLoaderData();
  const router = useRouter();
  const [showUploadForm, setShowUploadForm] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [publishedForDate, setPublishedForDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [summary, setSummary] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedFile === null) {
      setErrorMessage("Please select a PDF file to upload.");
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.set("title", title.trim());
      formData.set("publishedForDate", publishedForDate);
      if (summary.trim() !== "") {
        formData.set("summary", summary.trim());
      }
      formData.set("file", selectedFile);

      const response = await fetch("/api/bulletins/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const msg =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof body.error === "string"
            ? body.error
            : `Upload failed (${response.status})`;
        throw new Error(msg);
      }

      setStatusMessage(
        `Uploaded "${title.trim()}" to R2 storage and published to the parish site.`,
      );
      setTitle("");
      setSummary("");
      setSelectedFile(null);
      setShowUploadForm(false);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to upload bulletin PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive(id: string, bulletinTitle: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteBulletinFn({ data: { id } });
      setStatusMessage(
        `Archived "${bulletinTitle}" and queued its media key for R2 tombstone cleanup.`,
      );
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive bulletin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Weekly Bulletins"
        description="Upload Sunday bulletin PDFs directly to Cloudflare R2 with zero egress fees."
        action={
          <ParvisButton onClick={() => setShowUploadForm((prev) => !prev)}>
            {showUploadForm ? "Close Upload Form" : "Upload Bulletin PDF"}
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

      {showUploadForm && (
        <ParvisCard>
          <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
            Upload Weekly Bulletin PDF
          </h2>
          <form
            onSubmit={(e) => {
              void handleUpload(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Bulletin Title
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Second Sunday of Advent"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Sunday Date
              <input
                type="date"
                required
                value={publishedForDate}
                onChange={(e) => setPublishedForDate(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              Summary / Pastor Note (optional)
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Highlights from this week's bulletin, parish announcements, or Advent penance service times."
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              PDF File (up to 25 MB)
              <input
                type="file"
                required
                accept="application/pdf,.pdf"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <div className="flex items-center gap-2 sm:col-span-2">
              <ParvisButton type="submit" disabled={busy}>
                {busy ? "Uploading to R2..." : "Publish Bulletin"}
              </ParvisButton>
              <ParvisButton
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setShowUploadForm(false)}
              >
                Cancel
              </ParvisButton>
            </div>
          </form>
        </ParvisCard>
      )}

      <div className="space-y-3">
        {bulletins.map((bulletin) => {
          const sizeLabel = formatBytes(bulletin.fileSizeBytes);
          return (
            <ParvisCard
              key={bulletin.id}
              className="flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                    {bulletin.title}
                  </h2>
                  <ParvisBadge tone="green">Published</ParvisBadge>
                </div>
                <p className="mt-1 text-xs text-[var(--parvis-ink-subtle)]">
                  Sunday {bulletin.publishedForDate}
                  {sizeLabel !== null ? ` · ${sizeLabel}` : ""} · Key: {bulletin.fileKey}
                </p>
                {bulletin.summary && (
                  <p className="mt-2 max-w-2xl text-sm text-[var(--parvis-ink-muted)]">
                    {bulletin.summary}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a href={bulletin.fileUrl} target="_blank" rel="noreferrer">
                  <ParvisButton variant="secondary" size="sm">
                    View PDF
                  </ParvisButton>
                </a>
                <ParvisButton
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    void handleArchive(bulletin.id, bulletin.title);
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
