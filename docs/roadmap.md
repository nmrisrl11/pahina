# Pahina — Post-MVP Roadmap

> Planned phases after **v1.0 MVP** ships cleanly. Keep v1.0 focused and only pull these in once the core editing + print experience is rock-solid.

---

## Phase 2 — Offline PWA & P2P Device Sync

Inspired by the proven local-first patterns in **Sulok** and **DayBook**:

### 2.1 PWA Offline Install (`vite-plugin-pwa`)

- Add `vite-plugin-pwa` with a service worker for offline use of the app shell, editor, and self-hosted fonts. The MVP already has a web manifest and app icons.
- Verify which document exports are available offline. Give the PDF worker, WebAssembly, and the font subsets an explicit caching policy.
- Show a subtle non-intrusive update toast when a new build is available.

### 2.2 Peer-to-Peer Device Sync (`PeerJS` / WebRTC)

- Allow syncing resumes directly between desktop and phone/laptop via a short ephemeral room code / QR code (no cloud server storing personal PII).
- Reuse the conflict-safe merge strategy: compare `updatedAt` per resume ID and offer side-by-side "Keep Local / Keep Incoming / Duplicate Both" on conflict.

---

## Phase 3 — Direct PDF export (implemented)

- **Export → Download PDF** renders a tagged PDF locally in a Forme worker. It preserves selectable text, standard headings, clickable links, the visible section order, and A4 or Letter paper size.
- The PDF renderer uses embedded fonts and can paginate differently from the browser. The browser print option is available for matching the print layout or exporting text the PDF fonts cannot render.

---

## Phase 4 — Quality-of-Life & Job-Hunting Tools

- **Markdown Export:** Export visible content with headings, bullets, and links for editing in Markdown tools. Word and plain-text downloads are available in the Export menu.
- **Job Description Keyword Matcher (Local-Only):** Paste a job description locally in the browser and highlight which keywords already appear in your visible resume vs. which ones are missing (pure client-side tokenization, zero external API calls).
- **Cover Letter Sheet:** Companion single-page cover letter sharing the exact same header, typography preset, and ink tokens as the active resume.
- **Snapshot History:** Named point-in-time snapshots inside Dexie (e.g., `"Before 2026 Q4 refresh"`) with visual diffing.
