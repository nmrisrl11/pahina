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
- Direct PDF uses embedded fonts and follows the preview’s page starts between document blocks. Browser print is available when a long block needs to split, the direct renderer cannot fit the same page starts, or the PDF fonts cannot render the text.

---

## Phase 4 — Quality-of-Life & Job-Hunting Tools

- **Markdown Export:** Export visible content with headings, bullets, and links for editing in Markdown tools. Word and plain-text downloads are available in the Export menu.
- **Job description keyword matcher (implemented in v1):** Compare a pasted job description with visible resume content from **ATS Check**. The comparison runs locally in the browser.
- **Cover Letter Sheet:** Companion single-page cover letter sharing the exact same header, typography preset, and ink tokens as the active resume.
- **Snapshot History:** Named point-in-time snapshots inside Dexie (e.g., `"Before 2026 Q4 refresh"`) with visual diffing.

### Library multi-select and batch deletion

- Add a **Select** mode with row checkboxes, a selected count, and **Delete selected**. Scope selection to the rows the user has revealed. Keep selections when they reveal more rows or change sort order, and clear them when the search changes.
- Confirm the count and delete the selected resume IDs and their summaries in one IndexedDB transaction. Clear the last-active resume setting if its resume was deleted.
- Verify keyboard and touch selection, canceling confirmation, deleting the final resume, and deleting a resume that is open in another tab. Check that a conflicting autosave retains its draft for recovery.

### Resume section reordering

- Add a grip in each movable section header that moves the whole panel using a pointer, touch, or keyboard. Keep Header & Contact first. Decide whether optional sections can move between core sections when defining the new order rules.
- Today, only optional sections reorder. Update the editor, schema, and fixed-order documentation together when core section reordering is implemented. Preserve the order of existing resumes and backups on import and reload.
- Verify that each move is undoable, retains standard section headings, and produces the same single-column reading order in Preview, both PDF paths, Word, and plain text.

### Paginated paper preview

- Revisit separate A4 and Letter page frames if users still struggle to locate page starts with the numbered v1 guides. Keep page labels outside the resume content and support Fit, 75%, and 100% zoom.
- Use the same page starts for Preview and both PDF paths when breaks fall between document blocks. Define how Preview represents oversized blocks that browser print can split and how it describes estimates when printer settings change the result.
- Compare A4 and Letter across margins, densities, and font presets. Include a break between roles, a heading kept with its first entry, and an entry longer than one page. Verify selectable text, links, and reading order in both PDFs.
