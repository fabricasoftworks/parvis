import * as Content from "@parvis/core/content";
import { pageStatusValues } from "@parvis/core/content";
import type { Page, PageStatus } from "@parvis/core/content";
import { IDSchema } from "@parvis/core/drizzle";
import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import * as React from "react";
import { runAdminEffect } from "../lib/parish-server.ts";

const PageIdInput = Schema.Struct({ id: IDSchema("page") });

const fetchPages = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await runAdminEffect(Content.listAllParishPages);
  return data;
});

const createPageFn = createServerFn({ method: "POST" })
  .validator((data: Content.CreatePageInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Content.CreatePageInput)(data);
    const { data: created } = await runAdminEffect(Content.createPage(validated));
    return created;
  });

const updatePageFn = createServerFn({ method: "POST" })
  .validator((data: Content.UpdatePageInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Content.UpdatePageInput)(data);
    const { data: updated } = await runAdminEffect(Content.updatePage(validated));
    return updated;
  });

const deletePageFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(PageIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Content.softDeletePage(validated.id));
    return { deletedId };
  });

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

export const Route = createFileRoute("/pages")({
  loader: () => fetchPages(),
  component: PagesAdminPage,
});

function PagesAdminPage() {
  const pages = Route.useLoaderData();
  const router = useRouter();
  const [editorMode, setEditorMode] = React.useState<"closed" | "create" | "edit">("closed");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [slugEdited, setSlugEdited] = React.useState(false);
  const [excerpt, setExcerpt] = React.useState("");
  const [contentMarkdown, setContentMarkdown] = React.useState("");
  const [status, setStatus] = React.useState<PageStatus>("published");
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  function openCreate() {
    setEditorMode("create");
    setEditingId(null);
    setTitle("");
    setSlug("");
    setSlugEdited(false);
    setExcerpt("");
    setContentMarkdown("");
    setStatus("published");
    setErrorMessage(null);
  }

  function openEdit(page: Page) {
    setEditorMode("edit");
    setEditingId(page.id);
    setTitle(page.title);
    setSlug(page.slug);
    setSlugEdited(true);
    setExcerpt(page.excerpt ?? "");
    setContentMarkdown(page.contentMarkdown);
    setStatus(page.status);
    setErrorMessage(null);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (editorMode === "edit" && editingId !== null) {
        await updatePageFn({
          data: {
            id: editingId,
            title: title.trim(),
            excerpt: excerpt.trim() !== "" ? excerpt.trim() : null,
            contentMarkdown,
            status,
          },
        });
        setStatusMessage(`Updated page "${title.trim()}".`);
      } else {
        const resolvedSlug = slug.trim() !== "" ? slug.trim() : slugify(title);
        if (resolvedSlug === "") {
          setErrorMessage("Please provide a valid page title or URL slug.");
          setBusy(false);
          return;
        }
        await createPageFn({
          data: {
            title: title.trim(),
            slug: resolvedSlug,
            excerpt: excerpt.trim() !== "" ? excerpt.trim() : null,
            contentMarkdown,
            status,
            sortOrder: pages.length,
          },
        });
        setStatusMessage(`Created page "${title.trim()}" (/${resolvedSlug}).`);
      }
      setEditorMode("closed");
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to save page.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStatus(page: Page) {
    const nextStatus: PageStatus = page.status === "published" ? "draft" : "published";
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updatePageFn({ data: { id: page.id, status: nextStatus } });
      setStatusMessage(
        `${nextStatus === "published" ? "Published" : "Moved to draft"}: "${page.title}".`,
      );
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to update page status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive(page: Page) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deletePageFn({ data: { id: page.id } });
      setStatusMessage(`Archived page "${page.title}".`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive page.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Parish Pages"
        description="Publish essential parish information pages — Sacraments, OCIA/RCIA, New Parishioners, and Parish History."
        action={
          <ParvisButton
            onClick={() => {
              if (editorMode === "closed") {
                openCreate();
              } else {
                setEditorMode("closed");
              }
            }}
          >
            {editorMode === "closed" ? "New Page" : "Close Editor"}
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

      {editorMode !== "closed" && (
        <ParvisCard>
          <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
            {editorMode === "edit" ? `Edit Page (/${slug})` : "Create Parish Page"}
          </h2>
          <form
            onSubmit={(e) => {
              void handleSave(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Page Title
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitle(next);
                  if (editorMode === "create" && !slugEdited) {
                    setSlug(slugify(next));
                  }
                }}
                placeholder="Sacraments & Initiation"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              URL Slug
              <input
                type="text"
                required
                disabled={editorMode === "edit"}
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="sacraments"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 font-mono text-sm text-[var(--parvis-ink)] disabled:opacity-60"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Short Excerpt (optional)
              <input
                type="text"
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="How to prepare for Baptism, Marriage, OCIA, and Anointing of the Sick."
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Status
              <select
                value={status}
                onChange={(e) => {
                  const found = pageStatusValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setStatus(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {pageStatusValues.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              Content (Markdown)
              <textarea
                rows={8}
                value={contentMarkdown}
                onChange={(e) => setContentMarkdown(e.target.value)}
                placeholder={
                  "## Baptism\n\nContact the parish office at least one month in advance."
                }
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 font-mono text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <div className="flex items-center gap-2 sm:col-span-2">
              <ParvisButton type="submit" disabled={busy}>
                {busy ? "Saving..." : editorMode === "edit" ? "Save Changes" : "Create Page"}
              </ParvisButton>
              <ParvisButton
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setEditorMode("closed")}
              >
                Cancel
              </ParvisButton>
            </div>
          </form>
        </ParvisCard>
      )}

      <div className="space-y-3">
        {pages.map((page) => (
          <ParvisCard key={page.id} className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
                  {page.title}
                </h2>
                <ParvisBadge tone={page.status === "published" ? "green" : "neutral"}>
                  {page.status}
                </ParvisBadge>
              </div>
              <p className="mt-1 font-mono text-xs text-[var(--parvis-ink-subtle)]">/{page.slug}</p>
              {page.excerpt !== null && (
                <p className="mt-1.5 max-w-2xl text-sm text-[var(--parvis-ink-muted)]">
                  {page.excerpt}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <ParvisButton variant="secondary" size="sm" onClick={() => openEdit(page)}>
                Edit
              </ParvisButton>
              <ParvisButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  void handleToggleStatus(page);
                }}
              >
                {page.status === "published" ? "Unpublish" : "Publish"}
              </ParvisButton>
              <ParvisButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  void handleArchive(page);
                }}
              >
                Archive
              </ParvisButton>
            </div>
          </ParvisCard>
        ))}
      </div>
    </div>
  );
}
