import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1];

it.each([
	["dark", false, "dark", true],
	["light", true, "light", false],
	["system", true, "system", true],
	["invalid", false, "system", false],
	[null, true, "system", true],
] as const)(
	"applies %s before React renders when system dark is %s",
	(stored, system, preference, dark) => {
		expect(script).toBeDefined();
		const root = { dataset: {}, classList: { toggle: vi.fn() }, toggleAttribute: vi.fn() };
		const meta = { content: "" };
		runInNewContext(script!, {
			document: { documentElement: root, querySelector: () => meta },
			navigator: {},
			localStorage: {
				getItem(key: string) {
					expect(key).toBe("pahina:theme:v1");
					if (stored === null) throw new Error("Storage unavailable");
					return stored;
				},
			},
			matchMedia: () => ({ matches: system }),
		});
		expect(root.dataset).toEqual({ theme: preference });
		expect(root.toggleAttribute).toHaveBeenCalledWith("data-ios-standalone", false);
		expect(root.classList.toggle).toHaveBeenCalledWith("dark", dark);
		expect(meta.content).toBe(dark ? "#0a0a0a" : "#fafafa");
	},
);
