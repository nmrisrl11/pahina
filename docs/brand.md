# Pahina — Brand Foundation

> Founding identity, naming rationale, product voice, and visual direction for **Pahina**.

---

## The Idea

Updating a resume shouldn't require fighting Word margins, paying a subscription to unlock a PDF export, or handing personal contact details to a SaaS account.

Not an AI resume-spam generator.
Not a bloated template marketplace.
Not another SaaS behind a paywall.

Just a quiet, precise typesetting desk for your career — local-first, private by default, and engineered to pass ATS parsers cleanly.

**Write once. Tailor fast. Print clean.**

---

## The Name

**Pahina** — /paˈhi.na/ (pa-HI-na)

A Filipino (Tagalog) word meaning **"page"** (from Spanish _página_).

**Why Pahina works:**

- Literally means **page** — the core unit of a clean, scannable resume.
- Pairs naturally with **Sulok** (_corner_) and **DayBook** in the same indie local-first product family.
- Short (6 letters), phonetic, easy to pronounce globally, and completely free of generic `"ResumeAI / CVPro"` clichés.
- The production origin **`pahina-app.vercel.app`** follows the naming used by Sulok. A stable origin lets returning browsers find their local IndexedDB data.

---

## Product Positioning

| Attribute             | Value                                                                                                                                               |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App Name**          | Pahina                                                                                                                                              |
| **Title Tag**         | `Pahina — ATS-Friendly Resume Builder`                                                                                                              |
| **Tagline / Slogan**  | `Your career, cleanly typeset.`                                                                                                                     |
| **Short Description** | A local-first, ATS-friendly resume builder with live A4/Letter preview, instant tailoring toggles, and direct PDF export. No accounts, no paywalls. |
| **Audience**          | People across industries and career stages who want full ownership of their resume data and crisp, recruiter-ready typography.                      |
| **Privacy Model**     | 100% browser-local (IndexedDB + JSON backup). Ships with a realistic sample resume for first-time visitors.                                         |

---

## Brand Personality

Pahina should feel:

- **Calm** — zero visual noise, no upsell banners, no flashy gradients
- **Editorial** — Swiss print sensibility, disciplined hierarchy, generous whitespace
- **Precise** — exact A4/Letter proportions, crisp hairlines, predictable pagination
- **Honest** — grounded copy, no inflated claims, no dark patterns
- **Fast** — instant local saves, keyboard-friendly editing, zero loading spinners

---

## Brand Voice & Microcopy

| Context                   | Copy                                                                     |
| :------------------------ | :----------------------------------------------------------------------- |
| Primary CTA (Export)      | `Export`                                                                 |
| Library page and link     | `Library`                                                                |
| Duplicate for tailoring   | `Duplicate & tailor`                                                     |
| Visibility toggle tooltip | `Hide on this resume` / `Show on this resume`                            |
| Sample data banner        | `This resume started as a sample. Edit it or start a new one.`           |
| Empty workspace heading   | `No resumes yet`                                                         |
| Empty workspace message   | `Have a backup? Import it from the Backup menu.`                         |
| Save status indicator     | `Saved locally`                                                          |
| Privacy footer note       | `A free ATS-friendly resume builder. Your resumes stay in this browser.` |

---

## Visual Identity Summary

- **Color Philosophy:** Strict neutral monochrome (zinc/stone grayscale) in both light and dark UI modes. Semantic accents are used _only_ for status cues (e.g., emerald for ATS pass, amber for ATS warning, red for destructive confirmation).
- **UI Typography:** `Newsreader` (display/editorial serif) + `Inter` (UI sans) + `JetBrains Mono` (metadata/shortcuts/ATS metrics).
- **Logo Mark (Finalized — Ribbon-Fold `P` + Period):** Two interlocking folded paper planes forming a geometric **`P`** paired with a typesetter's full-stop dot (`#FAFAFA` + `#71717A` on `#0A0A0A` dark badge; inverted `#0A0A0A` + `#A1A1AA` on `#FAFAFA` light badge). Visual reference saved at `docs/assets/brand-sheet.png`.

### Brand & Icon Asset Inventory (`public/`)

The social card and both README banners share the Pahina wordmark, the line “Local-first · ATS checks · PDF & Word,” and a generic single-column resume mockup on a grid.

| Path                                 | Size / Format                 | Usage                                         |
| :----------------------------------- | :---------------------------- | :-------------------------------------------- |
| `public/favicon.svg`                 | `64×64` SVG                   | Browser favicon and dark rounded-square badge |
| `public/favicon.ico`                 | `16 / 32 / 48` multi-size ICO | Legacy browser & Windows tab favicon          |
| `public/apple-touch-icon.png`        | `180×180` PNG                 | iOS home screen icon                          |
| `public/og-image.jpg`                | `1200×630` JPEG               | Open Graph & Twitter social sharing card      |
| `public/icons/favicon-16x16.png`     | `16×16` PNG                   | Small PNG favicon fallback                    |
| `public/icons/favicon-32x32.png`     | `32×32` PNG                   | Standard PNG favicon fallback                 |
| `public/icons/icon-192.png`          | `192×192` PNG                 | Web app manifest / Android icon               |
| `public/icons/icon-512.png`          | `512×512` PNG                 | High-res PWA / splash icon                    |
| `public/icons/icon-maskable-512.png` | `512×512` PNG                 | Full-bleed safe-zone padded maskable PWA icon |

Chrome’s install gallery uses four illustrated PNGs specified in the [web manifest](../public/site.webmanifest). Desktop cards are 1280 × 800 and mobile cards are 390 × 844. Each pair shows resume creation and the Library with generic content, using Pahina’s paper, typography, and monochrome palette.

### Documentation & Repository Assets (`docs/assets/`)

The workspace renders the standalone symbol inline. The [brand originals](assets/brand/) include the light badge, both standalone symbols, and both horizontal wordmarks.

| Path                                          | Size / Format   | Usage                                      |
| :-------------------------------------------- | :-------------- | :----------------------------------------- |
| `docs/assets/brand-sheet.png`                 | PNG             | Brand & icon system visual reference sheet |
| `docs/assets/pahina-readme-banner-light.webp` | `1280×720` WebP | GitHub README cover banner for light mode  |
| `docs/assets/pahina-readme-banner-dark.webp`  | `1280×720` WebP | GitHub README cover banner for dark mode   |
