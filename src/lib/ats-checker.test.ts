import { describe, expect, it } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { checkAts } from "@/lib/ats-checker";
import { getResumeLinkHref } from "@/lib/resume-link";

describe("ATS check", () => {
	it("warns about a malformed stored email even when contact fields are filled", () => {
		const resume = createSampleResume("developer");
		resume.basics.email = "someone@";
		expect(checkAts(resume)).toContainEqual({
			check: "invalid-email",
			severity: "warning",
			message: "Enter a valid email address.",
		});
	});

	it("flags whitespace-only contact information and excludes hidden or valid links", () => {
		const resume = createBlankResume();
		resume.basics.fullName = "  ";
		resume.basics.email = "mara@example.com";
		resume.basics.links = [
			{ id: "unsafe", label: "Unsafe", url: "javascript:void(0)", visible: true },
			{ id: "email", label: "Email", url: "mailto:mara@example.com?subject=Hello", visible: true },
			{ id: "hidden", label: "Hidden", url: "http://example.com", visible: false },
		];

		expect(checkAts(resume).filter(({ severity }) => severity === "warning")).toEqual([
			{ check: "missing-contact", severity: "warning", message: "Add your name, location." },
			{
				check: "invalid-link",
				severity: "warning",
				message: "Enter a valid HTTPS or email link.",
				target: { itemId: "unsafe" },
			},
		]);
	});

	it("applies the exact summary and visible role bullet thresholds", () => {
		const resume = createSampleResume("developer");
		const role = resume.experience[0];
		resume.summary = "word ".repeat(75);
		role.bullets = Array.from({ length: 8 }, (_, index) => ({
			id: String(index),
			text: `**${"🪴".repeat(240)}**`,
			visible: index < 7,
		}));
		const notes = () => checkAts(resume).filter(({ severity }) => severity === "info");
		expect(notes()).toEqual([]);

		resume.summary += "more";
		role.bullets[0].text += "!";
		role.bullets[7].visible = true;
		expect(notes().map(({ check }) => check)).toEqual([
			"summary-length",
			"dense-bullet",
			"bullet-count",
		]);

		role.visible = false;
		resume.sectionOrder[0].visible = false;
		expect(notes()).toEqual([]);
	});

	it("checks visible projects and custom bullets through their section settings", () => {
		const resume = createSampleResume("developer");
		resume.sectionOrder.push(
			{ id: "projects", type: "projects", title: "Projects", visible: true },
			{ id: "custom", type: "custom", title: "Awards", visible: true },
		);
		const bullet = { id: "long", text: "x".repeat(241), visible: true };
		resume.projects = [
			{
				id: "project",
				name: "Project",
				summary: "",
				url: "https:///example.com",
				highlights: [bullet],
				visible: true,
			},
			{
				id: "hidden",
				name: "Hidden",
				summary: "",
				url: "http://example.com",
				highlights: [bullet],
				visible: false,
			},
		];
		resume.customSections.custom = [
			{ id: "award", title: "Award", bullets: [bullet], visible: true },
			{ id: "hidden", title: "Hidden", bullets: [bullet], visible: false },
		];

		expect(
			checkAts(resume)
				.filter(({ target }) => target)
				.map(({ check, target }) => [check, target?.entryId]),
		).toEqual([
			["invalid-link", "project"],
			["dense-bullet", "project"],
			["dense-bullet", "award"],
		]);
		resume.sectionOrder[4].visible = false;
		expect(checkAts(resume).filter(({ target }) => target)).toHaveLength(1);
	});

	it("distinguishes page overflow, standard headings, and the print template check", () => {
		const resume = createSampleResume("developer");
		const warnings = (pages?: Parameters<typeof checkAts>[1]) =>
			checkAts(resume, pages).filter(({ severity }) => severity === "warning");
		expect(warnings()).toEqual([]);
		expect(warnings({ pageCount: 2, lastPageLineCount: 3 })).toEqual([]);
		expect(warnings({ pageCount: 1, lastPageLineCount: 1 })).toEqual([]);
		expect(warnings({ pageCount: 2, lastPageLineCount: 2 })).toMatchObject([
			{ check: "page-overflow" },
		]);
		expect(warnings({ pageCount: 3 })).toMatchObject([{ check: "page-overflow" }]);
		expect(checkAts(resume)).toMatchObject([
			{ check: "standard-headings", severity: "pass" },
			{ check: "linear-reading-order", severity: "pass" },
		]);

		resume.sectionOrder[1].title = "Roles";
		expect(checkAts(resume)).toMatchObject([
			{ check: "standard-headings", severity: "info", target: { sectionId: "experience" } },
			{ check: "linear-reading-order", severity: "pass" },
		]);
	});

	it.each(["Skills", "Technical Skills", "  "])("accepts the skills heading %j", (title) => {
		const resume = createSampleResume("developer");
		resume.sectionOrder[2].title = title;
		expect(checkAts(resume).filter(({ check }) => check === "standard-headings")).toEqual([
			{ check: "standard-headings", severity: "pass", message: expect.any(String) },
		]);
	});
});

it("accepts literal HTTPS and email links and rejects malformed addresses", () => {
	expect(getResumeLinkHref(" https://example.com/resume ")).toBe("https://example.com/resume");
	expect(getResumeLinkHref("mailto:mara%40example.com")).toBe("mailto:mara%40example.com");
	for (const invalid of [
		"https:example.com",
		"https://",
		"https://a b.com",
		"mailto:",
		"mailto:hello",
		"mailto:test%ZZ",
	]) {
		expect(getResumeLinkHref(invalid)).toBeUndefined();
	}
});
