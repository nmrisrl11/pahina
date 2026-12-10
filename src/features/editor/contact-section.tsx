import { memo } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { FieldGroup } from "@/components/ui/field";
import { hasEarlyCareerSampleContact } from "@/data/resume-starters";
import { editorId, EditorField, EditorPanel } from "@/features/editor/editor-controls";
import { EditorList, type EditItem, type ItemFieldsProps } from "@/features/editor/editor-list";
import { getResumeLinkHref } from "@/lib/resume-link";
import type { ResumeBasics, ResumeContactLink } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

export const contactPanelId = editorId("panel", "contact");
export const contactLinksScope = editorId("list", "contact-links");
export const contactFieldId = (key: string) => editorId("field", "contact", key);

const contactFields = [
	{ key: "fullName", label: "Full name", autoComplete: "name" },
	{ key: "headline", label: "Headline", autoComplete: undefined },
	{ key: "location", label: "Location", autoComplete: "address-level2" },
	{ key: "phone", label: "Phone", autoComplete: "tel", type: "tel" },
	{ key: "email", label: "Email", autoComplete: "email", type: "email" },
] as const satisfies readonly {
	key: Exclude<keyof ResumeBasics, "links">;
	label: string;
	autoComplete?: string;
	type?: string;
}[];

function validateLink(value: string) {
	if (!getResumeLinkHref(value)) return "Use a complete HTTPS or email link.";
}

function validateEmail(value: string) {
	if (value.trim() && !getResumeLinkHref(`mailto:${value.trim()}`))
		return "Enter a valid email address.";
}

const contactSetters = Object.fromEntries(
	contactFields.map(({ key }) => [
		key,
		(value: string) => editorStore.getState().updateBasics({ [key]: value }, contactFieldId(key)),
	]),
) as Record<(typeof contactFields)[number]["key"], (value: string) => void>;

const ContactDetails = memo(function ContactDetails() {
	const basics = useStore(
		editorStore,
		useShallow(({ draft }) => {
			if (!draft) return null;
			const { links: _links, ...fields } = draft.basics;
			return fields;
		}),
	);
	if (!basics) return null;

	return (
		<FieldGroup className="@container-normal grid min-w-0 gap-3 sm:grid-cols-2">
			{contactFields.map((field) => (
				<EditorField
					key={field.key}
					id={contactFieldId(field.key)}
					label={field.label}
					value={basics[field.key]}
					type={"type" in field ? field.type : undefined}
					autoComplete={field.autoComplete}
					update={contactSetters[field.key]}
					validate={field.key === "email" ? validateEmail : undefined}
				/>
			))}
		</FieldGroup>
	);
});

function LinkFields({ item, edit, scope }: ItemFieldsProps<ResumeContactLink>) {
	const nameId = editorId("field", scope, item.id, "label");
	const urlId = editorId("field", scope, item.id, "url");
	return (
		<FieldGroup className="gap-3">
			<EditorField
				id={nameId}
				label="Link label"
				value={item.label}
				update={(label) => edit({ type: "update", id: item.id, changes: { label } }, nameId)}
			/>
			<EditorField
				id={urlId}
				label="Link URL"
				value={item.url}
				inputMode="url"
				validate={item.visible ? validateLink : undefined}
				update={(url) => edit({ type: "update", id: item.id, changes: { url } }, urlId)}
			/>
		</FieldGroup>
	);
}

const noLinks: ResumeContactLink[] = [];
const createLink = (): ResumeContactLink => ({
	id: crypto.randomUUID(),
	label: "",
	url: "",
	visible: true,
});
const editLinks: EditItem<ResumeContactLink> = (change, key) =>
	editorStore.getState().editLinks(change, key);
const linkLabel = (item: ResumeContactLink) => item.label;

function ContactLinks() {
	const links = useStore(editorStore, ({ draft }) => draft?.basics.links ?? noLinks);
	return (
		<EditorList
			items={links}
			scope={contactLinksScope}
			noun="Contact link"
			labelFor={linkLabel}
			fields={LinkFields}
			edit={editLinks}
			create={createLink}
		/>
	);
}

export function ContactSection() {
	const hasSampleContact = useStore(editorStore, ({ draft }) =>
		draft ? hasEarlyCareerSampleContact(draft.basics) : false,
	);
	return (
		<EditorPanel sectionId={contactPanelId} title="Header & Contact">
			<div className="flex flex-col gap-5">
				{hasSampleContact && (
					<p role="note" className="text-sm text-muted-foreground">
						Replace the sample contact details with your own before sending this resume.
					</p>
				)}
				<ContactDetails />
				<ContactLinks />
			</div>
		</EditorPanel>
	);
}
