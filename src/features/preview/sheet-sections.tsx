import { Fragment, memo, type ReactNode } from "react";
import { InlineRichText } from "@/features/preview/inline-rich-text";
import {
	documentCustom,
	documentEducation,
	documentExperience,
	documentHeader,
	documentProjects,
	documentSkills,
	type DocumentEntry,
	type DocumentLink,
} from "@/lib/resume-document";
import type {
	BulletItem,
	CustomEntryItem,
	EducationItem,
	ExperienceItem,
	ProjectItem,
	ResumeBasics,
	SkillGroupItem,
} from "@/schemas/resume-schema";

function ResumeLink({ href, text }: DocumentLink) {
	return <a href={href}>{text}</a>;
}

export const SheetHeader = memo(function SheetHeader({ basics }: { basics: ResumeBasics }) {
	const { name, headline, contact } = documentHeader(basics);
	if (!name && !headline && contact.length === 0) return null;

	return (
		<header className="resume-entry resume-header" data-resume-block="entry">
			{name && <h1>{name}</h1>}
			{headline && <p className="resume-headline">{headline}</p>}
			{contact.length > 0 && (
				<p className="resume-contact">
					{contact.map(({ key, text, href }, index) => (
						<Fragment key={key}>
							{index > 0 && <span> · </span>}
							{href ? <ResumeLink href={href} text={text} /> : text}
						</Fragment>
					))}
				</p>
			)}
		</header>
	);
});

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="resume-section">
			<h2 data-resume-block="heading">{title}</h2>
			{children}
		</section>
	);
}

export const SheetSummary = memo(function SheetSummary({
	title,
	text,
}: {
	title: string;
	text: string;
}) {
	return text.trim() ? (
		<SheetSection title={title}>
			<p className="resume-copy" data-resume-block="flow">
				{text.trim()}
			</p>
		</SheetSection>
	) : null;
});

function BulletList({ bullets }: { bullets: BulletItem[] }) {
	return (
		<ul className="resume-bullets">
			{bullets.map(({ id, text }) => (
				<li key={id}>
					<InlineRichText text={text.trim()} />
				</li>
			))}
		</ul>
	);
}

function EntrySection({ title, entries }: { title: string; entries: DocumentEntry[] }) {
	if (!entries.length) return null;
	return (
		<SheetSection title={title}>
			{entries.map(({ id, heading, details, link, body, bullets }) => (
				<div key={id} className="resume-entry" data-resume-block="entry">
					{(heading || link) && <h3>{heading || (link && <ResumeLink {...link} />)}</h3>}
					{details && <p className="resume-details">{details}</p>}
					{heading && link && (
						<p className="resume-details">
							<ResumeLink {...link} />
						</p>
					)}
					{body && <p className="resume-copy">{body}</p>}
					{bullets && bullets.length > 0 && <BulletList bullets={bullets} />}
				</div>
			))}
		</SheetSection>
	);
}

export const SheetExperience = memo(function SheetExperience({
	title,
	items,
}: {
	title: string;
	items: ExperienceItem[];
}) {
	return <EntrySection title={title} entries={documentExperience(items)} />;
});

export const SheetSkills = memo(function SheetSkills({
	title,
	items,
}: {
	title: string;
	items: SkillGroupItem[];
}) {
	const groups = documentSkills(items);
	if (!groups.length) return null;
	return (
		<SheetSection title={title}>
			{groups.map(({ id, category, items }) => (
				<p className="resume-entry resume-skills" data-resume-block="entry" key={id}>
					{category && (
						<strong>
							{category}
							{items ? ": " : ""}
						</strong>
					)}
					{items}
				</p>
			))}
		</SheetSection>
	);
});

export const SheetEducation = memo(function SheetEducation({
	title,
	items,
}: {
	title: string;
	items: EducationItem[];
}) {
	return <EntrySection title={title} entries={documentEducation(items)} />;
});

export const SheetProjects = memo(function SheetProjects({
	title,
	items,
}: {
	title: string;
	items: ProjectItem[];
}) {
	return <EntrySection title={title} entries={documentProjects(items)} />;
});

export const SheetCustom = memo(function SheetCustom({
	title,
	items,
}: {
	title: string;
	items: CustomEntryItem[];
}) {
	return <EntrySection title={title} entries={documentCustom(items)} />;
});
