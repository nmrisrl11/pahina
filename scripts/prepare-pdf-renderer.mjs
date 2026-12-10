import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { brotliCompressSync, constants } from "node:zlib";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@formepdf/core/pkg-web/forme_bg.wasm"));
const directory = new URL("../src/lib/exporters/renderer/", import.meta.url);
const artifact = new URL("forme.wasm.brotli", directory);
const fingerprint = new URL(".inputs", directory);
const quality = 11;
const input = createHash("sha256").update(wasm).update(String(quality)).digest("hex");

await mkdir(directory, { recursive: true });
try {
	if ((await readFile(fingerprint, "utf8")) === input && (await stat(artifact)).size) {
		process.exit(0);
	}
} catch (error) {
	if (error.code !== "ENOENT") throw error;
}

const compressed = brotliCompressSync(wasm, {
	params: { [constants.BROTLI_PARAM_QUALITY]: quality },
});
const temporary = new URL(`forme.wasm.${process.pid}.tmp`, directory);
await writeFile(temporary, compressed);
await rename(temporary, artifact);
await writeFile(fingerprint, input);
