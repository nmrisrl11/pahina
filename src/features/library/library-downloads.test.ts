import { expect, it, vi } from "vitest";
import { createBlankResume } from "@/data/sample-resume";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { startBatch } from "@/features/library/library-downloads";

it("does not create a selected backup when a resume disappears before the read", async () => {
	const saved = createBlankResume("Available draft");
	const missing = createBlankResume("Removed draft");
	const read = vi.spyOn(resumeRepository, "getByIds").mockResolvedValue([saved, undefined]);
	try {
		const result = await startBatch(
			[saved, missing],
			"json",
			new AbortController().signal,
			vi.fn(),
		);
		expect(read).toHaveBeenCalledExactlyOnceWith([saved.id, missing.id]);
		expect(result).toEqual({ format: "json", count: 2, missing: ["Removed draft"], file: null });
	} finally {
		read.mockRestore();
	}
});
