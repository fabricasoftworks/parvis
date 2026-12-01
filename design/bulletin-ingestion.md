# Bulletin Ingestion

_Status: Proposal draft_

A Parish Editor uploads a weekly Bulletin PDF in the Admin or emails it to
the Parish's dedicated bulletin address. Parvis publishes the Bulletin PDF
right away, reads its pages in the background, strips Sponsor Pages and
Private Pastoral Data, checks every extracted date and time against the
Parish's current schedule, and places a clear Proposal in the Admin for
one-click human review. Parishioners get up-to-date Holy Day Mass times,
Confession cancellations, and Announcements on the Site without staff ever
re-typing the bulletin.

## Intent

- **Meet parishes where they already work.** Every parish produces a weekly
  Bulletin PDF, even when nobody updates the website for months. Bulletin
  Ingestion accepts Bulletins from both the Admin upload screen and an
  authorized email drop, and handles every common publisher layout —
  LPi/ParishesOnline, Diocesan Publications, Microsoft Publisher, Word,
  InDesign, and flattened Canva exports — without asking staff to change
  how they design their bulletin.
- **Publish first, extract second.** Uploading a Bulletin must never block
  on AI extraction or fail because an extraction provider is down. Storing
  and publishing the PDF is independent from creating a Proposal.
- **Propose, never silently mutate.** Bulletin Ingestion prepares a
  Proposal; it never modifies live Schedule Rules, Schedule Overrides, or
  Announcements on its own. A Parish Editor or Parish Admin always decides
  which items to approve, edit, or dismiss.
- **Protect the permanent schedule.** Bulletins announce one-week
  exceptions far more often than permanent schedule changes. Holiday
  Masses, penance services, and one-day cancellations become Schedule
  Overrides by default. Any suggested change to a recurring Schedule Rule
  requires explicit confirmation so a Christmas schedule never overwrites
  every Wednesday of the year.
- **Keep Private Pastoral Data off the public web.** Bulletins routinely
  print Mass intentions for named individuals, "Pray for the Sick" lists,
  and personal phone numbers. Bulletin Ingestion scrubs Private Pastoral
  Data before proposing public Announcements or schedule notes, and flags
  anything ambiguous so private names never leak onto the Site homepage.
- **Keep unit costs near zero.** Parishes are non-profits and dioceses run
  tight budgets. Bulletin Ingestion avoids buffering multi-megabyte PDFs in
  constrained edge memory, skips Sponsor Pages before extraction, and
  prefers low-cost native PDF reading or local text extraction so weekly
  ingestion costs pennies per parish per year.
- **Full self-hosted parity.** Every self-hosted Parish and diocesan
  Console gets the exact same Bulletin Ingestion workflow, guardrails, and
  provider options as hosted deployments. No capability is locked behind a
  hosted-only tier.

## Rules

**Intake and authority**

- `authorized-intake` Only a signed-in Parish Editor or Parish Admin can
  trigger Bulletin Ingestion from the Admin. Email intake accepts Bulletins
  only from sender addresses explicitly allowlisted by a Parish Admin for
  that Parish; mail from any other sender is rejected without publishing a
  Bulletin or creating a Proposal.
- `large-pdf-support` Admin upload accepts real-world print-ready Bulletins
  up to at least 100 MB (such as flattened Canva exports) without buffering
  the entire file in edge worker memory. When an emailed Bulletin exceeds
  the email transport limit, the sender receives a reply with a direct link
  to upload it in the Admin.
- `single-pipeline` Admin uploads and allowlisted email drops land in the
  same storage path and run the exact same background ingestion pipeline.
- `idempotent-reingest` Re-uploading or re-running ingestion on the same
  Bulletin replaces or versions its pending Proposal rather than creating
  duplicate Schedule Overrides or Announcements.

**Extraction and cost**

- `no-worker-oom` Ingestion never parses multi-megabyte PDFs inside
  memory-constrained edge worker isolates. Large or flattened PDFs stream
  directly from object storage to a vision-capable PDF reader or OCR
  provider without rasterizing pages in the worker.
- `page-triage` When local text extraction runs (for small text-bearing
  PDFs or self-hosted deployments with sufficient memory), each page is
  classified independently as readable text, image-only or garbled font
  encoding (escalated to vision/OCR), or Sponsor Page (skipped).
- `skip-sponsor-pages` Pages identified as paid local business advertising
  or publisher boilerplate are excluded from Proposal extraction so ads
  never become Announcements and never consume extraction tokens.
- `pluggable-providers` A Parish or Console operator may choose their
  extraction provider (such as Gemini native PDF, Mistral OCR, or a
  local/Workers AI text-only mode) or turn automated extraction off
  entirely. When extraction is off or a provider fails, the Bulletin remains
  published and the Admin shows a clear status with a manual retry button.

**Diff and schedule safety**

- `override-by-default` Any liturgy change tied to a specific calendar
  date, Holy Day, holiday, funeral, penance service, or weather event is
  proposed as a Schedule Override, never as a Schedule Rule edit.
- `recurring-change-gate` Any proposed addition, edit, or removal of a
  recurring Schedule Rule is marked as high-impact, unchecked by default in
  the review UI, and requires explicit staff confirmation before applying.
- `deterministic-sanity-checks` Before a Proposal is shown to staff,
  deterministic checks validate every proposed schedule item and reject or
  flag:
  - impossible clock times (outside `00:00`–`23:59`),
  - inverted ranges (`endTime` earlier than or equal to `startTime`),
  - date/weekday mismatches (such as "Tuesday, December 9, 2026" when
    December 9, 2026 is a Wednesday),
  - duplicate items that already match the Parish's existing Effective
    Schedule for that date.
- `source-evidence` Every item in a Proposal quotes the exact Bulletin page
  number and short source excerpt that justified it, so a reviewer can
  verify it in two seconds without hunting through a 12-page PDF.

**Privacy and redaction**

- `no-pii-leakage` Mass intentions (named deceased or living intentions),
  "Pray for the Sick" lists, bereavement lists, home addresses, and
  personal phone numbers are never proposed as public Announcements or
  attached to Schedule Overrides.
- `dual-stage-scrubbing` Private Pastoral Data is scrubbed before
  extraction where text is available and verified again on every proposed
  output before the Proposal is saved. Any item that still matches a
  privacy pattern is quarantined with a warning badge and cannot be
  approved without editing the private text out.
- `parish-contacts-allowed` Official parish office phone numbers, parish
  emails, clergy names, and public ministry sign-up links are preserved as
  normal parish information.

**Review and approval**

- `human-approval-required` A Proposal starts in `pending_review`. Only a
  Parish Editor or Parish Admin can approve, edit, or dismiss its items.
  The Bulletin itself is context and never authorizes changes.
- `selective-apply` Staff may approve a subset of items in a Proposal,
  edit wording or times inline, and dismiss the rest. Approved items apply
  atomically to the Parish's live Schedules and Announcements, and the
  Proposal records who approved what and when.
- `pastorate-church-scoping` In a multi-church Pastorate, each proposed
  Schedule Override or Schedule Rule change identifies the target Church
  (matching abbreviations or church names from the Pastorate's Church
  list). If a Bulletin item does not clearly name which Church it applies
  to, the item is flagged for staff to pick the Church before approving.

## Flows

**Flattened Canva Bulletin (44 MB, 9 image pages + 3 Sponsor Pages)**

A Parish Editor at a large suburban parish exports Sunday's 12-page
Bulletin from Canva with "Flatten PDF" enabled (44 MB) and drops it into
the Admin. The browser uploads directly to object storage (`large-pdf-support`),
and the Bulletin appears immediately on the Site. Background ingestion sees
the file exceeds the worker-memory threshold (`no-worker-oom`), streams it
directly from storage to the configured vision-capable PDF extractor,
skips the 3 back Sponsor Pages (`skip-sponsor-pages`), extracts upcoming
Immaculate Conception and Christmas Eve Masses as Schedule Overrides
(`override-by-default`), and creates a `pending_review` Proposal. The
editor opens the Proposal, sees each Mass time alongside its page number
and excerpt (`source-evidence`), unchecks one draft Announcement, and
clicks Approve. Only the checked items go live (`selective-apply`).

**Holy Day Override, Cancelled Confessions, and Mass Intentions**

An allowlisted parish secretary emails a 4-page Advent Bulletin PDF to the
Parish's bulletin intake address (`authorized-intake`). Ingestion extracts
three facts from the parish calendar: a Noon Holy Day Mass on Tuesday,
December 8 (Immaculate Conception), "No Confessions" on Monday, December
14, and a week of Mass intentions naming deceased parishioners. The
privacy guardrail strips the Mass intention names (`no-pii-leakage`).
Sanity checks confirm Tuesday matches December 8, 2026 and Monday matches
December 14, 2026 (`deterministic-sanity-checks`). The Proposal offers one
`add` Schedule Override for December 8 and one `cancel` Schedule Override
for December 14 Confessions — leaving recurring weekday rules untouched
(`override-by-default`) — plus a summary noting that Mass intention names
were excluded.

**Two-Church Rural Pastorate Bulletin**

A Pastorate combining St. Mary and St. Mark uploads one shared 3-page
Bulletin. The Bulletin lists an 8:00 AM Mass marked "(W)" for Winchester
(St. Mark) and a seasonal Saturday Vigil sunset at St. Mary. Ingestion
maps each Schedule Override to its matching Church in the Pastorate
(`pastorate-church-scoping`), flags the recurring Saturday Vigil change as
a high-impact Schedule Rule edit unchecked by default
(`recurring-change-gate`), and waits for the Pastorate's Parish Admin to
confirm before updating the Site.

**Unverified Email Drop**

Someone outside the Parish forwards a forged PDF to the Parish's bulletin
intake address claiming all Sunday Masses are cancelled. Because the sender
address is not on the Parish's allowlist, email intake rejects the message
immediately (`authorized-intake`). No Bulletin is published, no extraction
runs, and no Proposal is created.

## Gaps

- **Direct-to-storage large uploads are not built yet.** The Admin
  bulletin upload endpoint currently caps uploads at 25 MB and reads the
  file into memory. This breaks `large-pdf-support` and `no-worker-oom`
  for 35–45 MB flattened Canva Bulletins.
- **Email intake is not built yet.** Bulletins can currently only be
  uploaded through the Admin. This breaks `authorized-intake` (email path)
  and `single-pipeline`.
- **Background extraction and provider adapters are not built yet.**
  Uploading a Bulletin currently stores the PDF and publishes the Bulletin
  row without triggering extraction or page triage. This breaks
  `page-triage`, `skip-sponsor-pages`, and `pluggable-providers`.
- **Proposals, sanity checks, and PII guardrails are not built yet.**
  There is no `pending_review` Proposal record, no deterministic sanity
  validator, no Private Pastoral Data scrubber, and no Admin review diff
  screen yet. This breaks `override-by-default`, `recurring-change-gate`,
  `deterministic-sanity-checks`, `source-evidence`, `no-pii-leakage`,
  `dual-stage-scrubbing`, `human-approval-required`, `selective-apply`,
  and `pastorate-church-scoping`.
