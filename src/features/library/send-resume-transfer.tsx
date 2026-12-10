import { CircleCheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { TransferVerification } from "@/features/library/transfer-verification";
import { loadAppFeature } from "@/lib/load-app-feature";
import { createTransferPairing, encodeResumeTransfer } from "@/lib/resume-transfer";
import { hostResumeTransfer, type SendTransferState } from "@/lib/resume-transfer-session";
import { transferResumeLimit } from "@/schemas/resume-transfer-schema";

const sendStatus = {
	starting: "Starting a secure transfer…",
	sending: "Sending resumes…",
};

export function SendResumeTransfer({
	resumeIds,
	onClose,
}: {
	resumeIds: readonly string[];
	onClose: () => void;
}) {
	const [state, setState] = useState<SendTransferState>({ status: "starting" });
	const [pairingCode, setPairingCode] = useState("");
	const [qrImage, setQrImage] = useState<string>();
	const [snapshotCount, setSnapshotCount] = useState(0);
	const [attempt, setAttempt] = useState(0);
	const deliveredHeading = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		async function prepare() {
			try {
				if (resumeIds.length > transferResumeLimit)
					throw new Error(`Select up to ${transferResumeLimit} resumes per transfer.`);
				const { resumes, snapshots } = await resumeRepository.readBackup(resumeIds);
				if (resumes.length !== resumeIds.length)
					throw new Error("One of the selected resumes is no longer in the Library.");
				if (signal.aborted) return;

				const payload = encodeResumeTransfer(resumes);
				const pairing = createTransferPairing();
				setSnapshotCount(snapshots.length);
				setPairingCode(pairing.code);
				void loadAppFeature(() => import("qrcode"))
					.then(({ toDataURL }) => toDataURL(pairing.qr, { scale: 8, margin: 4 }))
					.then((image) => {
						if (!signal.aborted) setQrImage(image);
					})
					.catch(() => {
						// The typed code still works if the QR renderer cannot load.
					});
				await hostResumeTransfer({
					pairing,
					getPayload: (includeSnapshots) =>
						includeSnapshots && snapshots.length
							? encodeResumeTransfer(resumes, snapshots)
							: payload,
					signal,
					onState: setState,
				});
			} catch (cause) {
				if (!signal.aborted) {
					setState({
						status: "error",
						message: cause instanceof Error ? cause.message : "Could not prepare the transfer.",
					});
				}
			}
		}
		void prepare();
		return () => controller.abort();
	}, [attempt, resumeIds]);

	useEffect(() => {
		if (state.status === "sent") deliveredHeading.current?.focus();
	}, [state.status]);

	if (state.status === "error") {
		return (
			<div className="grid justify-items-start gap-3">
				<FieldError>{state.message}</FieldError>
				<Button
					onClick={() => {
						setState({ status: "starting" });
						setQrImage(undefined);
						setPairingCode("");
						setAttempt((previous) => previous + 1);
					}}
				>
					Start new transfer
				</Button>
			</div>
		);
	}
	if (state.status === "approve") {
		return (
			<TransferVerification
				number={state.verification}
				instruction="Send only if the other device shows the same number."
			>
				<Button variant="ghost" onClick={state.reject}>
					Reject
				</Button>
				<Button onClick={state.approve}>Send resumes</Button>
			</TransferVerification>
		);
	}
	if (state.status === "sent") {
		return (
			<>
				<div className="flex items-start gap-3">
					<CircleCheckIcon
						aria-hidden="true"
						className="mt-0.5 size-5 shrink-0 text-muted-foreground"
					/>
					<div className="grid gap-1">
						<h3 ref={deliveredHeading} tabIndex={-1} className="font-medium outline-none">
							Resumes delivered
						</h3>
						<p className="text-muted-foreground">Review and import them on the receiving device.</p>
					</div>
				</div>
				<DialogFooter>
					<Button onClick={onClose}>Done</Button>
				</DialogFooter>
			</>
		);
	}
	if (state.status !== "waiting") {
		return (
			<p role="status" className="text-muted-foreground">
				{sendStatus[state.status]}
			</p>
		);
	}
	return (
		<div className="grid justify-items-center gap-3 text-center">
			<p className="text-muted-foreground">
				On the other device, open{" "}
				<strong className="font-medium text-foreground">Transfer → Receive</strong>.
			</p>
			{qrImage && (
				<img
					src={qrImage}
					alt="Resume pairing QR code"
					width={224}
					height={224}
					className="aspect-square h-auto w-full max-w-56 rounded-md bg-white [image-rendering:pixelated]"
				/>
			)}
			<div className="grid w-full gap-1 rounded-md border bg-surface p-3">
				<p id="pairing-code-label" className="text-xs text-muted-foreground">
					Pairing code
				</p>
				<output
					aria-labelledby="pairing-code-label"
					className="font-mono text-xl tracking-widest tabular-nums"
				>
					{pairingCode.slice(0, 4)}-{pairingCode.slice(4)}
				</output>
			</div>
			<p className="text-xs text-muted-foreground">
				Keep this screen open. The code expires after 3 minutes.
			</p>
			{snapshotCount > 0 && (
				<p className="text-xs text-muted-foreground">
					Includes {snapshotCount} saved {snapshotCount === 1 ? "snapshot" : "snapshots"} when the
					receiving device supports snapshot history.
				</p>
			)}
		</div>
	);
}
