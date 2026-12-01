import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { loadAdminParishOverview } from "../lib/parish-server.ts";

const fetchBulletins = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return snapshot.bulletins;
});

export const Route = createFileRoute("/bulletins")({
  loader: () => fetchBulletins(),
  component: BulletinsAdminPage,
});

function BulletinsAdminPage() {
  const bulletins = Route.useLoaderData();

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Weekly Bulletins"
        description="Upload Sunday bulletin PDFs directly to Cloudflare R2 with zero egress fees."
        action={<ParvisButton>Upload Bulletin PDF</ParvisButton>}
      />

      <div className="space-y-3">
        {bulletins.map((bulletin) => (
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
                Sunday {bulletin.publishedForDate} · R2 Key: {bulletin.fileKey}
              </p>
              {bulletin.summary && (
                <p className="mt-2 max-w-2xl text-sm text-[var(--parvis-ink-muted)]">
                  {bulletin.summary}
                </p>
              )}
            </div>
            <ParvisButton variant="secondary" size="sm">
              Edit Details
            </ParvisButton>
          </ParvisCard>
        ))}
      </div>
    </div>
  );
}
