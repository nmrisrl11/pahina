# Pahina — v1.0 MVP Specification

> Scope, user workflows, ATS Health Checker rules, keyboard shortcuts, and acceptance criteria for **Pahina v1.0**.

---

## 1. Core Workspace UX

### Top Utility Bar (`data-print-hide="true"`)

- **Left:** Pahina brand mark + **Resume Switcher** dropdown (list all local resumes, `New blank`, `Duplicate & tailor`, `Rename`, `Delete`) + quiet `Saved locally` status.
- **Center/Right:**
  - `Undo` / `Redo` icon buttons (with `Ctrl+Z` / `Ctrl+Y` tooltips)
  - `ATS Check` pill showing live status count (e.g., `ATS · All clear` or `ATS · 2 notes`)
  - `Layout` popover with paper silhouettes for `A4` and `Letter`, type samples, line spacing, and margin guides
  - `Backup` menu (`Export JSON`, `Export All`, `Import JSON`)
  - Theme toggle (`Light` / `Dark` for app UI only)
  - `Export` menu for browser PDF printing, editable Word documents, and UTF-8 plain text

### Split-Pane Workspace

- **Left Pane — Structured Editor (`44–48%` desktop):**
  - Edit the resume title in its heading. The **Resume Switcher** `Rename` action opens the same inline editor.
  - Row and optional section removals ask for confirmation beside the item. Deleting a resume opens an alert dialog.
  - Clean collapsible section cards for:
    1. **Header & Contact** (Name, Headline, Location, Phone, Email, reorderable/toggleable Links)
    2. **Summary** (Auto-growing textarea with a height limit and a live word/character hint)
    3. **Work Experience** (Add/edit/delete roles, drag to reorder roles, drag to reorder bullets, inline `**bold**` syntax support, per-role & per-bullet `EyeIcon`/`EyeOffIcon` visibility toggle)
    4. **Technical Skills** (Grouped rows: Category + comma/tag items, drag to reorder, per-group visibility toggle)
    5. **Education** (Institution, Degree, Dates, optional notes)
    6. **Optional Sections** (`+ Add Section` -> `Projects`, `Certifications`, `Languages`, or `Custom Section` — all reorderable and toggleable in `sectionOrder`)
- **Right Pane — Live Paper Preview (`52–56%` desktop):**
  - Subtle neutral desk surface (`--surface-subtle`) displaying the real-proportion A4/Letter `ResumeSheet` on white paper.
  - Visual page-break indicator line showing where Page 1 ends and Page 2 begins (informational only, hidden in `@media print`).
  - Zoom controls (`Fit`, `75%`, `100%`) and live estimated page count (`1 page`, `2 pages`).
- **Mobile / Narrow Viewports (`< 1024px`):**
  - Segmented `Edit` | `Preview` switcher in the top bar so editing remains comfortable on smaller screens.

---

## 2. Built-in ATS Health Checker (`src/lib/ats-checker.ts`)

A pure, deterministic checklist (zero AI/API calls) that runs live against the visible content of the active resume and surfaces actionable, non-annoying nudges:

| Check                                      | Severity      | Trigger Condition                                                                                       |
| :----------------------------------------- | :------------ | :------------------------------------------------------------------------------------------------------ |
| **Missing core contact info**              | Warning       | `fullName`, `email`, or `location` is empty                                                             |
| **Invalid link URLs**                      | Warning       | Any visible link lacks a valid `https://` / `mailto:` protocol                                          |
| **Summary length**                         | Info          | Summary is over ~75 words (risks turning into a wall of text)                                           |
| **Dense bullet warning**                   | Info          | Any visible bullet exceeds ~240 characters (~3+ lines)                                                  |
| **Too many bullets in one role**           | Info          | Any visible role has more than 7 visible bullets                                                        |
| **Estimated page overflow**                | Warning       | Estimated rendered sheet exceeds 2 pages (or barely spills 1–2 lines onto a new page)                   |
| **Standard headings check**                | Pass / Info   | Confirms standard ATS headings (`Summary`, `Work Experience`, `Technical Skills`, `Education`) are used |
| **Linear reading order & selectable text** | Pass (Always) | Structural guarantee of Pahina's single-column `@media print` engine                                    |

---

## 3. Keyboard Shortcuts

| Shortcut                  | Action                                                                                                   |
| :------------------------ | :------------------------------------------------------------------------------------------------------- |
| `Ctrl+Z` / `Cmd+Z`        | Undo last resume edit (when not overriding native input undo unexpectedly, or via `zundo` state history) |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo                                                                                                     |
| `Ctrl+P` / `Cmd+P`        | Prints the resume sheet with a suggested PDF filename                                                    |

---

## 4. Explicitly Out of Scope for v1.0 (Deferred to Phase 2+)

- No accounts, cloud sync, or backend API
- No AI bullet rewriter / LLM integration
- No multi-column / infographic / photo-heavy templates (intentional: ATS safety first)
- No PWA service worker (`vite-plugin-pwa`) — deferred to Phase 2
- No P2P device sync (`PeerJS`) — deferred to Phase 2
- No WASM direct-download PDF engine (`pdfcn.dev`) — deferred to Phase 2

---

## 5. v1.0 Acceptance Criteria

1. First-time user opens Pahina -> sees a realistic sample resume with live A4 preview and zero login walls.
2. User can duplicate the resume, toggle specific roles/bullets/skills off, reorder items via drag-and-drop, and undo/redo edits seamlessly.
3. Reloading the browser restores all resumes and active settings from Dexie with zero data loss.
4. Exporting JSON produces a clean, Zod-valid `.json` file; importing it on a fresh browser session restores the exact resume(s).
5. **Export → Print / save as PDF** prints the resume sheet with selectable text and clickable hyperlinks in single-column reading order. Word and plain-text exports follow the same visible section order.
6. `oxlint --deny-warnings`, `oxfmt --check`, `tsc -b`, and `vitest run` all pass cleanly.
