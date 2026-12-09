# Pahina — v1.0 MVP Specification

> Baseline scope, workflows, and acceptance criteria for **Pahina v1.0**. See the [README](../README.md#features) for the current feature set.

---

## 1. Core Workspace UX

### Library

- On the first visit to `/`, Pahina opens a labeled, editable sample in the editor. On later visits to `/`, the **Library** lists titles, last edit dates, and the sample label, with the most recently edited resume first.
- **Search resumes** filters by title. Switch between **Last edited** and **Title A–Z**. The Library keeps the current search and sort when you open a resume and return in the same tab.
- If a search returns no matches, **Clear search** restores the list and returns focus to the search field.
- Use **New blank** or a row’s **Rename**, **Duplicate & tailor**, and **Delete** actions. **Backup** imports JSON and exports the library. Imports made here stay in the library so the user can pick a resume.
- Open a resume at `/#/resume/<id>`. The editor’s **Library** link returns to `/` after pending edits save. If saving fails, the editor offers recovery actions.

### Top Utility Bar (`data-print-hide="true"`)

- **Left:** **Library** link, **Resume Switcher** dropdown (list all local resumes, `New blank`, `Duplicate & tailor`, `Rename`, `Delete`) and a quiet `Saved locally` status.
- **Center/Right:**
  - `Undo` / `Redo` icon buttons (with `Ctrl+Z` / `Ctrl+Y` tooltips)
  - `ATS Check` pill showing live status count (e.g., `ATS · All clear` or `ATS · 2 notes`)
  - `Layout` popover with paper silhouettes for `A4` and `Letter`, type samples, line spacing, and margin guides
  - `Backup` menu (`Export JSON`, `Export All`, `Import JSON`)
  - Theme toggle (`Light` / `Dark` / `System` for app UI only)
  - `Export` menu for direct PDF downloads, browser printing, editable Word documents, and UTF-8 plain text. Longer downloads show format-specific progress. **Download started** appears when the browser takes over.

### Split-Pane Workspace

- **Left Pane — Structured Editor (`44–48%` desktop):**
  - Edit the resume title in its heading. The **Resume Switcher** `Rename` action opens the same inline editor.
  - Use **Rename section** in a section’s menu to edit its heading. Existing resumes and backups retain their saved headings.
  - Row and optional section removals ask for confirmation beside the item. Deleting a resume opens an alert dialog.
  - Clean collapsible section cards for:
    1. **Header & Contact** (Name, Headline, Location, Phone, Email, reorderable/toggleable Links)
    2. **Summary** (Auto-growing textarea with a height limit and a live word/character hint)
    3. **Work Experience** (Add/edit/delete roles, drag to reorder roles, drag to reorder bullets, inline `**bold**` syntax support, per-role & per-bullet `EyeIcon`/`EyeOffIcon` visibility toggle)
    4. **Skills** (Grouped rows: Category + comma/tag items, drag to reorder, per-group visibility toggle)
    5. **Education** (Institution, Degree, Dates, optional notes)
    6. **Optional Sections** (`+ Add Section` -> `Projects`, `Certifications`, `Languages`, or `Custom Section` — all reorderable and toggleable in `sectionOrder`)
- **Right Pane — Live Paper Preview (`52–56%` desktop):**
  - Subtle neutral desk surface (`--surface-subtle`) displaying the real-proportion A4/Letter `ResumeSheet` on white paper.
  - Numbered, screen-only page-break guides. Both PDF paths use the same page starts where breaks fall between document blocks.
  - Zoom controls (`Fit`, `75%`, `100%`) and live estimated page count (`1 page`, `2 pages`).
- **Mobile / Narrow Viewports (`< 1024px`):**
  - Segmented `Edit` | `Preview` switcher in the top bar so editing remains comfortable on smaller screens.

---

## 2. Built-in ATS Health Checker (`src/lib/ats-checker.ts`)

A pure, deterministic checklist (zero AI/API calls) that runs live against the visible content of the active resume and surfaces actionable, non-annoying nudges:

| Check                                      | Severity      | Trigger Condition                                                                                                 |
| :----------------------------------------- | :------------ | :---------------------------------------------------------------------------------------------------------------- |
| **Missing core contact info**              | Warning       | `fullName`, `email`, or `location` is empty                                                                       |
| **Invalid contact email**                  | Warning       | The Email field contains a value that cannot be used as an email link                                             |
| **Invalid link URLs**                      | Warning       | Any visible link lacks a valid `https://` / `mailto:` protocol                                                    |
| **Summary length**                         | Info          | Summary is over ~75 words (risks turning into a wall of text)                                                     |
| **Dense bullet warning**                   | Info          | Any visible bullet exceeds ~240 characters (~3+ lines)                                                            |
| **Too many bullets in one role**           | Info          | Any visible role has more than 7 visible bullets                                                                  |
| **Estimated page overflow**                | Warning       | Estimated rendered sheet exceeds 2 pages (or barely spills 1–2 lines onto a new page)                             |
| **Standard headings check**                | Pass / Info   | Checks for `Summary`, `Work Experience`, `Skills` or `Technical Skills`, and `Education` in visible core sections |
| **Linear reading order & selectable text** | Pass (Always) | The template uses selectable text and places visible content in single-column reading order                       |

### Job Keywords

- From **ATS Check**, choose **Match job keywords** and paste a job description. The matcher lists terms found in visible resume content and terms that are missing.
- It skips common filler words and URLs, compares whole terms case-insensitively, and keeps common technical punctuation. It shows up to 30 terms by frequency. The pasted text lives in the current editor’s memory.

---

## 3. Keyboard Shortcuts

| Shortcut                  | Action                                                                                                   |
| :------------------------ | :------------------------------------------------------------------------------------------------------- |
| `Ctrl+Z` / `Cmd+Z`        | Undo last resume edit (when not overriding native input undo unexpectedly, or via `zundo` state history) |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo                                                                                                     |
| `Ctrl+P` / `Cmd+P`        | Prints the resume sheet with a suggested PDF filename                                                    |

---

## 4. Outside the v1.0 Scope

- No accounts, cloud sync, or backend API
- No AI bullet rewriter / LLM integration
- No multi-column / infographic / photo-heavy templates (intentional: ATS safety first)
- Offline editing, installation, and one-time device transfer were added after v1. See the [post-MVP roadmap](roadmap.md#phase-2--offline-pwa--one-time-device-transfer).
- Library batch deletion, core section reordering, and a paginated paper preview are in the [post-MVP roadmap](roadmap.md#phase-4--quality-of-life--job-hunting-tools).

---

## 5. v1.0 Acceptance Criteria

1. First-time user opens Pahina and can edit a labeled sample with a live A4 preview. **Library** returns them to `/`.
2. User can duplicate the resume, toggle specific roles/bullets/skills off, reorder items via drag-and-drop, and undo/redo edits seamlessly.
3. Reloading the browser restores all resumes and active settings from Dexie with zero data loss.
4. Exporting JSON produces a clean, Zod-valid `.json` file; importing it on a fresh browser session restores the exact resume(s).
5. **Export → Download PDF** saves a tagged PDF with selectable text and clickable links in single-column reading order. **Print / save as PDF** uses the browser’s print layout. Word and plain-text exports follow the same visible section order.
6. `oxlint --deny-warnings`, `oxfmt --check`, `tsc -b`, and `vitest run` all pass cleanly.
