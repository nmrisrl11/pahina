import type { DataConnection } from "peerjs";
import { loadAppFeature } from "@/lib/load-app-feature";
import {
	createTransferVerification,
	decodeResumeTransfer,
	transferPeerId,
	transferReceiptSchema,
	transferRequestSchema,
	transferResponseSchema,
	type TransferPairing,
} from "@/lib/resume-transfer";

type TransferFailure = { status: "error"; message: string };
export type SendTransferState =
	| { status: "starting" | "waiting" | "sending" | "sent" }
	| { status: "approve"; verification: string; approve: () => void; reject: () => void }
	| TransferFailure;
export type ReceiveTransferState =
	| { status: "connecting" | "checking" }
	| { status: "confirm"; verification: string }
	| TransferFailure;

const connectionTimeout = 30_000;
const sessionTimeout = 180_000;
const reviewTimeout = 45_000;
const connectionLost = "The connection closed. Check both devices and try again.";
const offlineMessage = "Device transfer needs an internet connection. Use a JSON backup offline.";

async function openTransferPeer(
	signal: AbortSignal,
	report: (state: TransferFailure) => void,
	code?: string,
) {
	if (!navigator.onLine) throw new Error(offlineMessage);
	const { Peer } = await loadAppFeature(() => import("peerjs"));
	const id = code ? await transferPeerId(code) : undefined;
	if (signal.aborted) return;

	const peer = id ? new Peer(id) : new Peer();
	let closed = false;
	let timer: number | undefined;

	function close() {
		if (closed) return;
		closed = true;
		window.clearTimeout(timer);
		signal.removeEventListener("abort", close);
		peer.destroy();
	}

	function fail(message: string) {
		if (closed) return;
		close();
		report({ status: "error", message });
	}

	function arm(duration: number, expired: () => void) {
		window.clearTimeout(timer);
		timer = window.setTimeout(expired, duration);
	}

	signal.addEventListener("abort", close, { once: true });
	peer.on("error", ({ type }) => {
		switch (type) {
			case "peer-unavailable":
				fail("Couldn’t find the sending device. Check the code or scan again.");
				break;
			case "unavailable-id":
				fail("That pairing code is already in use. Start a new transfer.");
				break;
			default:
				fail("Couldn’t connect to device transfer. Check your connection or use a JSON backup.");
		}
	});
	peer.on("disconnected", () => fail(connectionLost));
	arm(connectionTimeout, () =>
		fail("Couldn’t reach the pairing service. Try again or use a JSON backup."),
	);

	return { peer, arm, close, fail, isClosed: () => closed };
}

export async function hostResumeTransfer({
	pairing,
	getPayload,
	signal,
	onState,
}: {
	pairing: Required<TransferPairing>;
	getPayload: (includeSnapshots: boolean) => string;
	signal: AbortSignal;
	onState: (state: SendTransferState) => void;
}) {
	try {
		const session = await openTransferPeer(signal, onState, pairing.code);
		if (!session || session.isClosed()) return;
		let connection: DataConnection | undefined;
		let requestTimer: number | undefined;
		let approved = false;

		const clearRequestTimer = () => window.clearTimeout(requestTimer);
		signal.addEventListener("abort", clearRequestTimer, { once: true });
		session.peer.on("close", clearRequestTimer);
		session.peer.on("open", () => {
			onState({ status: "waiting" });
			session.arm(sessionTimeout, () =>
				session.fail("This pairing code expired. Start a new transfer."),
			);
		});
		session.peer.on("connection", (candidate) => {
			if (session.isClosed() || connection) {
				candidate.close();
				return;
			}
			connection = candidate;

			const release = () => {
				if (session.isClosed() || connection !== candidate) return;
				clearRequestTimer();
				if (approved) {
					session.fail(connectionLost);
					return;
				}
				connection = undefined;
				candidate.close();
				onState({ status: "waiting" });
			};

			const send = () => {
				if (session.isClosed() || connection !== candidate || !candidate.open || approved) return;
				let payload: string;
				try {
					payload = getPayload(candidate.metadata?.snapshotHistory === true);
				} catch (cause) {
					session.fail(transferMessage(cause));
					return;
				}
				approved = true;
				clearRequestTimer();
				onState({ status: "sending" });
				session.arm(reviewTimeout, () =>
					session.fail("The other device didn’t confirm receipt. Try again."),
				);
				candidate.send({ type: "resumes", payload });
			};

			requestTimer = window.setTimeout(release, connectionTimeout);
			candidate.on("close", release);
			candidate.on("error", release);
			let requested = false;

			candidate.on("data", (data) => {
				if (session.isClosed() || connection !== candidate) return;
				if (approved) {
					if (!transferReceiptSchema.safeParse(data).success) return;
					session.close();
					onState({ status: "sent" });
					return;
				}
				if (requested) return;
				const request = transferRequestSchema.safeParse(data);
				if (!request.success) {
					release();
					return;
				}
				requested = true;
				const { secret, verification } = request.data;
				if (secret !== undefined) {
					if (secret === pairing.secret) send();
					else release();
					return;
				}
				clearRequestTimer();
				requestTimer = window.setTimeout(release, reviewTimeout);
				onState({ status: "approve", verification, approve: send, reject: release });
			});
		});
	} catch (cause) {
		if (!signal.aborted) onState({ status: "error", message: transferMessage(cause) });
	}
}

export async function joinResumeTransfer({
	pairing,
	signal,
	onState,
	onReceived,
}: {
	pairing: TransferPairing;
	signal: AbortSignal;
	onState: (state: ReceiveTransferState) => void;
	onReceived: (transfer: ReturnType<typeof decodeResumeTransfer>) => Promise<void>;
}) {
	try {
		const hostId = await transferPeerId(pairing.code);
		const session = await openTransferPeer(signal, onState);
		if (!session || session.isClosed()) return;

		session.peer.on("open", () => {
			const connection = session.peer.connect(hostId, {
				reliable: true,
				// Older senders still receive the same strict v1 request.
				metadata: { snapshotHistory: true },
			});
			let checking = false;
			let received = false;
			connection.on("open", () => {
				const verification = createTransferVerification();
				if (!pairing.secret) onState({ status: "confirm", verification });
				session.arm(reviewTimeout, () =>
					session.fail("The sender didn’t complete the transfer. Try again."),
				);
				connection.send({
					type: "request",
					version: 1,
					verification,
					...(pairing.secret ? { secret: pairing.secret } : {}),
				});
			});
			connection.on("data", async (message) => {
				if (checking || received || session.isClosed()) return;
				checking = true;
				onState({ status: "checking" });
				session.arm(reviewTimeout, () => session.fail("Reviewing the received resumes timed out."));
				try {
					const response = transferResponseSchema.parse(message);
					await onReceived(decodeResumeTransfer(response.payload));
					if (session.isClosed()) return;
					received = true;
					connection.send({ type: "received" });
					session.arm(connectionTimeout, session.close);
				} catch {
					session.fail("Couldn’t review the received resumes. Ask the sender to try again.");
				}
			});
			connection.on("error", () => {
				if (received) session.close();
				else session.fail(connectionLost);
			});
			connection.on("close", () => {
				if (received) session.close();
				else session.fail(connectionLost);
			});
		});
	} catch (cause) {
		if (!signal.aborted) onState({ status: "error", message: transferMessage(cause) });
	}
}

function transferMessage(cause: unknown) {
	return cause instanceof Error ? cause.message : "Couldn’t start device transfer. Try again.";
}
