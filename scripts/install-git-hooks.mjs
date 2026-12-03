import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const checkout = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { encoding: "utf8" });
if (checkout.status === 0 && checkout.stdout.trim() === "true") {
	const require = createRequire(import.meta.url);
	const setup = spawnSync(process.execPath, [require.resolve("lefthook"), "install"], {
		stdio: "inherit",
	});
	if (setup.error) throw setup.error;
	process.exitCode = setup.status ?? 1;
}
