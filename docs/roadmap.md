# Pahina — Post-MVP Roadmap

> Planned phases after **v1.0 MVP** ships cleanly. Keep v1.0 focused and only pull these in once the core editing + print experience is rock-solid.

---

## Phase 2 — Offline PWA & P2P Device Sync

Inspired by the proven local-first patterns in **Sulok** and **DayBook**:

### 2.1 PWA Offline Install (`vite-plugin-pwa`)

- Add `vite-plugin-pwa` with precached static assets + self-hosted `@fontsource-variable/*` fonts so Pahina works 100% offline as an installable desktop/mobile app.
- Show a subtle non-intrusive update toast when a new build is available.

### 2.2 Peer-to-Peer Device Sync (`PeerJS` / WebRTC)

- Allow syncing resumes directly between desktop and phone/laptop via a short ephemeral room code / QR code (no cloud server storing personal PII).
- Reuse the conflict-safe merge strategy: compare `updatedAt` per resume ID and offer side-by-side "Keep Local / Keep Incoming / Duplicate Both" on conflict.

---

## Phase 3 — Direct 1-Click PDF Exporter (`pdfcn.dev` Evaluation)

- Implement a second `ResumeExporter` adapter (`src/lib/exporters/pdfcn-exporter.ts`) using **`pdfcn.dev`** (`@pdfcn/forme` or `@pdfcn/takumi` Rust/WASM engine) if 1-click direct `.pdf` download (bypassing the browser Print dialog) is desired.
- **Validation gate before enabling:** Exported PDF must pass the same OCR & ATS checks as the v1.0 `@media print` engine (100% linear text extraction, clean `h1` word spacing, clickable hyperlinks, and exact A4/Letter pagination).
- Verify exact Unicode text extraction, including names with accented characters and body text with mixed scripts. The browser-side Forme probe extracted accented Latin text. Its standard fonts lacked Chinese glyphs, and page breaks differed from the print preview.

---

## Phase 4 — Quality-of-Life & Job-Hunting Tools

- **Markdown Export:** Export visible content with headings, bullets, and links for editing in Markdown tools. Word and plain-text downloads are available in the Export menu.
- **Job Description Keyword Matcher (Local-Only):** Paste a job description locally in the browser and highlight which keywords already appear in your visible resume vs. which ones are missing (pure client-side tokenization, zero external API calls).
- **Cover Letter Sheet:** Companion single-page cover letter sharing the exact same header, typography preset, and ink tokens as the active resume.
- **Snapshot History:** Named point-in-time snapshots inside Dexie (e.g., `"Before 2026 Q4 refresh"`) with visual diffing.
