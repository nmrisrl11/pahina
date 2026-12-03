import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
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
const liberationSource = fileURLToPath(new URL("../src/lib/exporters/fonts/", import.meta.url));
const liberationFonts = [
	"liberation-sans-bold.ttf",
	"liberation-sans-regular.ttf",
	"liberation-serif-bold.ttf",
];

async function writeCompressedFont(target, font) {
	// Use .gzip so static servers send bytes for the worker to decode.
	const temporary = `${target}.${process.pid}.tmp`;
	await writeFile(temporary, gzipSync(font, { level: 9 }));
	await rename(temporary, target);
}

const liberationNotice = new URL("../public/pdf-fonts/liberation/", import.meta.url);
await Promise.all([
	mkdir(destination, { recursive: true }),
	mkdir(liberationNotice, { recursive: true }),
]);
await Promise.all([
	copyFile(join(fontDirectory, "LICENSE"), join(destination, "OFL.txt")),
	...liberationFonts.map(async (file) => {
		const path = join(liberationSource, file);
		await writeCompressedFont(`${path}.gzip`, await readFile(path));
	}),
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
	const compressedName = `${name}.gzip`;
	if (!prepared.has(compressedName)) {
		const woff = await readFile(join(source, subset));
		await writeCompressedFont(join(destination, compressedName), await decompress(woff));
	}
	// Vite copies public assets verbatim, so drop the older uncompressed output after conversion.
	if (prepared.has(name)) await rm(join(destination, name), { force: true });
}
