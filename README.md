<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/pahina-readme-banner-dark.webp" />
  <img src="docs/assets/pahina-readme-banner-light.webp" alt="Pahina — Your career, cleanly typeset. Local-first, ATS-safe resume builder." />
</picture>

# Pahina

**Your career, cleanly typeset.**

Pahina is a local-first resume builder designed for applicant tracking systems (ATS). Write a resume in a structured editor, tailor copies for different roles, and export a clean PDF with selectable text and clickable links. Your browser stores your resumes and preferences. Move your work with a one-time device transfer or a JSON backup.

_Pahina_ (pa-HI-na) means “page” in Filipino. The name reflects the app’s focus on a single-column resume with readable typography and predictable paper dimensions.

## Features

| Feature                    | What you can do                                                                                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structured editing         | Edit contact information, a summary, work experience, skills, and education. Add projects, certifications, languages, or a custom section.                                                |
| Library                    | Search and sort saved resumes, rename or duplicate a resume, and select multiple resumes to delete together.                                                                              |
| Tailoring controls         | Reorder sections, entries, and bullets with a mouse, touch, or keyboard. Hide sections, entries, and bullets you want to keep for another application.                                    |
| Live paper preview         | Choose A4 or Letter, a typography preset, density, and margins. Review the result at Fit, 75%, or 100% zoom.                                                                              |
| Cover letter               | Save multiple named letters per resume and export the selected letter with matching header and layout.                                                                                    |
| ATS Health Checker         | Review missing contact information, invalid links, nonstandard headings, long summaries and bullets, and estimated page overflow. Findings can take you to the relevant field or preview. |
| Job keyword matching       | Compare a pasted job description with the visible content in your resume. Review terms that appear and terms that are missing.                                                            |
| Local autosave and history | Save drafts in IndexedDB and undo or redo edits in the active resume.                                                                                                                     |
| Resume snapshots           | Save named versions, compare content and page breaks, restore as a copy, and keep history in JSON backups.                                                                                |
| Export and backup          | Download PDF, Word, plain text, or Markdown, or print from the Export menu. Save and restore JSON backups from the Backup menu.                                                           |
| Device transfer            | Pair two devices with a QR scan or short code, then review incoming resumes, snapshots, and conflicts before importing.                                                                   |
| Responsive workspace       | Edit beside the preview on desktop and switch between Edit and Preview on smaller screens. The workspace supports light, dark, and system themes.                                         |

## Use Pahina

On your first visit, Pahina opens an editable sample in the resume editor. It picks at random from five fictional resumes across different fields and career stages. Your workspace keeps that sample and any edits between visits. Use **New resume** in the Library to start another resume.

1. Open [Pahina](https://pahina-app.vercel.app/) and try editing the sample. Use **Library** in the editor to return to `/`. On later homepage visits, use **Search resumes** to find a title or switch from **Last edited** to **Title A–Z**. Choose **New resume** to start another resume, or use a row menu to rename, duplicate, or delete one. To delete several, check individual rows or use the selection checkbox above the list, then review the selection before confirming **Delete**.
2. Fill in your sections. Use a section’s **Rename section** action to change its heading. Use the eye controls to hide details you want to keep for another application. Open **Reorder sections** to move sections with a grip or the up and down buttons. **Header & Contact** stays first.
3. Open **Layout → Page style** to switch between **Original** and **Classic**. Classic centers the name and contact header and uses darker rules beneath section headings. Layout also controls paper size, typography, density, and margins. Preview shows separate sheets when page breaks fall between content blocks. Check **ATS** for feedback before exporting. Choose **Match job keywords** within ATS to compare a job description with your resume.
4. Open **Export → Download PDF** to save a PDF directly. Both PDF options use the preview’s page starts when its breaks fall between document blocks. Use **Print / save as PDF** for a break inside a long block, a download that can’t match the preview, or unsupported text. Choose **Word (.docx)**, **Plain text (.txt)**, or **Markdown (.md)** to edit a copy outside Pahina. Markdown keeps visible section order, headings, bullets, and links.
5. Use **Backup → Export JSON** in the editor for the active resume or **Backup → Export all** for every resume in the workspace.

In the Library, select resumes and open **Export & send** in the selection toolbar to export PDF, Word, plain text, or Markdown. A single resume downloads as a file. Multiple selections produce one ZIP. You can save the files that finished and retry recoverable failures. Choose **Backup selected (.json)** in the same menu to save a restorable backup of the selected resumes, including hidden content, layout settings, cover letters, and saved snapshots. **Clear** deselects the resumes.

### Start from a template

In the Library, open **New resume** and select **Original** for a blank resume, **Early Career** for an Education-first starter, or **Try a sample** for a completed fictional example. Early Career uses the Classic page style and includes editable sample contact details. Use **Layout → Page style** to change the look while keeping your section order and content.

### Write a cover letter

Open the resume title menu and choose **Cover letter**. Choose **New letter**, give it a job-specific name, and write your letter. Use **Saved letters** to switch between drafts for the same resume. Each letter uses the resume’s header, paper size, typography, density, and margins. The **Export** menu offers Word, plain text, and Markdown for any nonempty letter. **Download PDF** and **Print / save as PDF** are available when the letter fits on one page.

### Transfer resumes between devices

1. In the Library’s top bar, open **Transfer → Send** and choose which resumes to send. If you already selected them in the Library, use **Export & send → Send to another device**.
2. On the other device, open **Transfer → Receive** and scan the QR code once. You can also enter the eight-character pairing code, check that the verification number matches on both screens, and approve on the sender.
3. Review the incoming resumes. When a resume with the same ID has different content, compare the two versions and choose which to keep. **Import resumes** saves the reviewed selection.

Both devices need internet access. PeerJS Cloud connects the devices, and an encrypted WebRTC channel sends the full resumes, including hidden content. A TURN server can relay the encrypted traffic if a direct connection fails. Keep the pairing screen open for the recipient. The code expires after three minutes.

Transferred resumes include their saved cover letters. When both devices support snapshot history, the review lists incoming snapshots by name and date. **Use incoming version** adds missing snapshots to the existing history. **Keep both versions** attaches the incoming history to the received copy. You can also import missing snapshots for a resume that already matches. Transfers still work with older versions that do not support snapshot history.

For offline transfers, use **Backup selected (.json)** on the sender and **Backup → Import JSON** on the receiver. The JSON backup includes saved cover letters and snapshot history.

### Save a named version

Open the resume title menu and choose **Snapshots**. Enter a name of 3–80 characters and choose **Save snapshot**. Select a saved version to preview it with its original layout. Use **Compare** to review it against the current draft, **Restore as copy** to add an independent resume to the Library, or **Delete** to remove that version from the history.

In comparison, the desktop previews scroll together and share a zoom control for inspecting paper layouts and page breaks. On narrow screens, switch between **Before** and **After**. Expand **Content changes** to review section and bullet edits.

A restored copy starts with an empty snapshot history. Deleting a resume also removes its snapshot history. Copies already restored from those snapshots stay in the Library. JSON backups save snapshot history with each backed-up resume.

### Work offline

On an online visit, wait for **Pahina is ready to use offline**. You can then reopen the Library, edit and preview resumes, and save changes without a connection. The same setup works in the browser and in an installed Pahina window. The editor supports plain text, Markdown, and browser print offline. JSON backup and import also work offline, including backups of selected resumes. Direct PDF, Word, and batch ZIP packaging load on first use and can reuse previously downloaded assets. The PDF download normally uses a compressed copy of the renderer and can fall back to the original.

Choose **Install Pahina** in the footer of the Library or editor. Browsers that offer installation open their own confirmation. Supported Chrome versions show illustrated install cards sized for desktop or mobile. The install action is hidden inside the installed app.

On Android, if you cancel the final **Add to home screen** confirmation, tap **Install Pahina** again for the Chrome menu steps. After adding Pahina, open it from your home screen or choose **I’ve added it** in the guide to hide the action in the browser tab.

On iPhone or iPad, open **Share → Add to Home Screen** and turn on **Open as Web App** if shown. Tap **I’ve added it** in the guide to hide the action in the original browser tab. In Safari on Mac, choose **File → Add to Dock**. If your installed Safari app opens a separate workspace, use **Export backup** in the install guide and **Backup → Import JSON** in the installed app.

### Keyboard shortcuts

| Action                     | Shortcut                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| Undo a resume edit         | `Ctrl` / `Cmd` + `Z`                                                    |
| Redo a resume edit         | `Ctrl` / `Cmd` + `Shift` + `Z`, or `Ctrl` + `Y`                         |
| Print or save as PDF       | `Ctrl` / `Cmd` + `P`                                                    |
| Reorder from a drag handle | `Space` to pick up, `↑` / `↓` to move, `Space` to drop, `Esc` to cancel |

Text fields keep their native undo history while focused.

## Privacy and backups

Pahina has no account or server-side resume storage. Saved data belongs to the current browser profile and site origin. Use a JSON backup before clearing site data, moving to a different browser, or changing the app’s host or port.

The production site uses cookieless Vercel Web Analytics to count public homepage openings. It records one page view per eligible load and strips query strings and fragments. Editor and recovery routes, previews, and development builds are excluded. Pahina never sends resume content, resume IDs, pasted job descriptions, or editing events to Analytics.

When configured on the production site, PostHog counts download starts by format, export source, and whether the result is a single file or a ZIP. It also counts requests to open the print dialog. A download count marks the browser handoff. A print count includes dialogs that may be canceled. Pahina sends a fresh random ID with each event and omits cookies and referrers. The PostHog project discards client IP addresses before storing events. Resume and cover letter contents, titles, filenames, and workspace identifiers stay on your device. PostHog export counts respect Global Privacy Control and Do Not Track.

**Backup → Import JSON** checks the file and shows how many resumes and snapshots are ready before you make changes. If the file fails validation, the dialog offers technical details. **Merge resumes** adds imported resumes and their histories alongside existing records. When resume IDs match, the imported copy gets its own history. **Replace workspace** replaces the stored resumes and snapshots with the contents of the backup after confirmation. Older backups still import. JSON backups contain hidden resume content and any saved snapshot content. Keep them somewhere you trust.

Document exports are generated in the browser. The first use of an exporter can fetch its code or fonts from the app’s host. If you choose to transfer resumes, the app sends them over the encrypted connection described in [Transfer resumes between devices](#transfer-resumes-between-devices).

The matcher keeps the pasted job description in memory while you work on the active resume. It clears when you switch resumes, leave the editor, or reload the page.

If the editor stops unexpectedly, choose **Restart editor** to return to your workspace. **Export draft** is available when there are unsaved edits to recover.

If an app feature cannot load, **Reload Pahina** saves the draft before reloading. When an update is ready, close all Pahina tabs and windows, then reopen the app to apply it.

## Run locally

Use Git and Node.js 24 with npm. Clone the repository and start the Vite development server.

```bash
git clone https://github.com/nmrisrl11/pahina.git
cd pahina
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the address printed by Vite. The app runs locally without API keys or a database server.

### Development commands

| Command                | Purpose                                          |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | Start the dev server with hot updates            |
| `npm run lint:all`     | Run Oxlint and Tailwind Lint                     |
| `npm run format:check` | Check formatting with Oxfmt                      |
| `npm run typecheck`    | Run TypeScript project checks                    |
| `npm run test`         | Run the Vitest suite                             |
| `npm run test:browser` | Build and run the Chromium browser tests         |
| `npm run build`        | Type-check and build the static app into `dist/` |
| `npm run preview`      | Serve the production build locally               |

To set up the browser tests, run `npx playwright install chromium` once, then run `npm run test:browser`.

To try offline editing locally, run `npm run build` and `npm run preview`. Wait for offline setup on the preview origin, then use DevTools to go offline and reload. The service worker is enabled in the production build. The preview and dev server use separate browser storage when they run on different ports.

With the development server running, open `/dev/ui-audit.html` on the same origin to switch between demo, worst-case, empty, single-resume, and 1,284-resume fixtures. Each dataset uses a separate IndexedDB workspace. The audit page is available only on the development server.

Inside a Git checkout, `npm ci` installs the Lefthook hooks through the `prepare` script. Pre-commit checks staged files. Pre-push runs type checking and tests in parallel. If you change the editor or print styles, also check that the exported PDF preserves readable text, clickable links, and the intended section order.

When checking cold mobile startup, compare blocking time and transfer size in fresh browser contexts under the same throttling. Check offline editing and first-use PDF transfer separately with the service worker enabled. [Startup and caching architecture](docs/architecture.md#build-and-browser-caching)

### CI and production deployment

The [CI workflow](.github/workflows/ci.yml) runs lint, formatting, and type checks in one job, with separate test and build jobs. On a push to `main`, the workflow builds for Vercel and deploys the prebuilt output after all three jobs pass. Pull requests and manual runs verify the build. Connected Vercel projects can still build branch previews through the Git integration.

When setting up a replacement Vercel project, run `vercel project web-analytics enable` from the linked workspace before deploying. The client accepts only Pahina’s canonical production origin, so a domain change also needs an update in [the Analytics entry point](src/lib/web-analytics.ts).

For PostHog configuration and production verification, see the [analytics release guide](docs/analytics.md).

The [environment template](.env.example) lists the Vercel settings. Before pushing to `main`, add these **repository secrets** under **Settings → Secrets and variables → Actions** in GitHub.

| Secret              | Value                                                                |
| ------------------- | -------------------------------------------------------------------- |
| `VERCEL_TOKEN`      | A Vercel access token scoped to the account or team that owns Pahina |
| `VERCEL_ORG_ID`     | `orgId` in `.vercel/project.json`                                    |
| `VERCEL_PROJECT_ID` | `projectId` in `.vercel/project.json`                                |

In Vercel, check that the existing Pahina project uses Node.js 24.x and `main` as its production branch. If `.vercel/project.json` is missing locally, run `npx vercel link` from the repository root and select the existing project.

## Tech stack

| Layer                      | Technology                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application and build      | React 19, TypeScript, Vite 8                                                                                                                         |
| UI and styling             | Tailwind CSS v4, shadcn/ui, Radix UI, Lucide, and self-hosted Fontsource variable fonts                                                              |
| Editing and history        | Zustand and zundo                                                                                                                                    |
| Persistence and validation | IndexedDB through Dexie v4, with Zod v4 schemas                                                                                                      |
| Device transfer            | PeerJS Cloud signaling and an encrypted WebRTC data channel                                                                                          |
| Reordering                 | dnd-kit pointer and keyboard sensors                                                                                                                 |
| Document export            | Forme for direct PDF downloads, browser printing with `@page` and `@media print`, native Word documents with docx, and UTF-8 plain text and Markdown |
| Development tools          | Vitest, fake-indexeddb, Oxlint, Oxfmt, Tailwind Lint, and Lefthook                                                                                   |
| Hosting and checks         | Vercel static deployments and GitHub Actions on Node.js 24                                                                                           |

The editor updates a Zustand draft for immediate feedback and saves through repository modules to IndexedDB. The preview and document exports use the same visible resume content in single-column reading order. PDF and Word carry real text, headings, lists, and links.

## Documentation

| Guide                                              | What it covers                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| [How Pahina works](docs/how-pahina-works.md)       | Illustrated walkthrough of startup, editing, persistence, and exports     |
| [MVP specification](docs/mvp.md)                   | Workspace behavior, ATS checks, and acceptance criteria                   |
| [Architecture](docs/architecture.md)               | Repository structure, state and persistence flow, and exporter boundaries |
| [Data schema](docs/data-schema.md)                 | Resume fields, persistence, and versioned JSON backups                    |
| [Design system](docs/design-system.md)             | Colors, typography, layout presets, and ATS-safe print rules              |
| [Brand foundation](docs/brand.md)                  | Name, slogan, voice, and visual assets                                    |
| [Implementation plan](docs/implementation-plan.md) | Completed phases and remaining release work                               |
| [Post-MVP roadmap](docs/roadmap.md)                | Offline installation, one-time device transfer, and upcoming work         |
| [Repository instructions](AGENTS.md)               | Project conventions for contributors and coding agents                    |

The [Phase 6 release checklist](docs/implementation-plan.md#phase-6--performance-anti-fouc-seo-caching--release-polish) records the browser and hosting checks for the MVP.

## Ownership and license

Pahina is created and maintained by [Nomer Israel (`nmrisrl11`)](https://github.com/nmrisrl11).
The GitHub icon in the workspace footer opens the [source repository](https://github.com/nmrisrl11/pahina).

Pahina’s original source code and documentation are available under the [MIT License](LICENSE). Third-party code, fonts, and vendored skills are governed by their respective upstream terms. See [Third-party notices](THIRD_PARTY_NOTICES.md).
