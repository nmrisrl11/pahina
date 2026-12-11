# Pahina — Technical Architecture

> Stack choices, directory layout, state & persistence flow, modular PDF exporter boundary, and DX guardrails.

---

## 1. Tech Stack

Aligned with the established local-first stack used across **Sulok** and **DayBook**, trimmed strictly to what a resume typesetting tool needs:

| Layer                    | Technology                                                                                                                                       | Role                                                                      |
| :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| **Core**                 | React 19, TypeScript, Vite                                                                                                                       | Pure client-side SPA (no SSR/server runtime overhead)                     |
| **Routing**              | React Router Data Mode                                                                                                                           | Library and editor routes, pending-save protection, and route recovery    |
| **Styling & UI**         | Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui (Radix primitives), `lucide-react`                                                              | Neutral monochrome workspace UI + accessible dialogs/popovers/tabs        |
| **Fonts**                | `@fontsource-variable/newsreader`, `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`, `@fontsource-variable/plus-jakarta-sans` | Self-hosted variable fonts, loaded before native printing                 |
| **State + History**      | Zustand + `zundo`                                                                                                                                | Active resume editing store with instant `Ctrl+Z` / `Ctrl+Y` undo/redo    |
| **Local Database**       | Dexie v4 + `dexie-react-hooks`                                                                                                                   | IndexedDB persistence for multiple resumes and user settings              |
| **Device Transfer**      | PeerJS Cloud + WebRTC                                                                                                                            | Temporary pairing for sending selected resumes to another device          |
| **Validation**           | Zod v4                                                                                                                                           | Schema validation for resumes, forms, JSON import/export, and migrations  |
| **Drag & Drop**          | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`                                                                                       | Accessible reordering of sections, roles, bullets, and skill groups       |
| **PDF Export**           | Native `@media print` + `@page` (`window.print()`) and Forme in a Web Worker                                                                     | Selectable text, linear reading order, and links in both PDF workflows    |
| **Lint / Format / Test** | OXC (`oxlint`, `oxfmt`), Vitest, Playwright, Lefthook                                                                                            | Code checks, browser regressions, and Git hooks                           |
| **Deployment**           | Vercel (`pahina-app.vercel.app`)                                                                                                                 | Static SPA hosting with immutable build assets and revalidated entry HTML |

---

## 2. Directory Structure

Feature-organized, repository-backed structure (inspired by Sulok & DayBook, simplified for document editing):

```text
pahina/
├── AGENTS.md
├── README.md
├── docs/
│   ├── assets/                   # README banners and brand sheet
│   ├── architecture.md
│   ├── brand.md
│   ├── data-schema.md
│   ├── design-system.md
│   ├── how-pahina-works.md
│   ├── implementation-plan.md
│   ├── mvp.md
│   └── roadmap.md
├── public/
│   ├── favicon.svg
│   ├── icons/                    # App and favicon assets
│   └── screenshots/              # Installation gallery
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css                  # Entrypoint importing src/styles/*.css
│   ├── styles/
│   │   ├── tokens.css             # Monochrome light/dark CSS variables + @theme
│   │   ├── base.css               # Global base element defaults
│   │   ├── scrollbars.css         # Minimal cross-browser scrollbars
│   │   ├── resume-sheet.css       # Physical paper, margins, and document typography
│   │   ├── workspace.css          # Workspace safe areas, paper surface, and reduced motion
│   │   └── print.css              # Isolated @page + @media print rules
│   ├── db/
│   │   ├── db.ts                  # PahinaDatabase (Dexie class + versioned stores)
│   │   ├── seed.ts                # First-run and on-demand sample resume creation
│   │   └── repositories/
│   │       ├── resume-repository.ts
│   │       ├── resume-snapshot-repository.ts
│   │       ├── resume-transfer-repository.ts
│   │       └── settings-repository.ts
│   ├── schemas/
│   │   ├── resume-schema.ts       # Zod schemas + inferred TS types
│   │   ├── backup-schema.ts       # Versioned JSON export/import envelope
│   │   ├── resume-snapshot-schema.ts
│   │   ├── resume-transfer-schema.ts
│   │   └── settings-schema.ts
│   ├── stores/
│   │   ├── editor-store.ts        # Zustand + zundo (active resume, dirty state, undo/redo)
│   │   ├── resume-edits.ts        # Immutable item and section edits
│   │   └── ui-store.ts            # Active pane, preview zoom, active drawer/dialog
│   ├── lib/
│   │   ├── ats-checker.ts         # Pure deterministic ATS health checks
│   │   ├── resume-link.ts         # Shared validation for HTTPS and email links
│   │   ├── exporters/
│   │   │   ├── types.ts           # ResumeExporter interface
│   │   │   ├── print-exporter.ts  # native @media print implementation
│   │   │   ├── pdf-exporter.ts    # direct download with a dedicated PDF worker
│   │   │   └── json-exporter.ts   # .json backup download & validated import
│   │   ├── filename.ts            # Safe PDF and JSON filenames
│   │   └── utils.ts               # cn() class name helper
│   ├── data/
│   │   ├── sample-profiles.ts     # Fictional profiles across fields and career stages
│   │   └── sample-resume.ts       # Blank and randomly selected sample resume factories
│   ├── components/
│   │   └── ui/                    # shadcn/ui primitives
│   ├── hooks/
│   │   ├── use-keyboard-shortcuts.ts
│   │   └── use-theme.ts
│   └── features/
│       ├── library/               # Saved resume list and Library navigation
│       ├── workspace/             # Routes, editor toolbar, dialogs, and recovery states
│       ├── editor/                # Section accordions, DnD lists, visibility toggles
│       ├── preview/               # Scaled A4/Letter desk + isolated ResumeSheet
│       ├── ats-panel/             # Live ATS Health Checker and editor navigation
│       └── settings/              # Sheet typography/margin/density controls + theme toggle
├── tests/browser/               # Chromium tests against the production build
├── playwright.config.ts
└── vitest.config.ts
```

---

## 3. Data & State Flow

```text
User edits field / toggles visibility / drags item
   │
   ▼
Zustand `editor-store` (wrapped with `zundo` temporal middleware)
   ├── Instant synchronous update -> Live `ResumeSheet` preview re-renders
   ├── Instant undo/redo stack (`Ctrl+Z` / `Ctrl+Y`, capped at 50 steps)
   └── Debounced save (~350ms) -> `resumeRepository.save(resume)` -> Dexie (IndexedDB)
```

### Why Zustand + Dexie (Not Direct Dexie-on-Keystroke)

- Typing into controlled inputs or dragging bullets directly against IndexedDB causes cursor jumps and makes undo/redo painful.
- **Zustand + `zundo`** updates the draft synchronously and tracks undo and redo. **Dexie** persists the resume list and variants across reloads.
- Switching resumes flushes pending changes, loads the selection from `resumeRepository`, and clears the undo history. Autosave checks the last saved snapshot before writing. A conflicting write or deletion leaves the draft in memory for recovery.
- `useDraftLifecycle` flushes pending writes on document hide and `pagehide`. It adds a `beforeunload` guard while a draft is unsaved and removes the listener after saving. It also cleans up its store subscription and lifecycle listeners on unmount.
- The Library filters and sorts a lightweight IndexedDB summary table. The resume switcher reads the same table. Its records update atomically with their corresponding documents. Search input updates immediately and result filtering runs at a lower React priority. Library search and sort live in the UI store for the current page session.
- The job keyword matcher uses the visible document structure shared by the preview and exporters. Pasted job text lives in the editor component for the active resume, outside IndexedDB and backup data.
- Named cover letters are part of the resume draft, so edits use the same autosave, history, and repository validation as the resume. The cover letter workspace reads the active resume’s header and appearance. JSON backups and device transfer carry the letters. Snapshot history lives in its own Dexie table and travels with the corresponding resumes in JSON backups and supported live transfers.
- One-time device transfer uses PeerJS Cloud signaling and an encrypted WebRTC data channel. The sender offers a QR with a random session secret or an eight-character pairing code with a matching verification number and sender approval. The session expires and closes after one delivery. Receivers advertise snapshot support in connection metadata. The sender uses the version 2 JSON envelope when the receiver supports it and there are snapshots, and sends version 1 otherwise. The receiver validates the payload in memory before showing conflicts and snapshot names. The repository checks the reviewed local records again and writes changes to resumes, Library summaries, and snapshot history in one IndexedDB transaction. JSON backup remains available offline.

---

## 4. Modular PDF Exporter Boundary

The resume’s PDF workflows use the interface in `src/lib/exporters/types.ts`.

```ts
interface ExportOptions {
	filename: string;
	pageBreaks?: readonly (number | null)[];
}

export interface ResumeExporter {
	export(resume: ResumeDocument, options: ExportOptions): Promise<void>;
}
```

- **Browser print (`print-exporter.ts`)** sets `document.title` to the sanitized export name, triggers `window.print()`, and restores the title on `afterprint`. For example, a browser may suggest `Mara Reyes - Resume.pdf`.
- **Direct PDF (`pdf-exporter.ts`)** sends the visible document and layout settings to a dedicated worker. Forme generates a tagged PDF using same-origin fonts. The worker terminates after each attempt, and rendering warnings put the browser print option in the error message.
- **Page breaks** are measured from the formatted resume after its fonts load. When the breaks fall between blocks, Preview positions the same document across separate paper frames. Both PDF paths measure the underlying continuous layout with preview spacing disabled. Browser print applies the breaks through CSS and direct PDF starts a Forme page at each selected block. If a break falls inside a block, Preview keeps its estimated guides and the download directs the user to browser print. The same handoff applies if Forme needs another page. The browser handles fragmentation inside long blocks and applies any custom printer settings.
- **Font preparation (`scripts/prepare-pdf-fonts.mjs`)** converts Noto Sans SC subsets to TrueType and stores the PDF fonts as gzip assets. Vite hashes the generated subset URLs. The worker fetches only the fonts needed for a given resume and decompresses them locally. The build also prepares a Brotli copy of the Forme WebAssembly binary. The PDF worker decompresses it on first use and can fall back to the original binary. Both paths run the same renderer.
- **Library batch downloads** read a snapshot of the selected documents from IndexedDB and call the same file generators as the editor. PDFs measure a temporary, inert resume sheet and reuse one worker and its base fonts for a run. Multiple documents are streamed into a local ZIP with collision-safe filenames. The ZIP code loads on demand, and the job releases its results on close. Failed files can be retried without regenerating successful ones. Selected backups use the same JSON schema as workspace backups.
- **Markdown downloads** use the same visible document structure as plain text and Word. The serializer writes UTF-8 Markdown with headings, lists, and validated links. The editor’s Markdown exporter is cached during offline setup.
- **Cover letter exports** use the same header and paper settings for the selected letter. The Forme worker verifies that a direct letter PDF fits on one page. Browser print uses the workspace’s document sheet. Word, plain text, and Markdown remain available for longer drafts.

---

## 5. Testing & DX Guardrails

- **Unit tests (Vitest):**
  - Zod schema round-trip & malformed JSON import rejection
  - `ats-checker.ts` deterministic rules
  - `resume-repository.ts` CRUD + duplicate + seed behavior (with `fake-indexeddb`)
- **Pre-commit (Lefthook):** Oxlint, Tailwind Lint, and Oxfmt check staged files.
- **Pre-push (Lefthook):** `npm run typecheck` and `npm run test` run in parallel.
- **CI (GitHub Actions):** Node.js 24 runs quality checks, tests, and a production build in separate jobs. A push to `main` deploys the prebuilt Vercel output after all three jobs pass. [Production setup](../README.md#ci-and-production-deployment).

### Theme first paint

The inline script in `index.html` applies the saved theme or current system preference before the workspace loads. IndexedDB remains authoritative. The UI store mirrors the saved theme to `localStorage` when it loads or changes a preference. The mirror holds only the theme choice.

### Web Analytics

After a successful workspace startup from the production homepage, the app loads Vercel Web Analytics and queues a single page view for `/`. That public opening counts even when onboarding opens a sample. The initial URL determines eligibility, so a direct resume link or a later navigation back to the Library generates no page view. Automatic route tracking is disabled. Page views use the canonical homepage URL and require an empty or origin-only referrer. Resume identifiers, content, job descriptions, and editing activity stay in the browser.

The export commands send explicit PostHog events directly to the configured ingest region. Both events include `app = pahina` so reports can filter a shared PostHog project. `download_started` carries `format` (`pdf`, `docx`, `txt`, `md`, or `json`), `source` (`resume_editor`, `cover_letter`, `library`, or `workspace_backup`), and `container` (`file` or `zip`). Library exports count once per Save action, including partial ZIPs. `print_requested` also carries the document source. Draft recovery downloads stay outside telemetry. Requests run only on the canonical production site with a configured token. They skip offline use and browser privacy opt-outs, and use a fresh random ID with person processing and GeoIP disabled.

If startup is still pending after 500 ms, the page shows the animated Pahina splash. A flag in `sessionStorage` limits it to once per tab session. Later loads in that tab show a short text status when startup takes longer than the threshold. The editor becomes interactive as soon as it is ready. Reduced-motion mode shows the brand and status without animation.

### Build and browser caching

React Router Data Mode renders the Library at `/` and loads the editor on demand at `/#/resume/<id>`. One Dexie live query supplies the initial Library summaries and observes subsequent updates through the repository. The editor opens the active document directly and reads summaries when the resume switcher opens. A route blocker flushes pending edits before navigation. Returning to the Library uses client-side navigation and removes the root fragment from the current history entry. Resume IDs in the fragment stay in the browser, so the routes use the existing static HTML entry point.

Vite groups React, workspace data dependencies, and editor drag-and-drop separately. Radix UI code is split according to which routes and features import it. On the first visit to `/`, the workspace loader opens the newly seeded sample and loads the editor. The build adds editor module preloads for bookmarked resumes and likely first visits. The HTML checks the hash and the existing theme mirror to choose those hints. The workspace loader still uses IndexedDB to choose the route. Returning visitors in the Library load the editor when they open a resume. The cover letter workspace and snapshots load when requested and remain available offline after setup. The Inter and Newsreader preloads apply from 48rem upward. Narrow app chrome uses a system sans font. Resume sheets keep their document fonts, and Newsreader still loads for editorial headings. Workspace dialogs and document exporters load on demand. If a lazy feature cannot load, its recovery action flushes the active draft before reloading. Tailwind scans the application source so documentation changes do not add utility CSS.

Vercel revalidates both HTML entry points and `/sw.js`, caches content-hashed assets for one year, and uses shorter lifetimes for icons, font notices, and public metadata. GitHub Actions caches npm downloads by lockfile and uses `npm ci` for installs. The build job caches generated Noto Sans SC subsets by lockfile and preparation script. Vite hashes the resulting bytes independently of the build cache.

The editor keeps Radix keyboard navigation for section and workspace toggles. Their panels render without animation measurements during the first editor commit. The preview stays mounted so browser print can use the document from the mobile Edit tab. The workspace measures pagination synchronously when the preview is visible.

Vite builds the standalone `404.html` alongside `index.html`. Both pages reference content-hashed stylesheets under `/assets/`. Vercel serves the custom 404 for unmatched page requests. The 404 renders with JavaScript disabled.

The cache rules run in Vercel’s `hit` routing phase. Successful static files get the configured cache lifetime. Missing paths, including missing assets, use Vercel’s error-response cache policy.

The production build generates a service worker from the built HTML and module graph. After the first online visit finishes setup, it can reopen the Library and editor with the same release of HTML, modules, styles, and screen fonts. The Library and editor still read and save resumes in IndexedDB. The service worker caches application files only.

The editor’s plain text and Markdown exports and the selected JSON backup workflow are available offline after setup. Browser print uses the cached preview. Direct PDF, Word, and ZIP packaging load on demand. A later offline download can reuse the code and fonts fetched earlier. Direct PDF may need to reconnect to fetch a missing font subset. A new worker waits for open Pahina tabs and installed windows to close before replacing the old release. Unchanged, content-hashed download assets can be reused across releases.

In secure production contexts, app startup captures the browser’s install event. The shared workspace footer invokes the native prompt on click or opens manual Apple instructions. On Android, Chrome can report acceptance before the launcher’s final confirmation, so the footer offers Chrome menu instructions until a standalone launch confirms installation across open tabs or the user confirms it. A fresh browser prompt takes priority over retry instructions. On desktop Chromium, native acceptance hides the action across open tabs. Manual confirmation stays in the browser’s local preferences, and standalone windows always hide the action. The manifest lists the desktop and mobile [install cards](brand.md#brand--icon-asset-inventory-public). Vercel caches them for one day, and the service worker leaves them outside the offline cache.

### Project Agent Skills

Codex loads project skills from [`.agents/skills/`](../.agents/skills/), where
each skill has its own directory. The generated
[`skills-lock.json`](../skills-lock.json) records the upstream sources,
revisions, and content hashes. The `sync-and-push` and `load-project-context`
skills come from [`nmrisrl11/nmrisrl-skills`](https://github.com/nmrisrl11/nmrisrl-skills).

From the repository root, run `npx skills install` to restore the locked
revisions, `npx skills check` to check for updates, or `npx skills update` to
install updates. Oxfmt ignores the generated lockfile.
