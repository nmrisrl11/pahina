import { documentSectionTitle } from "@/lib/resume-document";
import type { BulletItem, ResumeContent } from "@/schemas/resume-schema";

type BulletGroup = { id: string; title: string; bullets: BulletItem[] };
type Section = {
	id: string;
	title: string;
	visible: boolean;
	content: unknown;
	groups: BulletGroup[];
};

type Change = "Added" | "Edited" | "Removed" | "Moved";
type ItemComparison<Item> = {
	key: string;
	before?: Item;
	after?: Item;
	moved: boolean;
};

function readSections(resume: ResumeContent): Section[] {
	const header = {
		id: "",
		title: "Header & Contact",
		visible: true,
		content: resume.basics,
		groups: [],
	};
	return [
		header,
		...resume.sectionOrder.map((section) => {
			const base = {
				id: section.id,
				title: documentSectionTitle(section),
				visible: section.visible,
			};
			switch (section.type) {
				case "summary":
					return { ...base, content: resume.summary, groups: [] };
				case "skills":
					return { ...base, content: resume.skills, groups: [] };
				case "education":
					return { ...base, content: resume.education, groups: [] };
				case "experience":
					return {
						...base,
						content: resume.experience.map(({ bullets: _bullets, ...fields }) => fields),
						groups: resume.experience.map(({ id, role, company, bullets }) => ({
							id,
							title: [role.trim(), company.trim()].filter(Boolean).join(" · ") || "Untitled role",
							bullets,
						})),
					};
				case "projects":
					return {
						...base,
						content: resume.projects.map(({ highlights: _highlights, ...fields }) => fields),
						groups: resume.projects.map(({ id, name, highlights }) => ({
							id,
							title: name.trim() || "Untitled project",
							bullets: highlights,
						})),
					};
				default: {
					const entries = Object.hasOwn(resume.customSections, section.id)
						? resume.customSections[section.id]
						: [];
					return {
						...base,
						content: entries.map(({ bullets: _bullets, ...fields }) => fields),
						groups: entries.map(({ id, title, bullets }) => ({
							id,
							title: title.trim() || "Untitled entry",
							bullets,
						})),
					};
				}
			}
		}),
	];
}

function keyById<Item extends { id: string }>(items: readonly Item[]) {
	const occurrences = new Map<string, number>();
	return new Map(
		items.map((item) => {
			const occurrence = (occurrences.get(item.id) ?? 0) + 1;
			occurrences.set(item.id, occurrence);
			return [JSON.stringify([item.id, occurrence]), item];
		}),
	);
}

function findUnmovedKeys(beforeKeys: string[], afterKeys: string[]) {
	const beforePositions = new Map(beforeKeys.map((key, index) => [key, index]));
	const shared = afterKeys.flatMap((key) => {
		const position = beforePositions.get(key);
		return position === undefined ? [] : [{ key, position }];
	});

	// Keep the longest shared subsequence so insertions and deletions do not count as moves.
	const tails: number[] = [];
	const predecessors: number[] = [];
	for (const [index, { position }] of shared.entries()) {
		let start = 0;
		let end = tails.length;
		while (start < end) {
			const middle = (start + end) >>> 1;
			if (shared[tails[middle]].position < position) start = middle + 1;
			else end = middle;
		}
		predecessors[index] = tails[start - 1] ?? -1;
		tails[start] = index;
	}

	const unmoved = new Set<string>();
	for (let index = tails.at(-1) ?? -1; index >= 0; index = predecessors[index]) {
		unmoved.add(shared[index].key);
	}
	return unmoved;
}

function compareItems<Item extends { id: string }>(
	previous: readonly Item[],
	current: readonly Item[],
): ItemComparison<Item>[] {
	const before = keyById(previous);
	const after = keyById(current);
	const unmoved = findUnmovedKeys([...before.keys()], [...after.keys()]);
	return [
		...[...after].map(([key, item]) => ({
			key,
			before: before.get(key),
			after: item,
			moved: before.has(key) && !unmoved.has(key),
		})),
		...[...before]
			.filter(([key]) => !after.has(key))
			.map(([key, item]) => ({
				key,
				before: item,
				moved: false,
			})),
	];
}

function classify<Item>({ before, after, moved }: ItemComparison<Item>, edited: boolean): Change[] {
	if (!before) return ["Added"];
	if (!after) return ["Removed"];
	const changes: Change[] = [];
	if (edited) changes.push("Edited");
	if (moved) changes.push("Moved");
	return changes;
}

function compareBullets(before: BulletGroup[], after: BulletGroup[]) {
	const previousGroups = keyById(before);
	const currentGroups = keyById(after);
	const groupKeys = new Set([...currentGroups.keys(), ...previousGroups.keys()]);
	return [...groupKeys].flatMap((key) => {
		const previous = previousGroups.get(key);
		const current = currentGroups.get(key);
		const bullets = compareItems(previous?.bullets ?? [], current?.bullets ?? []).flatMap(
			(item) => {
				const changes = classify(
					item,
					item.before?.text !== item.after?.text || item.before?.visible !== item.after?.visible,
				);
				return changes.length ? [{ ...item, changes }] : [];
			},
		);
		return bullets.length ? [{ key, title: current?.title ?? previous?.title, bullets }] : [];
	});
}

function contentKey(content: unknown) {
	return JSON.stringify(content, (_key, value: unknown) =>
		value && typeof value === "object" && !Array.isArray(value)
			? Object.fromEntries(
					Object.entries(value).sort(([left], [right]) => left.localeCompare(right)),
				)
			: value,
	);
}

export function compareResumeSections(previous: ResumeContent, current: ResumeContent) {
	return compareItems(readSections(previous), readSections(current)).flatMap((item) => {
		const { before, after } = item;
		const titleChanged = Boolean(before && after && before.title !== after.title);
		const visibilityChanged = Boolean(before && after && before.visible !== after.visible);
		const contentChanged = Boolean(
			before && after && contentKey(before.content) !== contentKey(after.content),
		);
		const changes = classify(item, titleChanged || visibilityChanged || contentChanged);
		const groups = compareBullets(before?.groups ?? [], after?.groups ?? []);
		return changes.length || groups.length
			? [{ ...item, changes, titleChanged, visibilityChanged, contentChanged, groups }]
			: [];
	});
}
