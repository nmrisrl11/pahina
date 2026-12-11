# Pahina — Agent Instructions (`AGENTS.md`)

> **Pahina** (_pa-HI-na_, Filipino for "page") is a local-first, ATS-friendly resume builder built with React, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, Dexie, Zustand, and Zod.
>
> **Tagline:** _Your career, cleanly typeset._

---

## Documentation Map

Read the relevant doc before scaffolding or implementing any feature:

| Document                      | Purpose                                                                                                                                       |
| :---------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/brand.md`               | Brand identity, naming, voice, copywriting, and product philosophy                                                                            |
| `docs/design-system.md`       | Neutral monochrome palette, UI typography (`Newsreader` + `Inter` + `JetBrains Mono`), A4/Letter sheet presets, and `@media print` invariants |
| `docs/architecture.md`        | Tech stack, folder structure, Dexie + Zustand (`zundo`) state flow, modular PDF exporter boundary, and DX guardrails                          |
| `docs/data-schema.md`         | Zod schemas, TypeScript domain types, Dexie tables/migrations, and JSON import/export envelope                                                |
| `docs/mvp.md`                 | v1.0 MVP scope, split-pane UX, ATS Health Checker rules, and acceptance criteria                                                              |
| `docs/implementation-plan.md` | Phased v1.0 implementation guidelines, target files, performance/SEO checklist, and phase exit criteria for AI agents                         |
| `docs/roadmap.md`             | Post-MVP phases (offline installation, peer-to-peer device transfer, and job-hunting tools)                                                   |

---

## Core Architectural Rules

1. **100% Local-First & Privacy-First:**
   - No Pahina backend servers, user accounts, cloud databases, or PII telemetry. One-time device transfer uses PeerJS Cloud to connect devices and an encrypted WebRTC data channel to send resumes.
   - Production export analytics sends only fixed categories and a fresh random event ID. Keep document data, filenames, identifiers, and editing activity out of telemetry. Follow the [analytics release guide](docs/analytics.md) when changing capture or production configuration.
   - All user resumes live strictly in the browser's IndexedDB (`Dexie`) with explicit JSON export/import backups.
   - First-time visitors receive a realistic **sample resume** (clearly labeled as sample data) so the app is immediately usable as a public indie product.

2. **Strict Separation Between App Chrome & Resume Sheet:**
   - The **editor UI** uses Tailwind CSS v4 + shadcn/ui + light/dark mode (`Newsreader` + `Inter` + `JetBrains Mono`).
   - The **resume document sheet** (`ResumeSheet`) uses the same isolated white-paper canvas and typography on screen and in browser print (`@page`, `@media print`). Both PDF paths use the preview’s page starts between document blocks. The browser handles fragmentation inside long blocks and custom print settings.

3. **ATS-Safe Print Invariants (Never Break These):**
   - Single-column, strictly linear DOM reading order. Header & Contact always comes first, followed by sections in the saved order. New resumes start with Summary, Work Experience, Skills, and Education.
   - Never rasterize text into images (`html2canvas` / `jsPDF` are forbidden).
   - Keep `h1` `letter-spacing: 0` (or positive) with explicit `word-spacing` so PDF OCR / ATS extractors never collapse spaces in the candidate's name.
   - Use real `<a href="...">` links, real `<ul><li>` lists, and semantic headings. Default to `Summary`, `Work Experience`, `Skills`, and `Education`. The ATS checker also accepts `Technical Skills` for Skills.
   - Apply `break-inside: avoid` on individual role/entry blocks and `break-after: avoid` on section headings.

4. **Data Layer & State Discipline:**
   - Never call `db.*` directly inside React UI components — route all IndexedDB operations through repository modules under `src/db/repositories/`.
   - Validate all external inputs (JSON imports, form submissions, schema migrations) with **Zod** (`src/schemas/`).
   - Keep active editing state + undo/redo history in **Zustand + `zundo`** (`src/stores/`), debouncing writes back to Dexie cleanly.

5. **UI, Accessibility & Styling Conventions:**
   - **Lucide icons:** Always import with the `Icon` suffix (e.g., `PlusIcon`, `Trash2Icon`, `EyeIcon`, `EyeOffIcon`, `PrinterIcon`, `GripVerticalIcon`).
   - **WCAG AA contrast:** Keep readable text at full `text-muted-foreground` or stronger; never apply sub-AA opacity modifiers (`/60`, `/75`) to readable copy.
   - **Restrained motion:** Use `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`), fast transitions (`150–200ms`), exact properties (never `transition-all`), and respect `prefers-reduced-motion`.
   - **CSS organization:** Keep `src/styles/` modular (`tokens.css`, `base.css`, `print.css`, `scrollbars.css`) imported from `src/index.css`.

6. **DX & Quality Guardrails:**
   - Lint & format with **OXC** (`oxlint --deny-warnings`, `oxfmt --check`), typecheck with `tsc -b`, and unit test core schemas, repositories, and ATS checks with **Vitest**.
