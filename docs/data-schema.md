# Pahina — Data Schema & Persistence

> Canonical Zod schemas, TypeScript domain types, Dexie IndexedDB tables, and JSON backup format.

---

## 1. Core Domain Model (`ResumeDocument`)

Every resume stored in Dexie is a self-contained, versioned JSON document. Each section, role, bullet, skill group, and custom entry carries a `visible: boolean` flag so users can tailor a duplicated resume in seconds without deleting their underlying history.

```ts
export type PaperSize = "a4" | "letter";
export type SheetPreset = "modern-sans" | "editorial-serif" | "classic-clean";
export type SheetDensity = "compact" | "balanced" | "airy";
export type SheetMargin = "narrow" | "standard" | "wide";

export type SectionType =
	| "summary"
	| "experience"
	| "skills"
	| "education"
	| "projects"
	| "certifications"
	| "languages"
	| "custom";

export interface ResumeContactLink {
	id: string;
	label: string; // e.g., "nmrisrl.dev", "github.com/nmrisrl11"
	url: string; // e.g., "https://nmrisrl.dev"
	visible: boolean;
}

export interface ResumeBasics {
	fullName: string;
	headline: string; // e.g., "Front-end Developer"
	location: string; // e.g., "Manila, Philippines"
	phone: string;
	email: string;
	links: ResumeContactLink[];
}

export interface BulletItem {
	id: string;
	text: string; // Supports lightweight **bold** emphasis for key project/metric names
	visible: boolean;
}

export interface ExperienceItem {
	id: string;
	role: string;
	company: string;
	employmentType: string; // e.g., "Full-time · On-site"
	location: string;
	startDate: string; // Freeform human-readable, e.g., "Feb 2022"
	endDate: string; // e.g., "Apr 2026" or "Present"
	bullets: BulletItem[];
	visible: boolean;
}

export interface SkillGroupItem {
	id: string;
	category: string; // e.g., "Core & Frontend"
	items: string[]; // e.g., ["React", "Next.js", "TypeScript"]
	visible: boolean;
}

export interface EducationItem {
	id: string;
	institution: string;
	degree: string;
	location?: string;
	startDate: string;
	endDate: string;
	notes?: string;
	visible: boolean;
}

export interface ProjectItem {
	id: string;
	name: string;
	url?: string;
	urlLabel?: string;
	summary: string;
	coverLetter?: string; // Legacy single-letter draft
	coverLetters?: { id: string; title: string; text: string }[];
	highlights: BulletItem[];
	visible: boolean;
}

export interface CustomEntryItem {
	id: string;
	title: string;
	subtitle?: string;
	date?: string;
	bullets: BulletItem[];
	visible: boolean;
}

export interface ResumeSectionConfig {
	id: string;
	type: SectionType;
	title: string; // Editable heading, e.g., "Work Experience" or "Experience"
	visible: boolean;
}

export interface ResumeAppearance {
	paperSize: PaperSize;
	preset: SheetPreset;
	template?: "classic"; // Omit for Original
	density: SheetDensity;
	margin: SheetMargin;
}

export interface ResumeDocument {
	id: string; // crypto.randomUUID()
	schemaVersion: 1;
	title: string; // Internal label, e.g., "Master Resume", "Senior Frontend"
	isSample: boolean; // True only for the auto-seeded starter resume
	basics: ResumeBasics;
	summary: string;
	experience: ExperienceItem[];
	skills: SkillGroupItem[];
	education: EducationItem[];
	projects: ProjectItem[];
	customSections: Record<string, CustomEntryItem[]>; // Certifications, Languages, and Custom entries by section.id
	sectionOrder: ResumeSectionConfig[];
	appearance: ResumeAppearance;
	createdAt: number; // Unix ms
	updatedAt: number; // Unix ms
}
```

Workspace titles require 1–120 characters after trimming whitespace. The limit counts user-perceived characters, including combined accents and emoji. Existing documents and JSON backups preserve longer titles. Resume content fields have no character cap.

The optional `coverLetters` collection belongs to the resume and carries through duplication, snapshots, JSON backups, and device transfer. A legacy `coverLetter` string appears as a single named letter and moves into the collection on the first letter edit. Older app versions may reject backups and transfers that include the collection.

The optional `appearance.template` setting is stored with the resume. Existing records without it use Original. Backups and transfers containing Classic require a version that supports the template.

Section IDs are unique, and each section type can appear once except custom sections. Header & Contact is stored separately and always appears first. The `sectionOrder` array stores the order of all other sections, including hidden ones. New resumes use Summary, Work Experience, Skills, and Education in that order. Added or restored sections are appended. Existing backups retain their section order and titles. Older app versions may reject backups containing a custom section order.

---

## 2. Dexie Database (`src/db/db.ts`)

| Table             | Contents                                       | Primary key and indexes                 |
| ----------------- | ---------------------------------------------- | --------------------------------------- |
| `resumes`         | Full resume documents                          | `id`, `title`, `updatedAt`, `createdAt` |
| `resumeSummaries` | IDs, titles, edit timestamps, and sample flags | `id`, `updatedAt`                       |
| `resumeSnapshots` | Named versions of complete resume records      | `id`, `resumeId`                        |
| `settings`        | Workspace preferences and initialization state | `id`                                    |

Database version 2 creates and backfills `resumeSummaries` from version 1 records. The upgrade preserves the original documents and settings. Resume creation, edits, deletes, sample seeding, and imports maintain both tables in the same transaction. JSON backups serialize full documents and their saved snapshots.

Version 3 adds `resumeSnapshots`. Each record contains a name, its save time, the source resume ID, and the complete saved document, including hidden content, cover letters, and appearance. New names must contain 3–80 characters after trimming. Previously saved shorter names remain readable and restorable. Deleting a single snapshot removes its record. Restoring creates a new resume and Library summary. Deleting source resumes removes their snapshots in the same transaction. Workspace replacement clears the current history and restores the history in the imported file.

Settings store the theme, active resume ID, preview zoom, sample banner dismissal, and workspace initialization state. The boolean `isSample` lives on each resume record.

### Repository Contract (`src/db/repositories/resume-repository.ts`)

- `list()` — returns all resumes sorted by `updatedAt DESC`
- `listSummaries()` returns IDs, titles, edit timestamps, and sample flags. The library and workspace switcher use the summaries in most-recently-edited order.
- `getById(id)` — returns single `ResumeDocument | undefined`
- `getMostRecent()` reads the latest resume directly from the timestamp index.
- `create(input)` — validates via Zod, assigns UUID + timestamps, inserts
- `save(resume, expected?)` — validates via Zod, updates `updatedAt`, clears the sample designation, and upserts. Autosave passes the last saved snapshot to detect concurrent changes or deletion in the same transaction.
- `duplicate(id, newTitle?)` — deep-clones with new UUID, sets `isSample: false`, appends `" (Copy)"` if no title given
- `remove(id)` — deletes resume by ID
- `readBackup(ids?)` reads all or selected resumes and their snapshots in one read transaction.
- `importMany(resumes, mode, snapshots?)` validates all inputs before writing resumes, summaries, and snapshots in one Dexie transaction.

---

## 3. JSON Backup & Import Format

The editor can export one resume, the Library can back up a selection, and **Export all** backs up every resume. Each option includes snapshots belonging to the exported resumes. Files with snapshots use `exportVersion: 2` and a top-level `snapshots` array of complete `ResumeSnapshot` records. Files without snapshots use version 1:

```json
{
	"app": "pahina",
	"exportVersion": 1,
	"exportedAt": "2026-12-02T14:00:00.000Z",
	"resumes": [
		{
			"id": "...",
			"schemaVersion": 1,
			"title": "Master Resume",
			"..."
		}
	]
}
```

### Import Safety Rules

1. Validate version 1 and 2 envelopes and bare `ResumeDocument` JSON objects. Version 2 requires unique resume and snapshot IDs. Each snapshot's `resumeId` and embedded document ID must match a resume in the file.
2. Merge creates a copy on resume ID collision and assigns fresh IDs to any colliding snapshot records. When a resume ID changes, update its imported snapshots to reference the copy.
3. Replace restores the backup's resumes and snapshots together. A version 1 file or bare resume restores without snapshot history.
4. Surface field-level validation messages for malformed files.

### Device Transfer Review

One-time transfers accept the version 1 and version 2 envelopes with a limit of 60 resumes and 1 MiB per payload. Version 2 is sent when snapshot history is present and the receiver advertises support. The pairing request remains compatible with older senders. The receiver matches documents by ID and compares editable content, including hidden sections and layout. An identical resume can still receive missing snapshots. For conflicts, keeping the local version skips incoming history, using the incoming version adds missing snapshots alongside local history, and keeping both attaches incoming snapshots to the received copy. The repository rechecks the reviewed state and writes approved resumes, Library summaries, and snapshots in one transaction. Snapshot IDs are remapped on collision.

---

## 4. First-Run Sample Seeding (`src/db/seed.ts`)

- On first boot, initialize the workspace in a single transaction. If there are no resumes, randomly choose a fictional profile from `src/data/sample-profiles.ts`, save it as a sample resume (`isSample: true`), and select it. Record initialization independently of banner dismissal so deleting the last resume leaves the workspace empty after reload.
- **Try a sample** in the Library’s **New resume** picker draws from the same profiles. It adds and selects a new copy in one transaction, including when the Library already contains resumes.
- **Early Career** creates a resume with the Classic page style, Education first, and empty Work Experience, Leadership, Skills, and Interests sections. It fills Header & Contact with fictional details from a small pool of profiles. The editor labels those details as samples.
- Display a dismissible banner while the sample is open. _“This resume started as a sample. Edit it or start a new one.”_
- As soon as the user edits the sample or creates a new resume, they own it locally with zero friction.
