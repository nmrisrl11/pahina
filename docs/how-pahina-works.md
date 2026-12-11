# How Pahina works

Pahina is a static React app. Vercel serves the app and its assets. The browser manages the workspace, keeps the resumes in IndexedDB, and creates documents locally.

## From opening the app to editing a resume

1. `index.html` sets the theme from a small `localStorage` mirror before React paints. If startup takes more than 500 ms, it shows the opening status. The first slow load per tab includes the brand treatment.
2. `src/App.tsx` starts the hash router. The workspace loader opens Dexie and loads preferences. It creates one fictional sample for a new workspace. A first visit to `/` opens the sample, while subsequent visits show the Library. A bookmarked `/#/resume/<id>` looks up that ID in the current browser.
3. The Library and resume switcher use an IndexedDB table with only IDs, titles, edit timestamps, and sample flags. One live query loads the Library summaries and keeps them current. The Library renders 60 results initially and searches every saved title. The editor reads its active resume and queries summaries when the switcher opens. The switcher shows the most recent resumes and links to the full Library when there are more. The router and Vite load editor code when that route needs it.
4. Editor fields update a Zustand draft immediately. zundo keeps up to 50 undo steps within the active resume. The preview, ATS checks, and exporters use the same document structure to interpret section order and visibility.

```mermaid
flowchart LR
    Host["Vercel · static HTML and assets"] --> Router["HTML bootstrap and hash router"]
    Router --> Library["Library and resume switcher"]
    Router --> Editor["Active resume editor"]
    Library --> Repo["Dexie repositories"]
    Repo <--> DB[("IndexedDB · documents, summaries, settings")]
    Editor -->|"Edit or undo"| Draft["Zustand draft and zundo history"]
    Repo -->|"Open one resume"| Draft
    Draft -->|"Autosave or flush"| Repo
    Draft --> Document["Visible resume document"]
    Document --> Preview["Paper preview and browser print"]
    Document --> ATS["ATS and keyword checks"]
    Document --> Exports["PDF worker, Word, and plain text"]
    Repo <--> Backup["JSON import and workspace backup"]
```

## How changes reach IndexedDB

The editor waits about 350 ms after an edit to save. It serializes saves and workspace actions, so switching resumes or exporting a workspace backup flushes pending edits first. Before writing, the repository checks the stored copy against the previous saved snapshot. If another tab changed or deleted that resume, the editor keeps the current draft in memory and offers a JSON export.

The workspace also starts a save when the page becomes hidden or receives `pagehide`. While the draft is unsaved, the app registers a `beforeunload` guard so supporting browsers can prompt before leaving. The guard comes off after saving. Browser shutdown can still interrupt IndexedDB writes.

The document and its Library summary update in the same transaction. Database version 2 backfills summaries for existing version 1 workspaces. JSON backups contain full documents and hidden fields. Files with snapshot history use version 2, while version 1 files and standalone resume JSON remain importable. Merge and replace save resumes, summaries, and the corresponding snapshots together.

## How preview and export work

- The paper preview renders one selectable HTML document at A4 or Letter dimensions. Preview shows separate sheets for breaks between content blocks and uses continuous guides for breaks within long blocks. Resize and font observers schedule pagination measurements, and zoom scales the chosen layout. The app removes those observers and pending frames when the preview unmounts. Both PDF paths use the same page starts between blocks. Browser print handles fragmentation within long blocks or layouts that the direct renderer cannot fit to those starts.
- Direct PDF export starts a worker only on request. The worker loads a compressed copy of the Forme WebAssembly binary and the font bytes needed for that document. If the compressed assets fail to load, the worker can fetch the original renderer. The caller terminates the worker after completion, failure, or timeout.
- The browser generates each export. Offline setup caches plain-text and Markdown exporters and the selected-resume backup workflow. Word and direct PDF assets load on demand. In the Library, **Export & send** reuses the exporters for the selected resumes. Multi-resume downloads collect successful files into one ZIP. Retrying recoverable failures reuses the files already prepared. **Backup selected (.json)** uses the same restorable format as the full Library backup.
- Job descriptions for keyword matching stay in editor memory and clear when leaving or switching resumes.
- Each resume can hold multiple named cover letters. The cover letter workspace previews and exports the selected letter with the resume’s header and layout. Direct PDF and the print action require a one-page letter. Word, plain text, and Markdown are available for longer letters.

## How resumes move between devices

Use **Transfer** in the Library to share selected resumes and their cover letters over WebRTC. PeerJS Cloud connects the two browsers, and the receiver validates the encrypted transfer before showing the selected resumes and any conflicts. The receiving Library changes only after the user approves the import. Snapshot history stays on its original device. To send a saved version, restore it as a copy and send that resume. To move resumes and their snapshot histories offline, export **Backup selected (.json)** and import the file from the other browser’s **Backup** menu.

## How deployments and caching work

GitHub Actions runs checks and builds a static Vite deployment. On `main`, it sends the prebuilt output to Vercel. The HTML entry points and service worker revalidate. JavaScript, stylesheets, screen fonts, WebAssembly, and PDF font subsets get immutable cache headers through content-hashed URLs. Public metadata, icons, and font notices have shorter lifetimes.

An already open tab can ask for an older lazy-loaded file after a deployment. **Reload Pahina** flushes the draft before reloading. If saving fails, export the draft before reloading manually.

Install Pahina from the Library or editor footer. On Android, the footer gives you a way to try again if you cancel the final home-screen confirmation. The production service worker caches the Library, editor, and screen fonts after an online visit. Once setup finishes, the Library and editor can reopen offline. When a new build is ready, it waits for open Pahina tabs and installed windows to close.

Vercel Web Analytics counts eligible public homepage openings. When PostHog is configured, it counts online production download starts and print requests. The event data uses fixed export categories. Resume and cover letter contents, filenames, and editing activity stay local. Read [Privacy and backups](../README.md#privacy-and-backups) for the browser controls and storage details.

For file-by-file details, see [Architecture](architecture.md), [Data schema](data-schema.md), and [Release verification](implementation-plan.md#release-candidate-verification).
