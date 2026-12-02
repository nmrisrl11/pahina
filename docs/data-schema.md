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
	customSections: Record<string, CustomEntryItem[]>; // Keyed by section.id
	sectionOrder: ResumeSectionConfig[];
	appearance: ResumeAppearance;
	createdAt: number; // Unix ms
	updatedAt: number; // Unix ms
}
```

---

## 2. Dexie Database (`src/db/db.ts`)

```ts
import Dexie, { type Table } from "dexie";
import type { ResumeDocument } from "@/schemas/resume-schema";

export interface AppSettingsRecord {
	id: "singleton";
	theme: "system" | "light" | "dark";
	lastActiveResumeId: string | null;
	previewZoom: "fit" | 75 | 100;
	hasDismissedSampleBanner: boolean;
}

export class PahinaDatabase extends Dexie {
	resumes!: Table<ResumeDocument, string>;
	settings!: Table<AppSettingsRecord, string>;

	constructor() {
		super("PahinaDatabase");

		this.version(1).stores({
			resumes: "id, title, updatedAt, createdAt, isSample",
			settings: "id",
		});
	}
}

export const db = new PahinaDatabase();
```

### Repository Contract (`src/db/repositories/resume-repository.ts`)

- `list()` — returns all resumes sorted by `updatedAt DESC`
- `getById(id)` — returns single `ResumeDocument | undefined`
- `create(input)` — validates via Zod, assigns UUID + timestamps, inserts
- `save(resume)` — validates via Zod, updates `updatedAt`, upserts
- `duplicate(id, newTitle?)` — deep-clones with new UUID, sets `isSample: false`, appends `" (Copy)"` if no title given
- `remove(id)` — deletes resume by ID
- `importMany(resumes, mode: "merge" | "replace")` — Zod-validates every item before writing in a single Dexie transaction

---

## 3. JSON Backup & Import Format

Users can export either a **single resume** or their **entire Pahina workspace** as a human-readable `.json` file:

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

1. Parse JSON safely inside `try/catch` and validate with `backupEnvelopeSchema.safeParse(...)`.
2. Also accept a bare single `ResumeDocument` JSON object (wrapping it into `[doc]`) for convenience.
3. On ID collision during `"merge"` import, generate a fresh UUID and append `" (Imported)"` so existing local resumes are never silently overwritten.
4. Surface clear, field-level validation error messages if an imported file is malformed.

---

## 4. First-Run Sample Seeding (`src/db/seed.ts`)

- On first boot, if `resumes.count() === 0` and the user has not explicitly cleared all resumes, seed one realistic sample resume (`isSample: true`) showcasing clean ATS-friendly structure (Header, Summary, 2–3 Work Experience roles with concise bullets, grouped Technical Skills, Education).
- Display a quiet, dismissible banner: _"You're viewing a sample resume. Edit freely or start a blank page — everything stays on your device."_
- As soon as the user edits the sample or creates a new resume, they own it locally with zero friction.
