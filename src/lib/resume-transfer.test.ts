import { expect, it } from "vitest";
import { createSampleResume } from "@/data/sample-resume";
import { parseBackupJson } from "@/schemas/backup-schema";
import {
	createTransferPairing,
	decodeResumeTransfer,
	encodeResumeTransfer,
	readPairingCode,
	readPairingQr,
	transferPeerId,
	transferRequestSchema,
} from "@/lib/resume-transfer";

it("generates a single pairing QR and an interchangeable typed code", async () => {
	const pairing = createTransferPairing();
	const typed = ` ${pairing.code.slice(0, 4)}-${pairing.code.slice(4).toLowerCase()} `;
	expect(readPairingCode(typed)).toEqual({ code: pairing.code });
	expect(readPairingQr(pairing.qr)).toEqual({ code: pairing.code, secret: pairing.secret });
	expect(await transferPeerId(pairing.code)).toMatch(/^pahina-v1-[a-f0-9]{64}$/u);
	expect(await transferPeerId(pairing.code)).not.toContain(pairing.code);
	expect(readPairingQr(pairing.qr.replace("pahina-pair:1:", "pahina-pair:2:"))).toBeNull();
	expect(readPairingCode("I1O0-9999")).toBeNull();
	expect(
		transferRequestSchema.safeParse({
			type: "request",
			version: 1,
			verification: "123456",
			secret: "fake",
		}).success,
	).toBe(false);
});

it("preserves complete resumes and rejects oversized, invalid or duplicated data", () => {
	const resume = createSampleResume("developer");
	resume.basics.fullName = "Léa Nguyễn";
	resume.experience[0].bullets[0].visible = false;
	const payload = encodeResumeTransfer([resume]);
	expect(decodeResumeTransfer(payload)).toEqual({ resumes: [resume], snapshots: [] });
	expect(() => encodeResumeTransfer([resume, resume])).toThrow("duplicate resume IDs");
	expect(() => decodeResumeTransfer("invalid")).toThrow("valid Pahina resumes");
	expect(() => decodeResumeTransfer("é".repeat(600_000))).toThrow("too large");
});

it("validates snapshot ownership and retains the legacy payload for older receivers", () => {
	const resume = createSampleResume("developer");
	const snapshot = {
		id: crypto.randomUUID(),
		resumeId: resume.id,
		name: "Saved application",
		createdAt: 123,
		resume,
	};
	const payload = encodeResumeTransfer([resume], [snapshot]);
	expect(decodeResumeTransfer(payload)).toEqual({ resumes: [resume], snapshots: [snapshot] });
	expect(parseBackupJson(encodeResumeTransfer([resume]))).toEqual({
		success: true,
		data: [resume],
	});
	expect(() => encodeResumeTransfer([resume], [snapshot, snapshot])).toThrow("unique");
	const malformed = JSON.parse(payload);
	malformed.snapshots[0].resume.id = crypto.randomUUID();
	expect(() => decodeResumeTransfer(JSON.stringify(malformed))).toThrow("valid Pahina resumes");
});
