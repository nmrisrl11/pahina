# Pahina — Feature Implementation Plan

> Historical v1.0 implementation and release checklist. See the [technical architecture](architecture.md) for the current codebase and the [roadmap](roadmap.md) for follow-up work.
> Follow phases in order. Complete each phase's exit criteria before starting the next.

---

## Agent Execution Rules

1. **Read before writing:** Always read the reference docs listed in a phase before creating or editing code.
2. **Preserve core invariants:** Never violate the local-first privacy model, repository boundary (no direct `db.*` in React components), or ATS print invariants in `AGENTS.md` and `docs/design-system.md`.
3. **One phase per focused slice:** Keep changes scoped to the active phase. Update the Phase Status table below when a phase is verified complete.
4. **Verify every phase:** Run the required quality gates before finishing a phase:
   ```bash
   npm run lint:all
   npm run format:check
   npm run typecheck
   npm run test
   ```
5. **Performance & deployment discipline (continuous across all phases):**
   - Minimize initial visit bandwidth and memory footprint (no unnecessary dependencies, avoid eager-loading heavy dialogs/panels, memoize hot preview subtrees).
   - Debounce IndexedDB writes (`~350ms`) and throttle/rAF resize or scroll observers.
   - Keep zero FOUC for theme switching and zero FOUT on print.

---

## Phase Status

| Phase | Scope                                                 | Status              |
| :---- | :---------------------------------------------------- | :------------------ |
| **1** | Domain Schemas, Sample Data & Local Persistence       | Complete            |
| **2** | Editor State, Undo/Redo, ATS Checker & Exporters      | Complete            |
| **3** | shadcn/ui Primitives, Workspace Shell & Settings      | Complete            |
| **4** | Live Paper Preview & ATS-Safe `ResumeSheet`           | Complete            |
| **5** | Structured Editor, Drag-and-Drop & ATS Health Panel   | Complete            |
| **6** | Performance, Anti-FOUC, SEO, Caching & Release Polish | Production deployed |

---

## Phase 1 — Domain Schemas, Sample Data & Local Persistence

**Goal:** Establish the validated data layer, Dexie database, repository boundary, and first-run sample resume seeding with full unit-test coverage.

**Read first:** `docs/data-schema.md`, `docs/architecture.md`, `docs/brand.md`

### Target Files

- `src/schemas/resume-schema.ts`
- `src/schemas/backup-schema.ts`
- `src/schemas/settings-schema.ts`
- `src/data/sample-resume.ts`
- `src/data/sample-profiles.ts`
- `src/db/db.ts`
- `src/db/repositories/resume-repository.ts`
- `src/db/repositories/settings-repository.ts`
- `src/db/seed.ts`
- Unit tests alongside modules or under `src/**/__tests__/`

### Deliverables

1. **Zod v4 schemas & inferred types:**
   - Implement `ResumeDocument` (`schemaVersion: 1`), section configs (`summary`, `experience`, `skills`, `education`, `projects`, `certifications`, `languages`, `custom`), `ResumeAppearance` (`paperSize`, `preset`, `density`, `margin`), and per-item `visible: boolean` flags.
   - Implement `backupEnvelopeSchema` (`app: "pahina"`, `exportVersion: 1`, `exportedAt`, `resumes[]`) plus helper parsing that accepts either an envelope or a bare single `ResumeDocument`.
   - Implement `appSettingsSchema` (`id: "singleton"`, `theme`, `lastActiveResumeId`, `previewZoom`, `hasDismissedSampleBanner`, `hasInitializedWorkspace`).
2. **Starter sample resume (`sample-resume.ts`):**
   - Choose one ATS-friendly sample resume (`isSample: true`) at random when a new workspace is initialized. Curate fictional profiles from different fields and career stages, each with contact details, a summary, work experience, grouped skills, and education.
   - Provide a `createBlankResume(title?)` factory for clean-sheet creation.
3. **Dexie database & repositories:**
   - `PahinaDatabase` with `resumes` (`id, title, updatedAt, createdAt`) and `settings` (`id`) stores. Store `isSample` as a resume field.
   - `resumeRepository`: `list()`, `getById(id)`, `create(input)`, `save(resume)`, `duplicate(id, newTitle?)`, `remove(id)`, and transactional `importMany(resumes, mode: "merge" | "replace")` with collision-safe UUID regeneration (`" (Imported)"`) on merge.
   - `settingsRepository`: `get()`, `update(patch)` with safe defaults.
   - `seedInitialResume()` creates a sample on first boot in an empty workspace. The **Try a sample** action lets users request a new sample whenever the workspace is empty.

### Exit Criteria

- Vitest tests pass with `fake-indexeddb` covering Zod round-trips, malformed JSON rejection, repository CRUD, duplicate behavior, collision-safe merge import, and first-run seeding.
- `npm run lint:all`, `npm run format:check`, `npm run typecheck`, and `npm run test` pass.

---

## Phase 2 — Editor State, Undo/Redo, ATS Checker & Exporters

**Goal:** Build the synchronous editing store with undo/redo, deterministic ATS health rules, and modular export/import utilities.

**Read first:** `docs/architecture.md`, `docs/mvp.md`, `docs/data-schema.md`

### Target Files

- `src/stores/editor-store.ts`
- `src/stores/resume-edits.ts`
- `src/stores/ui-store.ts`
- `src/lib/ats-checker.ts`
- `src/lib/filename.ts`
- `src/lib/resume-link.ts`
- `src/lib/exporters/types.ts`
- `src/lib/exporters/print-exporter.ts`
- `src/lib/exporters/json-exporter.ts`

### Deliverables

1. **Editor Store (`editor-store.ts`):**
   - Zustand store wrapped with `zundo` temporal middleware (history limit of 50 steps). Group consecutive typing in one field and keep save state and metadata outside history.
   - Holds the active `ResumeDocument`, save status (`idle` | `saving` | `saved` | `error`), and pure mutation actions (basics, summary, experience, skills, education, projects, custom sections, section order, appearance, visibility toggles).
   - Debounces persistence (~350ms) to `resumeRepository.save()`.
   - Serializes writes and flushes pending edits before resume or workspace operations. Resets history on resume switch and retains the draft when a write fails or local storage has a conflicting version.
2. **UI Store (`ui-store.ts`):**
   - Tracks mobile viewport mode (`edit` | `preview`), preview zoom (`fit` | `75` | `100`), and active popover/dialog states without polluting undo history.
3. **Deterministic ATS Health Checker (`ats-checker.ts`):**
   - Pure function evaluating only **visible** content:
     - Missing core contact info (`fullName`, `email`, or `location`) -> `warning`
     - Invalid link URLs (missing `https://` or `mailto:` protocol) -> `warning`
     - Summary length (> ~75 words) -> `info`
     - Dense bullets (> ~240 characters) -> `info`
     - Too many bullets in one role (> 7 visible bullets) -> `info`
     - Estimated page overflow (> 2 pages or slight spill onto a new page) -> `warning`
     - Standard ATS headings check (`Summary`, `Work Experience`, `Skills` or `Technical Skills`, `Education`) -> `pass` / `info`
     - Linear reading order & selectable text structural guarantee -> `pass`
4. **Exporters & Filename Utility:**
   - `filename.ts` preserves the candidate's name order in export filenames and falls back to the sanitized resume title.
   - `exporters/types.ts`: `ResumeExporter` interface (`id`, `label`, `export(resume, options)`).
   - `exporters/print-exporter.ts`: Sets `document.title` to export filename, triggers `window.print()`, and restores `document.title` on `afterprint`.
   - `exporters/json-exporter.ts`: Exports single resume or full workspace as formatted `.json`, and parses/validates imported `.json` files via `backup-schema.ts`.

### Exit Criteria

- Unit tests cover all ATS checker rules, filename generation, JSON export/import validation, and store undo/redo + flush behavior.
- `npm run lint:all`, `npm run format:check`, `npm run typecheck`, and `npm run test` pass.

---

## Phase 3 — shadcn/ui Primitives, Workspace Shell & Settings

**Goal:** Install required shadcn/ui primitives and assemble the calm monochrome workspace chrome, resume switcher, layout controls, theme switcher, and keyboard shortcuts.

**Read first:** `docs/design-system.md`, `docs/brand.md`, `docs/mvp.md`

### Target Files

- `src/components/ui/*` (via `npx shadcn@latest add ...`)
- `src/features/library/*` (Saved resume summaries, row actions, and Library navigation)
- `src/features/workspace/*` (Top utility bar, resume switcher, backup menu, sample banner, split-pane layout, empty state)
- `src/features/settings/*` (Layout popover, theme menu)
- `src/hooks/use-theme.ts`, `src/hooks/use-keyboard-shortcuts.ts`
- `src/App.tsx`

### Deliverables

1. **shadcn/ui Primitives:**
   - Add only the primitives actually used (e.g., `button`, `input`, `textarea`, `label`, `dialog`, `dropdown-menu`, `popover`, `tabs`, `tooltip`, `separator`, `badge`, `collapsible`). Keep components strictly aligned with the neutral monochrome tokens in `src/styles/tokens.css`.
2. **Top Utility Bar (`data-print-hide="true"`):**
   - Left: **Library** link, Resume Switcher dropdown (`New blank`, `Duplicate & tailor`, `Rename`, `Delete`), and a quiet `Saved locally` status indicator.
   - Center/Right: `Undo` / `Redo` icon buttons with shortcut tooltips, `ATS Check` status pill, `Layout` popover (`A4`/`Letter`, 3 font presets, 3 densities, 3 margins), `Backup` menu (`Export JSON`, `Export All`, `Import JSON`), App UI Theme toggle (`Light`/`Dark`/`System`), and primary **`Export`** menu.
3. **Sample Data Banner & Privacy Footer:**
   - Dismissible sample banner using exact brand copy from `docs/brand.md`.
   - Brief product and privacy copy with a GitHub repository icon on the right. The footer copy can wrap beside the icon on narrow screens.
4. **Responsive Split-Pane & Shortcuts:**
   - Desktop (`>= 1024px`): Left editor (`44–48%`) + Right live preview (`52–56%`).
   - Tablet/Mobile (`< 1024px`): Segmented `Edit` | `Preview` switcher in the top bar.
   - Global keyboard shortcuts support undo and redo while preserving text input undo. The print shortcut and button use `printExporter` once the resume sheet is mounted in Phase 4.

### Exit Criteria

- The first visit opens an editable sample from Dexie. Later homepage visits open the Library at `/`. A bookmarked resume opens by ID in the same browser. Theme and saved resume data persist across reloads.
- All Lucide icons use the `*Icon` suffix, WCAG AA contrast is preserved, and no editor chrome appears in `@media print`.

---

## Phase 4 — Live Paper Preview & ATS-Safe `ResumeSheet`

**Goal:** Render the isolated white-paper `ResumeSheet` with exact A4/Letter proportions, print parity, zoom controls, and visual pagination guides.

**Read first:** `docs/design-system.md`, `docs/mvp.md`, `src/styles/print.css`

### Target Files

- `src/features/preview/resume-sheet.tsx`
- `src/features/preview/preview-pane.tsx`
- `src/features/preview/inline-rich-text.tsx`
- `src/features/preview/sheet-sections.tsx` (memoized section renderers)
- `src/features/preview/pagination.ts`, `src/styles/resume-sheet.css`, and `src/styles/print.css`

### Deliverables

1. **Isolated `ResumeSheet` (`data-resume-sheet="true"`):**
   - Always renders light-mode ink on `#FFFFFF` paper regardless of app dark mode.
   - Strictly linear single-column DOM order beginning with the header, then following the validated `resume.sectionOrder` and respecting every `visible` flag.
   - Preserves `h1 { letter-spacing: 0; word-spacing: 0.08em; }`, `h2 { break-after: avoid; }`, and `.resume-entry { break-inside: avoid; }`.
   - Renders clean display labels for links with full `https://` / `mailto:` `href` attributes and zero decorative icons inside link text.
   - Safe, minimal inline `**bold**` parser (no `dangerouslySetInnerHTML`) for bullet highlights.
   - Applies paper size (`data-paper-size`), margin (`data-sheet-margin`), density (`compact` / `balanced` / `airy`), and font preset (`modern-sans` / `editorial-serif` / `classic-clean`).
2. **Preview Desk (`preview-pane.tsx`):**
   - Neutral `--surface-subtle` desk backdrop with scaled paper sheet.
   - `ResizeObserver`-driven `Fit` zoom plus explicit `75%` and `100%` options.
   - Screen-only page-break guides and a live estimated page count feed the ATS checker. Both PDF paths use the guide’s page starts when the breaks fall between document blocks. Browser print handles breaks within long blocks.
   - Memoize section components so typing in one section does not re-render unrelated sections.
3. **Native PDF export:** Print the mounted sheet after its typefaces load. Make it printable from the desktop workspace and either mobile tab.

### Exit Criteria

- Confirm paper dimensions, margins, and typography in the preview and PDF for all 54 appearance combinations. Check native pagination with representative one-page and multipage resumes.
- Printed PDF has selectable linear text, intact name spacing, clickable links, and zero leaked UI chrome.

---

## Phase 5 — Structured Editor, Drag-and-Drop & ATS Health Panel

**Goal:** Implement full structured resume editing, instant tailoring toggles, accessible drag-and-drop reordering, and the live ATS Health Checker panel.

**Read first:** `docs/mvp.md`, `docs/data-schema.md`, `docs/design-system.md`

### Target Files

- `src/features/editor/*` (Section list, Header & Contact, Summary, Work Experience, Skills, Education, Optional/Custom Sections, Sortable wrappers)
- `src/features/ats-panel/*` (ATS Health Checker popover, dialog, and editor navigation)

### Deliverables

1. **Structured Editor Sections:**
   - **Header & Contact:** Full name, headline, location, phone, email, plus add/edit/remove/reorder/toggle contact links.
   - **Summary:** Textarea with live word/character counter and quiet guidance hint.
   - **Work Experience:** Collapsible role cards with role, company, employment type, location, start/end dates, bullet list with `**bold**` formatting hint, and per-role + per-bullet `EyeIcon`/`EyeOffIcon` toggles.
   - **Skills:** Grouped category + comma/tag item rows with reorder and visibility toggles.
   - **Education:** Institution, degree, location, dates, optional notes, reorder, and visibility toggles.
   - **Optional Sections (`+ Add Section`):** `Projects`, `Certifications`, `Languages`, and `Custom Section`, all editable (including custom section heading title), reorderable in `sectionOrder`, and toggleable.
2. **Accessible Drag-and-Drop (`@dnd-kit`):**
   - The MVP provides keyboard, mouse, and touch reordering for optional sections, experience roles, bullets within roles, skill groups, contact links, education, and optional/custom entries using explicit `GripVerticalIcon` handles. The post-MVP editor adds [top-level section reordering](roadmap.md#resume-section-reordering-implemented).
3. **Live ATS Health Panel (`src/features/ats-panel/`):**
   - The toolbar `ATS Check` pill opens a desktop popover or a dialog on narrow screens.
   - Warnings and suggestions appear before passed checks. Actions can open and focus the relevant editor field, open the preview, or restore a standard section heading as an undoable edit.

### Exit Criteria

- Full tailoring workflow works end-to-end: duplicate sample -> toggle items off -> reorder via DnD -> undo/redo -> reload page -> export/import JSON -> export PDF.
- Keyboard accessibility verified for forms, accordions, popovers, dialogs, and sortable handles.

---

## Phase 6 — Performance, Anti-FOUC, SEO, Caching & Release Polish

**Goal:** Optimize production bundle size, initial-visit bandwidth, memory usage, caching headers, zero-FOUC theme loading, and SEO/discoverability before deploying to `pahina-app.vercel.app`.

**Read first:** `docs/brand.md`, `docs/architecture.md`, and the local `temp/todo.md` when present.

### Target Files

- `index.html`
- `vite.config.ts`
- `vercel.json`
- `public/robots.txt`
- `public/sitemap.xml`
- `public/llms.txt`
- `public/site.webmanifest`
- `public/og-image.jpg` (1200×630 progressive JPEG Open Graph card)

### Deliverables

1. **Zero FOUC & Document Metadata (`index.html`):**
   - Inline tiny pre-paint script in `<head>` to apply `.dark` from lightweight `localStorage` theme mirror before first paint (synced with Dexie `settingsRepository`).
   - Complete icon links (`favicon.svg`, `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`, `site.webmanifest`).
   - Static SEO metadata includes the title, description, canonical URL, social cards, Google Search Console verification tag, and `WebSite` and `WebApplication` JSON-LD.
   - The initial HTML describes the resume builder. The editor and Library keep the short product description in the footer after startup.
   - The standalone `404.html` uses the same centered layout and paper illustration style as the empty workspace. Its browser title follows the main page’s brand-first format.
2. **SEO & Web Manifest Files (`public/`):**
   - `site.webmanifest` pointing to `icons/icon-192.png`, `icons/icon-512.png`, and `icons/icon-maskable-512.png`.
   - `robots.txt`, `sitemap.xml`, and `llms.txt` tailored to `https://pahina-app.vercel.app/`.
3. **Bundle Grouping, Caching & Bandwidth Audit:**
   - Use Rolldown `codeSplitting.groups` for React and the shared workspace dependencies. Load the workspace at startup and keep document exporters and workspace dialogs on demand.
   - Audit `@fontsource-variable/*` subset/transfer cost per visit and verify total first-load transferred KB and heap usage.
   - Cache hashed `/assets/*`, including generated PDF fonts, immutably. Give public icons, metadata, and font notices shorter lifetimes, and revalidate both HTML entry points.
   - Verify that a hosted missing path returns the branded page with HTTP 404, that the 404 stylesheet uses the immutable asset policy, and that missing asset URLs revalidate.
4. **Final Release Verification:**
   - The GitHub Actions workflow uses Node.js 24, caches npm downloads and generated PDF fonts, and gates production deployment on checks, tests, and the build.
   - All v1.0 acceptance criteria in `docs/mvp.md` verified.
   - `npm run lint:all`, `npm run format:check`, `npm run typecheck`, `npm run test`, and `npm run build` all pass cleanly.

### Release candidate verification

- The workspace was exercised in Chromium and WebKit at desktop, tablet, and phone widths. The checks covered first paint, keyboard reordering, saved edits, backup restore, and exports.
- Chromium produced 54 native print PDFs to verify the paper, margin, density, and typography combinations. Separate fixtures covered tagged direct PDFs and long, mixed-script resumes.
- The [protected Vercel preview](https://pahina-28u1g8niu-nmrisrl.vercel.app/) built with Node.js 24 and `npm ci`. The hosted checks covered the sample resume, PDF download, metadata, cache headers, and missing paths.
- The first production audit measured about 425 kB on a cold desktop visit and 3.81 MB for the first direct PDF export. Warm visits reused the assets and revalidated the HTML. The browser produced the resume file locally.
- The release UI pass used the dev-only audit fixtures in Chromium and WebKit from 320 px through desktop, including dark mode and 200% text sizing. It covered the Library, editor, ATS matcher, recovery states, and a Library with 1,284 resumes.
- A two-resume JSON backup restored exactly in a fresh browser profile. Representative A4 and multi-page Letter PDFs preserved selectable text, clickable links, and section order. Direct PDF preserved Vietnamese and Chinese text in both readers used during testing. One reader inserted spaces around a Vietnamese character in the browser-print PDF.
- The installed iPhone shortcut exposed status-bar overlap and sideways drift while reordering. Local browser checks cover the reserved status-bar strip, vertical touch reordering, and keyboard reordering. The maintainer later tested the app on a physical phone in both the browser and the installed app and reported no UI or UX issues.
- A later local pass verified the Library’s first render, overlay positioning in standalone iPhone emulation, and long-title handling.

### December 4 production audit

- On Vercel, Chromium exercised the first visit, Library, bookmarked editor, missing resume, unknown hash route, and standalone 404 at 390 px and 1440 px. The run disabled the cache and throttled the connection to roughly 1.6 Mbps with 160 ms latency. It also slowed mobile CPU by 4×. The first visit transferred about 407 kB on mobile and 475 kB on desktop, excluding the HTML document. The monitored cold loads recorded zero unexpected layout shift. Warm editor reloads reused the app assets.
- The live HTML revalidated, hashed assets and the old versioned PDF font path were immutable, and missing page and asset URLs returned HTTP 404 with revalidation. The updated local build makes each generated PDF subset content-addressed and applies explicit revalidation to `404.html`. A Chinese-name PDF exported using the new hashed subsets.
- A Library fixture with 1,284 long resumes exposed bulk reads of full documents and delays rendering the complete list. The updated build reads a compact summary table, defers filtering, and renders Library rows in groups of 60. Library search covers the complete dataset. The switcher limits its options to recent resumes plus the current resume, with an action to browse the full Library. Version 2 upgrades existing databases in place. The direct editor loads the selected document and the summary list concurrently.
- Repeated editor, switcher, and Library navigation showed stable document, DOM-node, and listener counts after warm-up. Post-GC JavaScript heap grew from roughly 9.2 MB after 20 cycles to 9.7 MB after 80 cycles. A longer run would help establish whether that growth continues.
- The updated build flushes pending edits on page hide, adds an unload guard while edits are unsaved, and offers a safe reload when a lazy chunk fails to load. The release fixtures also cover invalid email warnings in ATS and a readable fallback for legacy blank titles.
- After deployment, verify the new font URLs and HTML cache headers on the public origin. Reopen an installed app across the deployment and confirm that any missing lazy asset offers reload recovery.
