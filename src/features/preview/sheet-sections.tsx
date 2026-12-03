import { Fragment, memo, type ReactNode } from "react";
import { InlineRichText } from "@/features/preview/inline-rich-text";
import { getResumeLinkHref } from "@/lib/resume-link";
import { stripInlineBold } from "@/lib/resume-text";
import type {
	BulletItem,
	CustomEntryItem,
	EducationItem,
	ExperienceItem,
	ProjectItem,
	ResumeBasics,
	SkillGroupItem,
} from "@/schemas/resume-schema";

function joinDetails(details: (string | undefined)[], separator = " · ") {
	return details
		.map((detail) => detail?.trim())
		.filter(Boolean)
		.join(separator);
}

function ResumeLink({ href, label }: { href: string; label?: string }) {
	return (
		<a href={href}>
			{label?.trim() || href.replace(/^(?:https:\/\/|mailto:)/iu, "").replace(/\/$/u, "")}
		</a>
	);
}

export const SheetHeader = memo(function SheetHeader({ basics }: { basics: ResumeBasics }) {
	const { fullName, headline, email, phone, location } = basics;
	const links = basics.links.flatMap((link) => {
		const href = link.visible ? getResumeLinkHref(link.url) : undefined;
		return href ? [{ ...link, href }] : [];
	});
	const contact: { key: string; label: ReactNode }[] = [];

	if (location.trim()) contact.push({ key: "location", label: location.trim() });
	if (phone.trim()) contact.push({ key: "phone", label: phone.trim() });
	if (email.trim()) {
		const href = getResumeLinkHref(`mailto:${email.trim()}`);
		contact.push({
			key: "email",
			label: href ? <ResumeLink href={href} label={email} /> : email.trim(),
		});
	}
	for (const { id, href, label } of links) {
		contact.push({ key: `link-${id}`, label: <ResumeLink href={href} label={label} /> });
	}

	if (!fullName.trim() && !headline.trim() && contact.length === 0) return null;

	return (
		<header className="resume-entry resume-header" data-resume-block="entry">
			{fullName.trim() && <h1>{fullName.trim()}</h1>}
			{headline.trim() && <p className="resume-headline">{headline.trim()}</p>}
			{contact.length > 0 && (
				<p className="resume-contact">
					{contact.map(({ key, label }, index) => (
						<Fragment key={key}>
							{index > 0 && <span> · </span>}
							{label}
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

function visibleBullets(bullets: BulletItem[]) {
	return bullets.filter(({ visible, text }) => visible && stripInlineBold(text).trim());
}

function BulletList({ bullets }: { bullets: BulletItem[] }) {
	if (!bullets.length) return null;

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

function Entry({
	title,
	details,
	children,
}: {
	title: ReactNode;
	details?: string;
	children?: ReactNode;
}) {
	return (
		<div className="resume-entry" data-resume-block="entry">
			{title && <h3>{title}</h3>}
			{details && <p className="resume-details">{details}</p>}
			{children}
		</div>
	);
}

export const SheetExperience = memo(function SheetExperience({
	title,
	items,
}: {
	title: string;
	items: ExperienceItem[];
}) {
	const entries = items.flatMap((item) => {
		if (!item.visible) return [];
		const heading = joinDetails([item.role, item.company]);
		const details = joinDetails([
			item.employmentType,
			item.location,
			joinDetails([item.startDate, item.endDate], " – "),
		]);
		const bullets = visibleBullets(item.bullets);
		return heading || details || bullets.length ? [{ id: item.id, heading, details, bullets }] : [];
	});
	if (!entries.length) return null;

	return (
		<SheetSection title={title}>
			{entries.map(({ id, heading, details, bullets }) => (
				<Entry key={id} title={heading} details={details}>
					<BulletList bullets={bullets} />
				</Entry>
			))}
		</SheetSection>
	);
});

export const SheetSkills = memo(function SheetSkills({
	title,
	items,
}: {
	title: string;
	items: SkillGroupItem[];
}) {
	const entries = items.flatMap((item) => {
		if (!item.visible) return [];
		const category = item.category.trim();
		const skills = joinDetails(item.items, ", ");
		return category || skills ? [{ id: item.id, category, skills }] : [];
	});
	if (!entries.length) return null;

	return (
		<SheetSection title={title}>
			{entries.map(({ id, category, skills }) => (
				<p className="resume-entry resume-skills" data-resume-block="entry" key={id}>
					{category && (
						<strong>
							{category}
							{skills ? ": " : ""}
						</strong>
					)}
					{skills}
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
	const entries = items.flatMap((item) => {
		if (!item.visible) return [];
		const heading = joinDetails([item.degree, item.institution]);
		const details = joinDetails([
			item.location,
			joinDetails([item.startDate, item.endDate], " – "),
		]);
		const notes = item.notes?.trim();
		return heading || details || notes ? [{ id: item.id, heading, details, notes }] : [];
	});
	if (!entries.length) return null;

	return (
		<SheetSection title={title}>
			{entries.map(({ id, heading, details, notes }) => (
				<Entry key={id} title={heading} details={details}>
					{notes && <p className="resume-copy">{notes}</p>}
				</Entry>
			))}
		</SheetSection>
	);
});

export const SheetProjects = memo(function SheetProjects({
	title,
	items,
}: {
	title: string;
	items: ProjectItem[];
}) {
	const entries = items.flatMap((item) => {
		if (!item.visible) return [];
		const href = item.url && getResumeLinkHref(item.url);
		const name = item.name.trim();
		const summary = item.summary.trim();
		const bullets = visibleBullets(item.highlights);
		return name || href || summary || bullets.length
			? [{ id: item.id, name, href, label: item.urlLabel, summary, bullets }]
			: [];
	});
	if (!entries.length) return null;

	return (
		<SheetSection title={title}>
			{entries.map(({ id, name, href, label, summary, bullets }) => (
				<Entry key={id} title={name || (href ? <ResumeLink href={href} label={label} /> : null)}>
					{name && href && (
						<p className="resume-details">
							<ResumeLink href={href} label={label} />
						</p>
					)}
					{summary && <p className="resume-copy">{summary}</p>}
					<BulletList bullets={bullets} />
				</Entry>
			))}
		</SheetSection>
	);
});

export const SheetCustom = memo(function SheetCustom({
	title,
	items,
}: {
	title: string;
	items: CustomEntryItem[];
}) {
	const entries = items.flatMap((item) => {
		if (!item.visible) return [];
		const heading = item.title.trim();
		const details = joinDetails([item.subtitle, item.date]);
		const bullets = visibleBullets(item.bullets);
		return heading || details || bullets.length ? [{ id: item.id, heading, details, bullets }] : [];
	});
	if (!entries.length) return null;

	return (
		<SheetSection title={title}>
			{entries.map(({ id, heading, details, bullets }) => (
				<Entry key={id} title={heading} details={details}>
					<BulletList bullets={bullets} />
				</Entry>
			))}
		</SheetSection>
	);
});
