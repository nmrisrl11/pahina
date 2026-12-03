import { copyFile, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decompress } from "wawoff2";

const require = createRequire(import.meta.url);
const fontManifest = require.resolve("@fontsource-variable/noto-sans-sc/package.json");
const fontDirectory = dirname(fontManifest);
const { version } = require(fontManifest);
const source = join(fontDirectory, "files");
const destination = fileURLToPath(new URL(`../public/pdf-fonts/${version}/`, import.meta.url));
const subsets = (await readdir(source)).filter((name) =>
	/^noto-sans-sc-\d+-wght-normal\.woff2$/u.test(name),
);

const liberationNotice = new URL("../public/pdf-fonts/liberation/", import.meta.url);
await Promise.all([
	mkdir(destination, { recursive: true }),
	mkdir(liberationNotice, { recursive: true }),
]);
await Promise.all([
	copyFile(join(fontDirectory, "LICENSE"), join(destination, "OFL.txt")),
	...["OFL.txt", "AUTHORS"].map((file) =>
		copyFile(
			new URL(`../src/lib/exporters/fonts/${file}`, import.meta.url),
			new URL(file, liberationNotice),
		),
	),
]);
const prepared = new Set(await readdir(destination));
for (const subset of subsets) {
	const name = subset.replace(/\.woff2$/u, ".ttf");
	if (prepared.has(name)) continue;
	const target = join(destination, name);
	const compressed = await readFile(join(source, subset));
	// The decoder reuses its WASM memory. Copy the bytes before decoding the next subset.
	const font = Buffer.from(await decompress(compressed));
	const temporary = `${target}.${process.pid}.tmp`;
	await writeFile(temporary, font);
	await rename(temporary, target);
}
