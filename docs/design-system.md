# Pahina — Design System & Print Specification

> Defines both the **Application UI** (editor chrome) and the **Resume Sheet** (isolated print-exact document canvas).

---

## 1. Neutral Monochrome Palette (App UI)

Pahina uses a strict neutral monochrome scale inspired by print paper and ink.

### Light Mode (Default)

| Token                  | Hex       | Role                                                        |
| :--------------------- | :-------- | :---------------------------------------------------------- |
| `--background`         | `#FAFAFA` | App shell / workspace desk                                  |
| `--surface`            | `#FFFFFF` | Editor panels, cards, popovers                              |
| `--surface-subtle`     | `#F4F4F5` | Preview desk backdrop behind the paper sheet                |
| `--foreground`         | `#0A0A0A` | Primary headings & ink                                      |
| `--muted-foreground`   | `#52525B` | Secondary labels, helper text (WCAG AA `>= 7.0:1` on white) |
| `--border`             | `#E4E4E7` | Hairline dividers                                           |
| `--input`              | `#D2D2D2` | Quiet form field border on the surface color                |
| `--primary`            | `#18181B` | Primary actions (`Export`, `New resume`)                    |
| `--primary-foreground` | `#FAFAFA` | Text on primary actions                                     |

### Dark Mode

| Token                  | Hex       | Role                                                          |
| :--------------------- | :-------- | :------------------------------------------------------------ |
| `--background`         | `#0A0A0A` | App shell / workspace desk                                    |
| `--surface`            | `#111113` | Editor panels, cards, popovers                                |
| `--surface-subtle`     | `#141416` | Preview desk backdrop (contrasts cleanly with white A4 sheet) |
| `--foreground`         | `#FAFAFA` | Primary headings & ink                                        |
| `--muted-foreground`   | `#A1A1AA` | Secondary labels, helper text (WCAG AA `>= 7.5:1` on dark)    |
| `--border`             | `#27272A` | Hairline dividers                                             |
| `--input`              | `#424242` | Quiet form field border on the surface color                  |
| `--primary`            | `#FAFAFA` | Primary actions                                               |
| `--primary-foreground` | `#0A0A0A` | Text on primary actions                                       |

### Semantic Status Colors (ATS Health Checker & Feedback Only)

- **Pass:** Emerald (`#15803D` light / `#4ADE80` dark)
- **Warn:** Amber (`#B45309` light / `#FBBF24` dark)
- **Danger:** Red (`#B91C1C` light / `#F87171` dark)

---

## 2. UI Typography

Loaded locally via `@fontsource-variable/*` for zero external font flicker and offline readiness:

| Role                    | Font Family      | Package                               | Usage                                                                               |
| :---------------------- | :--------------- | :------------------------------------ | :---------------------------------------------------------------------------------- |
| **Display / Editorial** | `Newsreader`     | `@fontsource-variable/newsreader`     | Brand wordmark, modal/empty-state headlines, subtle editorial headers               |
| **UI Body / Controls**  | `Inter`          | `@fontsource-variable/inter`          | Form inputs, sidebar nav, buttons, labels, ATS hints                                |
| **Monospace / Meta**    | `JetBrains Mono` | `@fontsource-variable/jetbrains-mono` | Page counters (`2 / 2 pages`), keyboard hints (`Ctrl+Z`), dates, JSON/schema badges |

---

## 3. Resume Document Sheet (Isolated Canvas)

The resume sheet is **always** light-mode ink on white paper (`#FFFFFF`), regardless of the app UI theme.

### Sheet Ink Tokens (Independent of App Theme)

- `--sheet-bg`: `#FFFFFF`
- `--sheet-ink`: `#111111` (Name, role titles, section headings, bold keywords)
- `--sheet-ink-secondary`: `#3F3F46` (Summary, bullets, skill values)
- `--sheet-ink-muted`: `#52525B` (Dates, location, contact separators)
- `--sheet-rule`: `#E4E4E7` (1px section underline)

### Sheet Typography Presets (v1.0 MVP)

All presets use clean, ATS-safe, high-legibility font pairings:

1. **Modern Sans (Default)**
   - Headings: `Plus Jakarta Sans` (`600`, `700`)
   - Body: `Inter` (`400`, `500`, `600`)
2. **Editorial Serif**
   - Headings: `Newsreader` (`600`, `700`)
   - Body: `Inter` (`400`, `500`, `600`)
3. **Classic Clean**
   - Headings & Body: `Inter` (`400`, `500`, `600`, `700`) — ultra-neutral Swiss resume look

### Sheet Layout Controls

- **Page style:** Original uses a left-aligned header and light section rules. Classic centers the name, headline, and contact details and uses darker rules beneath the section headings. Both styles keep the existing typography, density, margins, and linear section order.
- **Paper Size:** `A4` (`210mm × 297mm`) | `Letter` (`8.5in × 11in`)
- **Density:** `Compact` (`9.25pt`, `1.42` line-height) | `Balanced` (`9.75pt`, `1.5` line-height — default) | `Airy` (`10.25pt`, `1.56` line-height)
- **Margins:** `Narrow` (`12mm 14mm`) | `Standard` (`15mm 16mm` — default) | `Wide` (`18mm 20mm`)

---

## 4. `@media print` & ATS Invariants

Every print stylesheet rule in `src/styles/print.css` must preserve these invariants:

```css
@page {
	size: A4;
	margin: 15mm 16mm;
}

@page resume-letter {
	size: letter;
	margin: 15mm 16mm;
}

@media print {
	html,
	body {
		background: #ffffff !important;
		color-scheme: light !important;
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}

	/* Hide all editor chrome cleanly */
	[data-print-hide="true"] {
		display: none !important;
	}

	/* Render the resume sheet edge-to-edge inside @page margins */
	[data-resume-sheet="true"] {
		width: auto !important;
		min-height: auto !important;
		margin: 0 !important;
		padding: 0 !important;
		box-shadow: none !important;
		transform: none !important;
	}
}
```

### Critical ATS Rules

- **`h1` spacing:** Always keep `letter-spacing: 0; word-spacing: 0.08em;` on the candidate's name (`h1`) — negative tracking causes PDF OCR/ATS extractors to merge words (e.g., `NomerI.Israel`).
- **Pagination safety:**
  - `h2 { break-after: avoid; page-break-after: avoid; }`
  - `.resume-entry { break-inside: avoid; page-break-inside: avoid; }`
- **Hyperlinks:** Render clean display labels (`nmrisrl.dev`, `github.com/nmrisrl11`) with full `https://` / `mailto:` `href` attributes and zero decorative icons inside link text.
- **No columns / tables for layout:** Strictly linear top-to-bottom block flow so every ATS parses sections in exact reading order.

The print stylesheet uses named pages for paper and margin presets. Preview shows separate A4 or Letter sheets when the breaks fall between document blocks. Page labels sit above the sheets in the workspace. Both PDF exports use those page starts. If a break falls within a long block, Preview shows a continuous sheet with estimated break guides and browser print handles the split.

**Download PDF** uses Forme with embedded fonts. **Print / save as PDF** uses the browser’s `ResumeSheet` layout and handles breaks within long blocks. Printer settings can affect the final pagination.

---

## 5. Interaction & Motion Principles

- **Calm workspace:** No decorative animations, no bounce or press-scale on buttons/rows.
- **Control hierarchy:** Give the main action a strong fill. Supporting actions such as Add section and Choose file use a distinct neutral fill (`--supporting`), and a modest corner radius. Toolbar tools and menu triggers pick up a fill on hover or when open. Fields have a thin neutral border and a stronger keyboard focus outline. Segmented controls share a single tonal track (`--control-track`) with a surface fill on the active option.
- **Scrollbars:** Theme-aware scrollbars use a quiet track and a visible thumb in the workspace and scrollable controls. Touch and forced-colors mode use native scrollbars.
- **Overlay depth:** Dialogs and alert dialogs use a blur-free black backdrop at 40% opacity in light mode and 52% in dark mode. A nested confirmation uses a single tint. Menus and anchored popovers use solid surfaces and shadows to separate them from the workspace.
- **Workspace notices:** Anchor compact notices to the viewport edge on wider screens and use page-width gutters on phones. Notices and the Library selection toolbar share the same shadow. Stack a notice above the toolbar when their widths overlap and there is room above. Success notices clear after five seconds of unpaused time. Hover, keyboard focus, and a hidden tab pause dismissal. Recovery actions stay available until dismissed or resolved.
- **Page-state actions:** Empty, missing-page, and recovery actions share a 10rem minimum width when space allows.
- **Responsive split-pane:**
  - Desktop (`>= 1024px`): Left collapsible editor (`44–48%`) + Right live scaled paper preview (`52–56%`) with zoom controls (`Fit`, `75%`, `100%`).
  - Tablet/Mobile (`< 1024px`): Segmented toggle between `Edit` and `Preview` and compact toolbar actions. The iOS Home Screen app uses a fixed workspace scroll area inset below a solid status-bar strip. Overlay scroll locking leaves that inset in place.
- **Instant feedback:** Inline `Saved locally` subtle status indicator; toast notifications only for explicit user actions (duplicated resume, imported JSON, reset to sample).
