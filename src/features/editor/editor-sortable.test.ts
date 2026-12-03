import { describe, expect, it } from "vitest";
import { getDropPosition } from "@/features/editor/editor-sortable";

describe("editor sortable drop", () => {
	const items = ["a", "b", "c", "d"];

	it("moves directly before a target above the item", () => {
		expect(getDropPosition(items, "c", "a")).toEqual({ index: 0, beforeId: "a" });
	});

	it("uses the next item's ID or the end when moving down", () => {
		expect(getDropPosition(items, "a", "b")).toEqual({ index: 1, beforeId: "c" });
		expect(getDropPosition(items, "a", "d")).toEqual({ index: 3, beforeId: null });
	});

	it("ignores unchanged or foreign targets", () => {
		expect(getDropPosition(items, "b", "b")).toBeUndefined();
		expect(getDropPosition(items, "b", "outside")).toBeUndefined();
	});
});
