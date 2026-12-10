import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
	importResumeTransfer,
	reviewResumeTransfer,
	TransferReviewChangedError,
	type TransferDecision,
	type TransferReview,
} from "@/db/repositories/resume-transfer-repository";
import { TransferQrScanner } from "@/features/library/transfer-qr-scanner";
import { TransferVerification } from "@/features/library/transfer-verification";
import { describeCoverLetters } from "@/lib/cover-letters";
import { serializeResumeText } from "@/lib/resume-plain-text";
import { displayResumeTitle } from "@/lib/resume-text";
import {
	normalizePairingCodeInput,
	pairingCodeLength,
	readPairingCode,
	readPairingQr,
	type TransferPairing,
} from "@/lib/resume-transfer";
import { joinResumeTransfer, type ReceiveTransferState } from "@/lib/resume-transfer-session";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";

const editedDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const decisions = new Map<string, TransferDecision>([
	["keep-local", "keep-local"],
	["keep-incoming", "keep-incoming"],
	["keep-both", "keep-both"],
]);

function VersionDetails({
	label,
	resume,
	showCoverLetter,
}: {
	label: string;
	resume: ResumeDocument;
	showCoverLetter: boolean;
}) {
	const date = new Date(resume.updatedAt);
	return (
		<div className="min-w-0 rounded-md border bg-surface p-2.5">
			<p className="text-xs font-medium">{label}</p>
			<p dir="auto" className="mt-1 wrap-anywhere">
				{displayResumeTitle(resume.title)}
			</p>
			<p className="text-xs text-muted-foreground">
				{Number.isNaN(date.getTime()) ? "Unknown edit date" : editedDate.format(date)} ·{" "}
				{resume.appearance.paperSize === "a4" ? "A4" : "Letter"}
			</p>
			<pre
				tabIndex={0}
				aria-label={`${label} resume text`}
				className="mt-2 max-h-36 overflow-auto rounded-sm bg-surface-subtle p-2 font-mono text-xs wrap-anywhere whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring"
			>
				{serializeResumeText(resume) || "Empty resume"}
			</pre>
			{showCoverLetter && (
				<pre
					dir="auto"
					tabIndex={0}
					aria-label={`${label} cover letters`}
					className="mt-2 max-h-36 overflow-auto rounded-sm bg-surface-subtle p-2 font-mono text-xs wrap-anywhere whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring"
				>
					<strong>Cover letters</strong>
					{"\n"}
					{describeCoverLetters(resume) || "No cover letters"}
				</pre>
			)}
		</div>
	);
}

function ReviewTransfer({
	review,
	choices,
	onChoice,
}: {
	review: TransferReview[];
	choices: ReadonlyMap<string, TransferDecision>;
	onChoice: (id: string, choice: TransferDecision | undefined) => void;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => heading.current?.focus(), []);

	return (
		<div className="grid gap-2">
			<h3 ref={heading} tabIndex={-1} className="font-medium outline-none">
				Review resumes
			</h3>
			<p className="text-sm text-muted-foreground">
				{review.some(({ kind }) => kind === "conflict")
					? "Choose which version to keep for each conflict."
					: review.some(({ kind, newSnapshots }) => kind === "new" || newSnapshots.length)
						? "Review what will be added to your Library."
						: "Your Library already has these versions."}
			</p>
			<ul className="divide-y rounded-md border" aria-label="Received resumes">
				{review.map(({ incoming, local, kind, snapshots, newSnapshots }) => (
					<li key={incoming.id} className="grid gap-2 p-3">
						<p dir="auto" className="font-medium wrap-anywhere">
							{displayResumeTitle(incoming.title)}
						</p>
						{kind === "conflict" && local ? (
							<>
								<p className="text-xs text-muted-foreground">
									A different version is in this Library.
								</p>
								<details>
									<summary className="cursor-pointer text-sm underline-offset-4 hover:underline">
										Compare versions
									</summary>
									<div className="mt-2 grid gap-2 sm:grid-cols-2">
										<VersionDetails
											label="This device"
											resume={local}
											showCoverLetter={
												describeCoverLetters(local) !== describeCoverLetters(incoming)
											}
										/>
										<VersionDetails
											label="Incoming"
											resume={incoming}
											showCoverLetter={
												describeCoverLetters(local) !== describeCoverLetters(incoming)
											}
										/>
									</div>
								</details>
								<div className="flex flex-wrap items-center gap-2">
									<FieldLabel htmlFor={`transfer-choice-${incoming.id}`} className="text-xs">
										Choose a version
										<span className="sr-only"> for {displayResumeTitle(incoming.title)}</span>
									</FieldLabel>
									<select
										id={`transfer-choice-${incoming.id}`}
										className="min-h-9 max-w-full rounded-md border border-input bg-surface px-2 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm pointer-coarse:min-h-11"
										value={choices.get(incoming.id) ?? ""}
										onChange={(event) => onChoice(incoming.id, decisions.get(event.target.value))}
									>
										<option value="" disabled>
											Select an option
										</option>
										<option value="keep-local">Keep this device’s version</option>
										<option value="keep-incoming">Use incoming version</option>
										<option value="keep-both">Keep both versions</option>
									</select>
								</div>
							</>
						) : (
							<p className="text-xs text-muted-foreground">
								{kind === "new" ? "New resume" : "Already in this Library"}
							</p>
						)}
						{snapshots.length > 0 && (
							<SnapshotTransferDetails
								snapshots={snapshots}
								newSnapshots={newSnapshots}
								choice={
									choices.get(incoming.id) ?? (kind === "conflict" ? undefined : "keep-incoming")
								}
							/>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}

function SnapshotTransferDetails({
	snapshots,
	newSnapshots,
	choice,
}: {
	snapshots: ResumeSnapshot[];
	newSnapshots: ResumeSnapshot[];
	choice?: TransferDecision;
}) {
	if (choice === "keep-local") {
		return <p className="text-xs text-muted-foreground">Incoming snapshots will be skipped.</p>;
	}
	const history = choice === "keep-incoming" ? newSnapshots : snapshots;
	if (history.length === 0) {
		return <p className="text-xs text-muted-foreground">These snapshots are already saved here.</p>;
	}
	return (
		<details>
			<summary className="cursor-pointer text-sm underline-offset-4 hover:underline">
				{choice ? "Snapshots to import" : "Incoming snapshots"} ({history.length})
			</summary>
			<ul className="mt-2 grid gap-2 rounded-md bg-surface p-2.5">
				{[...history]
					.sort((a, b) => b.createdAt - a.createdAt)
					.map(({ id, name, createdAt }) => {
						const saved = new Date(createdAt);
						return (
							<li key={id} className="grid gap-0.5">
								<span dir="auto" className="text-sm wrap-anywhere">
									{name}
								</span>
								<span className="text-xs text-muted-foreground">
									{Number.isNaN(saved.getTime()) ? "Unknown save date" : editedDate.format(saved)}
								</span>
							</li>
						);
					})}
			</ul>
		</details>
	);
}

export function ReceiveResumeTransfer({
	busy,
	setBusy,
	onClose,
	onImported,
}: {
	busy: boolean;
	setBusy: (value: boolean) => void;
	onClose: () => void;
	onImported: (count: number, snapshots: number) => void;
}) {
	const connection = useRef<AbortController>(undefined);
	const importing = useRef(false);
	const [state, setState] = useState<Exclude<ReceiveTransferState, { status: "error" }>>();
	const [code, setCode] = useState("");
	const [review, setReview] = useState<TransferReview[]>();
	const [choices, setChoices] = useState(new Map<string, TransferDecision>());
	const [error, setError] = useState<string>();

	useEffect(() => () => connection.current?.abort(), []);

	const connect = useCallback((pairing: TransferPairing) => {
		if (connection.current) return;
		const controller = new AbortController();
		connection.current = controller;
		setError(undefined);
		setState({ status: "connecting" });
		void joinResumeTransfer({
			pairing,
			signal: controller.signal,
			onState: (next) => {
				if (connection.current !== controller) return;
				if (next.status === "error") {
					controller.abort();
					connection.current = undefined;
					setState(undefined);
					setError(next.message);
				} else {
					setState(next);
				}
			},
			onReceived: async ({ resumes, snapshots }) => {
				const rows = await reviewResumeTransfer(resumes, snapshots);
				if (!controller.signal.aborted) setReview(rows);
			},
		});
	}, []);

	const acceptCode = useCallback(
		(text: string) => {
			const pairing = readPairingQr(text);
			if (!pairing) return false;
			connect(pairing);
			return true;
		},
		[connect],
	);

	async function importReviewed() {
		if (!review || importing.current) return;
		importing.current = true;
		setError(undefined);
		setBusy(true);
		try {
			const { resumes, snapshots } = await importResumeTransfer(review, choices);
			if (resumes > 0 || snapshots > 0) onImported(resumes, snapshots);
			onClose();
		} catch (cause) {
			if (cause instanceof TransferReviewChangedError) {
				try {
					setReview(
						await reviewResumeTransfer(
							review.map(({ incoming }) => incoming),
							review.flatMap(({ snapshots }) => snapshots),
						),
					);
					setChoices(new Map());
				} catch {
					setError("The updated Library could not be read. Close the dialog and try again.");
					return;
				}
			}
			setError(cause instanceof Error ? cause.message : "Could not import the resumes.");
		} finally {
			importing.current = false;
			setBusy(false);
		}
	}

	if (review) {
		const unresolved = review.some(
			({ incoming, kind }) => kind === "conflict" && !choices.has(incoming.id),
		);
		const imports = review.some(
			({ incoming, kind, newSnapshots }) =>
				kind === "new" ||
				(kind === "identical" && newSnapshots.length > 0) ||
				(kind === "conflict" &&
					["keep-incoming", "keep-both"].includes(choices.get(incoming.id) ?? "")),
		);
		return (
			<>
				<fieldset disabled={busy} className="min-w-0">
					<ReviewTransfer
						review={review}
						choices={choices}
						onChoice={(id, choice) => {
							setChoices((current) => {
								const next = new Map(current);
								if (choice) next.set(id, choice);
								else next.delete(id);
								return next;
							});
						}}
					/>
				</fieldset>
				<FieldError>{error}</FieldError>
				<DialogFooter>
					<Button variant="ghost" disabled={busy} onClick={onClose}>
						Cancel
					</Button>
					<Button disabled={unresolved || busy} onClick={() => void importReviewed()}>
						{busy ? "Importing…" : imports || unresolved ? "Import resumes" : "Done"}
					</Button>
				</DialogFooter>
			</>
		);
	}

	if (state) {
		const cancel = () => {
			connection.current?.abort();
			connection.current = undefined;
			setState(undefined);
		};
		return (
			<>
				{state.status === "confirm" ? (
					<TransferVerification
						number={state.verification}
						instruction="If the number matches, approve the transfer on the sending device."
					>
						<Button variant="ghost" onClick={cancel}>
							Cancel connection
						</Button>
					</TransferVerification>
				) : (
					<>
						<p role="status" className="text-muted-foreground">
							{state.status === "connecting"
								? "Connecting to the sending device…"
								: "Checking received resumes…"}
						</p>
						<DialogFooter>
							<Button variant="ghost" onClick={cancel}>
								Cancel connection
							</Button>
						</DialogFooter>
					</>
				)}
			</>
		);
	}

	const pairing = readPairingCode(code);

	return (
		<>
			<div className="grid gap-2">
				<p className="text-muted-foreground">Scan the QR code shown on the sending device.</p>
				<TransferQrScanner onCode={acceptCode} />
			</div>
			<form
				className="min-w-0 border-t pt-4"
				onSubmit={(event) => {
					event.preventDefault();
					if (pairing) connect(pairing);
				}}
			>
				<Field>
					<FieldLabel htmlFor="incoming-pairing-code">Or enter a pairing code</FieldLabel>
					<div className="flex items-center gap-2">
						<Input
							id="incoming-pairing-code"
							value={code}
							minLength={pairingCodeLength}
							maxLength={pairingCodeLength}
							required
							spellCheck={false}
							autoCapitalize="characters"
							autoComplete="off"
							aria-describedby={error ? "pairing-hint pairing-error" : "pairing-hint"}
							className="font-mono tracking-wider pointer-coarse:h-11"
							onChange={({ currentTarget: input }) => {
								const next = normalizePairingCodeInput(input.value);
								if (input.value !== next) {
									const cursor = normalizePairingCodeInput(
										input.value.slice(0, input.selectionStart ?? input.value.length),
									).length;
									input.value = next;
									input.setSelectionRange(cursor, cursor);
								}
								setCode(next);
								setError(undefined);
							}}
							onPaste={(event) => {
								event.preventDefault();
								const input = event.currentTarget;
								const start = input.selectionStart ?? input.value.length;
								const end = input.selectionEnd ?? start;
								const available = pairingCodeLength - input.value.length + end - start;
								const pasted = normalizePairingCodeInput(event.clipboardData.getData("text")).slice(
									0,
									available,
								);
								if (!pasted) return;
								input.value = input.value.slice(0, start) + pasted + input.value.slice(end);
								input.setSelectionRange(start + pasted.length, start + pasted.length);
								setCode(input.value);
								setError(undefined);
							}}
						/>
						<Button
							variant="outline"
							type="submit"
							disabled={!pairing}
							className="pointer-coarse:min-h-11"
						>
							Connect
						</Button>
					</div>
					<p id="pairing-hint" className="text-xs text-muted-foreground">
						Use all {pairingCodeLength} characters shown on the sending device.
					</p>
					<FieldError id="pairing-error">{error}</FieldError>
				</Field>
			</form>
		</>
	);
}
