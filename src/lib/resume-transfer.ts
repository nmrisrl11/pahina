import { z } from "zod";
import { serializeJsonBackup } from "@/lib/exporters/json-exporter";
import { parseBackupJson } from "@/schemas/backup-schema";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";
import { transferResumesSchema } from "@/schemas/resume-transfer-schema";

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const pairingCodeLength = 8;
const pairingCodePattern = /^[2-9A-HJ-NP-Z]+$/u;
const qrPrefix = "pahina-pair:1:";
const qrSecretSchema = z.string().regex(/^[a-f0-9]{32}$/u);
const maxPayloadBytes = 1024 * 1024;
const tooLarge = "This transfer is too large. Select fewer resumes or use a JSON backup.";

export type TransferPairing = { code: string; secret?: string };

export const transferRequestSchema = z.strictObject({
	type: z.literal("request"),
	version: z.literal(1),
	verification: z.string().regex(/^\d{6}$/u),
	secret: qrSecretSchema.optional(),
});

export const transferResponseSchema = z.strictObject({
	type: z.literal("resumes"),
	payload: z.string().min(1).max(maxPayloadBytes),
});

export const transferReceiptSchema = z.strictObject({ type: z.literal("received") });

function hex(bytes: Uint8Array) {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createTransferPairing() {
	const code = Array.from(
		crypto.getRandomValues(new Uint8Array(pairingCodeLength)),
		(byte) => alphabet[byte & 31],
	).join("");
	const secret = hex(crypto.getRandomValues(new Uint8Array(16)));
	return { code, secret, qr: `${qrPrefix}${code}:${secret}` };
}

export function readPairingCode(input: string) {
	const code = input.toUpperCase().replace(/[\s-]/gu, "");
	return code.length === pairingCodeLength && pairingCodePattern.test(code) ? { code } : null;
}

export function normalizePairingCodeInput(input: string) {
	return input
		.replace(/[^2-9A-HJ-NP-Za-hj-np-z]/gu, "")
		.slice(0, pairingCodeLength)
		.toUpperCase();
}

export function readPairingQr(input: string): TransferPairing | null {
	if (!input.startsWith(qrPrefix) || input.length !== qrPrefix.length + pairingCodeLength + 33)
		return null;
	const [code, secret] = input.slice(qrPrefix.length).split(":");
	if (
		code.length !== pairingCodeLength ||
		!pairingCodePattern.test(code) ||
		!qrSecretSchema.safeParse(secret).success
	)
		return null;
	return { code, secret };
}

export async function transferPeerId(code: string) {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(`pahina-transfer-v1:${code}`),
	);
	return `pahina-v1-${hex(new Uint8Array(digest))}`;
}

export function createTransferVerification() {
	const [value] = crypto.getRandomValues(new Uint32Array(1));
	return (value % 1_000_000).toString().padStart(6, "0");
}

export function encodeResumeTransfer(
	resumes: readonly ResumeDocument[],
	snapshots: readonly ResumeSnapshot[] = [],
) {
	const payload = serializeJsonBackup(transferResumesSchema.parse(resumes), undefined, snapshots);
	if (new Blob([payload]).size > maxPayloadBytes) throw new Error(tooLarge);
	return payload;
}

export function decodeResumeTransfer(payload: string) {
	if (payload.length > maxPayloadBytes || new Blob([payload]).size > maxPayloadBytes)
		throw new Error(tooLarge);

	const parsed = parseBackupJson(payload, { includeSnapshots: true });
	if (!parsed.success) throw new Error("This transfer does not contain valid Pahina resumes.");
	const result = transferResumesSchema.safeParse(parsed.data);
	if (!result.success) throw new Error("This transfer contains an invalid selection of resumes.");
	return { resumes: result.data, snapshots: parsed.snapshots ?? [] };
}
