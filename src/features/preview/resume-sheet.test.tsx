import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { ResumeSheet } from "@/features/preview/resume-sheet";

describe("ResumeSheet", () => {
	it("prints name, contact, and core headings in a single linear order", () => {
		const html = renderToStaticMarkup(<ResumeSheet resume={createSampleResume("developer")} />);

		expect(
			html
				.match(/<h[12](?: [^>]+)?>(.*?)<\/h[12]>/gu)
				?.map((heading) => heading.replace(/<[^>]+>/gu, "")),
		).toEqual(["Jordan Santos", "Summary", "Work Experience", "Technical Skills", "Education"]);
		expect(html).toContain('<a href="mailto:jordan.santos@example.com">');
		expect(html).toContain('<a href="https://example.com/">Portfolio</a>');
		expect(html).toContain("<ul");
		expect(html).toContain("<strong>React and TypeScript</strong>");
	});

	it("keeps the configured optional order and omits hidden and empty content", () => {
		const resume = createSampleResume("developer");
		resume.sectionOrder[0].visible = false;
		resume.experience[0].bullets[0].visible = false;
		resume.experience[1].visible = false;
		resume.skills = [{ id: "empty", category: " ", items: [""], visible: true }];
		resume.sectionOrder.push(
			{ id: "languages", type: "languages", title: "Languages", visible: true },
			{ id: "projects", type: "projects", title: "Projects", visible: true },
			{ id: "awards", type: "custom", title: "Awards", visible: true },
		);
		resume.customSections.languages = [
			{ id: "tagalog", title: "Tagalog", visible: true, bullets: [] },
			{ id: "secret", title: "Hidden language", visible: false, bullets: [] },
		];
		resume.projects = [
			{
				id: "product",
				name: "Product catalogue",
				url: "https://example.com/demo",
				summary: "",
				highlights: [],
				visible: true,
			},
		];

		const html = renderToStaticMarkup(<ResumeSheet resume={resume} />);
		expect(html).not.toContain("Summary");
		expect(html).not.toContain("inventory dashboard");
		expect(html).not.toContain("Cedarline");
		expect(html).not.toContain("Technical Skills");
		expect(html).not.toContain("Hidden language");
		expect(html).not.toContain("Awards");
		expect(html.indexOf("Tagalog")).toBeLessThan(html.indexOf("Product catalogue"));
		expect(html).toContain('href="https://example.com/demo"');
	});

	it("preserves editable text while escaping markup and ignoring unsafe links", () => {
		const resume = createSampleResume("developer");
		resume.summary = "<img onerror=example>";
		resume.basics.links.push({
			id: "bad",
			label: "Unsafe link",
			url: "javascript:void(0)",
			visible: true,
		});
		resume.experience[0].bullets[0].text = "A **bold** and an **unfinished span.";
		const html = renderToStaticMarkup(<ResumeSheet resume={resume} />);

		expect(html).toContain("&lt;img onerror=example&gt;");
		expect(html).not.toContain("<img");
		expect(html).not.toContain("Unsafe link");
		expect(html).toContain("<strong>bold</strong>");
		expect(html).toContain("**unfinished span.");
	});

	it("retains an empty paper-sized sheet without printing workspace title or filler", () => {
		const resume = createBlankResume("Internal title");
		resume.appearance = {
			paperSize: "letter",
			margin: "wide",
			density: "airy",
			preset: "editorial-serif",
		};
		const html = renderToStaticMarkup(<ResumeSheet resume={resume} />);

		expect(html).toContain(
			'data-paper-size="letter" data-sheet-margin="wide" data-sheet-density="airy" data-sheet-preset="editorial-serif"',
		);
		expect(html).toMatch(/><\/article>$/u);
		expect(html).not.toContain("Internal title");
	});
});
