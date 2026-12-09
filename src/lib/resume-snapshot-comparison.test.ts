import { expect, it } from "vitest";
import { createBlankResume } from "@/data/sample-resume";
import { compareResumeSections } from "@/lib/resume-snapshot-comparison";
import type { BulletItem, ExperienceItem, ResumeSectionConfig } from "@/schemas/resume-schema";

function bullet(id: string, text = id): BulletItem {
	return { id, text, visible: true };
}

function experience(bullets: BulletItem[]): ExperienceItem {
	return {
		id: "developer",
		role: "Developer",
		company: "Example Co",
		location: "",
		employmentType: "",
		startDate: "",
		endDate: "",
		visible: true,
		bullets,
	};
}

it("distinguishes section edits and reordering from additions and removals", () => {
	const previous = createBlankResume();
	const [summary, work, , education] = previous.sectionOrder;
	const projects: ResumeSectionConfig = {
		id: "projects",
		type: "projects",
		title: "Projects",
		visible: true,
	};
	const current = {
		...previous,
		sectionOrder: [education, projects, { ...summary, title: "Profile" }, work],
	};
	const changes = compareResumeSections(previous, current);
	expect(
		changes.map(({ before, after, changes }) => [after?.title ?? before?.title, changes]),
	).toEqual([
		["Education", ["Moved"]],
		["Projects", ["Added"]],
		["Profile", ["Edited"]],
		["Skills", ["Removed"]],
	]);
});

it("groups changed bullets and distinguishes reordering from shifted positions", () => {
	const previous = createBlankResume();
	const first = bullet("first", "First draft");
	const untouched = bullet("second", "Duplicate wording");
	const other = bullet("third", "Duplicate wording");
	const removed = bullet("removed");
	previous.experience = [experience([first, untouched, other, removed])];
	const current = {
		...previous,
		experience: [
			experience([bullet("added"), untouched, other, { ...first, text: "Rewritten draft" }]),
		],
	};

	const [section] = compareResumeSections(previous, current);
	expect(section.changes).toEqual([]);
	const [group] = section.groups;
	expect(group.title).toBe("Developer · Example Co");
	expect(
		group.bullets.map(({ before, after, changes }) => [after?.id ?? before?.id, changes]),
	).toEqual([
		["added", ["Added"]],
		["first", ["Edited", "Moved"]],
		["removed", ["Removed"]],
	]);
	expect(group.bullets[1]).toMatchObject({
		before: { text: "First draft" },
		after: { text: "Rewritten draft" },
	});
});

it("reports hidden content changes and ignores layout changes for this comparison", () => {
	const previous = createBlankResume();
	previous.experience = [experience([bullet("first")])];
	expect(
		compareResumeSections(previous, {
			...previous,
			appearance: { ...previous.appearance, paperSize: "letter" },
		}),
	).toEqual([]);
	const current = structuredClone(previous);
	current.sectionOrder[1].visible = false;
	current.experience[0].bullets[0].visible = false;
	const [section] = compareResumeSections(previous, current);
	expect(section).toMatchObject({ changes: ["Edited"], visibilityChanged: true });
	expect(section.groups[0].bullets[0]).toMatchObject({
		changes: ["Edited"],
		before: { visible: true },
		after: { visible: false },
	});
});
