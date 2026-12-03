import { expect, it } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { jobKeywordLimit, matchJobKeywords } from "@/lib/job-keyword-matcher";

it("matches full terms case-insensitively and keeps technical punctuation", () => {
	const resume = createBlankResume();
	resume.summary =
		"Built **Node.js** tools using JavaScript, C++, .NET, and CI/CD. Coordinated Café launches with SQL/Python.";

	expect(
		matchJobKeywords("node.js AND C++ .NET ci/cd Cafe\u0301 Java Node.js SQL", resume),
	).toEqual({
		matched: ["node.js", "C++", ".NET", "ci/cd", "Café", "SQL"],
		missing: ["Java"],
		total: 7,
	});
});

it("reads visible fields and excludes hidden sections and bullets", () => {
	const resume = createSampleResume("developer");
	resume.basics.headline = "WebGPU engineer";
	resume.basics.email = "termbox@example.com";
	resume.experience[0].bullets = [
		{ id: "visible", text: "Shipped WebAssembly tools", visible: true },
		{ id: "hidden", text: "Shipped Crostini tools", visible: false },
	];
	resume.skills = [{ id: "skills", category: "Platforms", items: ["WebRTC"], visible: true }];
	resume.sectionOrder = resume.sectionOrder.map((section) =>
		section.type === "skills" ? { ...section, visible: false } : section,
	);

	expect(matchJobKeywords("WebGPU WebAssembly Crostini WebRTC termbox", resume)).toEqual({
		matched: ["WebGPU", "WebAssembly"],
		missing: ["Crostini", "WebRTC", "termbox"],
		total: 5,
	});
});

it("prioritizes repeated terms, caps the result, and skips filler words and URLs", () => {
	const resume = createBlankResume();
	const terms = Array.from({ length: jobKeywordLimit + 3 }, (_, index) => `Skill${index}`);
	const result = matchJobKeywords(`${terms.join(" ")} priority priority`, resume);

	expect(result.total).toBe(terms.length + 1);
	expect(result.missing).toEqual(["priority", ...terms.slice(0, jobKeywordLimit - 1)]);
	expect(matchJobKeywords("the job is at https://example.com 100", resume)).toEqual({
		matched: [],
		missing: [],
		total: 0,
	});
});
