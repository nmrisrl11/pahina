# Pahina — Post-MVP Roadmap

> Planned phases after **v1.0 MVP** ships cleanly. Keep v1.0 focused and only pull these in once the core editing + print experience is rock-solid.

---

## Recommended next work

1. **Installed-app verification.** Finish the Android and iPhone device pass, including canceling installation, reopening offline, and recovering an open draft across an update.
2. **Device transfer verification.** Test one-scan pairing, typed codes, and conflict choices on physical devices on the same and separate networks. Include a connection failure and the offline JSON backup path.

Keep resume import deferred until it saves time over entering the same resume directly in the editor.

## Phase 2 — Offline PWA & P2P Device Sync

Inspired by the proven local-first patterns in **Sulok** and **DayBook**:

### 2.1 Offline editing and installation (implemented)

- After the first online visit finishes offline setup, reopen the Library and edit, preview, and save resumes offline.
- Cache editor assets and self-hosted screen fonts during setup. Load the PDF renderer and PDF fonts on demand and reuse assets already cached by earlier downloads.
- Let open tabs finish on their current release. Show a notice when an update is ready to use on reopening.
- Offer installation on request through the shared workspace footer. Use native prompts with illustrated desktop and mobile cards when supported and show manual Home Screen or Dock instructions on Apple devices. Hide install actions in installed windows.
- Keep installation reachable when Android’s launcher confirmation is canceled. Show Chrome menu steps until Pahina opens from the home screen, the user confirms it, or Chrome offers a fresh native prompt.

### 2.2 One-time device transfer (prototype)

- Start from **Transfer** in the Library or **Send to another device** for an existing selection. Scan one QR or enter the short pairing code. PeerJS Cloud sets up a one-time WebRTC connection, and the receiver waits for review before writing to IndexedDB. Use JSON backup when the devices are offline.
- Match resumes by ID and compare their content. If versions differ, offer **Keep this device’s version**, **Use incoming version**, and **Keep both versions**. Identical content is skipped.

---

## Phase 3 — Direct PDF export (implemented)

- **Export → Download PDF** renders a tagged PDF locally in a Forme worker. It preserves selectable text, standard headings, clickable links, the visible section order, and A4 or Letter paper size.
- Direct PDF uses embedded fonts and follows the preview’s page starts between document blocks. Browser print is available when a long block needs to split, the direct renderer cannot fit the same page starts, or the PDF fonts cannot render the text.

---

## Phase 4 — Quality-of-Life & Job-Hunting Tools

- **Markdown Export (implemented):** Download visible content with headings, bullets, and links alongside plain text in the editor and in Library downloads.
- **Job description keyword matcher (implemented in v1):** Compare a pasted job description with visible resume content from **ATS Check**. The comparison runs locally in the browser.
- **Cover Letter Sheet:** Companion single-page cover letter sharing the exact same header, typography preset, and ink tokens as the active resume.
- **Snapshot History (implemented):** Save and delete named versions locally, compare section and bullet changes, and restore a version as a separate Library copy. Compare paper layouts with synchronized desktop previews or a Before/After switch on phones.

### Library multi-select and batch deletion (implemented)

- Select individual resumes beside the row menu or use **Select all** above the list. When more matching resumes are available, the checkbox names how many it selects, such as **Select 60**. On wide mouse-first layouts, row checkboxes appear on hover or focus and stay visible once a selection starts. Touch and narrow layouts show them by default. The selection bar stays within reach while scrolling and lets users clear the selection or review the resumes before deleting. Selections carry across **Show more** and sorting, and clear when the search changes. The count includes selections that sorting moved outside the shown rows.
- One IndexedDB transaction deletes the selected resumes and their Library summaries and clears the last-active setting if it points to a deleted resume. If another tab tries to save a deleted resume, the editor keeps its draft available to export.

### Library batch downloads and selected backups (implemented)

- Select resumes in the Library and choose **Export & send**. PDF, Word, plain-text, and Markdown batches produce one ZIP when several resumes are selected. Save successful files and retry recoverable failures. Resumes that need the browser-print fallback can be opened individually.
- **Backup selected (.json)** saves complete selected resumes, including hidden content and layout settings, using the existing importable backup format.
- The selection toolbar groups **Clear** with the count and makes **Export & send** the primary action. It uses one row on wider screens and separates selection controls from file actions on phones.

### Resume section reordering (implemented)

- **Reorder sections** in the **Sections** heading opens a compact list in the editor. Use the grips or the up and down buttons to move core and optional sections. The pinned Header & Contact row stays first.
- Each completed move is undoable. Preview, both PDF paths, Word, and plain text follow the saved order of visible sections. JSON backups also retain the positions of hidden sections.

### Paginated paper preview (implemented)

- Preview shows separate A4 and Letter sheets with page labels outside the resume content. Fit, 75%, and 100% zoom keep the same page starts.
- Preview and both PDF paths use the same starts for breaks between blocks. For a break inside a long entry or paragraph, Preview shows estimated guides and browser print handles the split. Custom printer settings can change the result.
