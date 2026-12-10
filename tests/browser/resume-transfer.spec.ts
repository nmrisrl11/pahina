import { randomUUID } from "node:crypto";
import {
	expect,
	test,
	type BrowserContext,
	type Page,
	type WebSocketRoute,
} from "@playwright/test";
import { createBlankResume, createSampleResume } from "../../src/data/sample-resume";
import type { ResumeDocument } from "../../src/schemas/resume-schema";

const liveSignaling = process.env.PAHINA_LIVE_PEERJS === "1";

if (!liveSignaling)
	test.use({ launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] } });

async function loadLibrary(page: Page, resumes: ResumeDocument[]) {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "fixture.json",
		mimeType: "application/json",
		buffer: Buffer.from(
			JSON.stringify({
				app: "pahina",
				exportVersion: 1,
				exportedAt: new Date().toISOString(),
				resumes,
			}),
		),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
}

async function useLocalSignaling(...contexts: BrowserContext[]) {
	if (liveSignaling) return;
	const peers = new Map<string, WebSocketRoute>();
	await Promise.all(
		contexts.map(async (context) => {
			await context.addInitScript(() => {
				// Use real data channels with local candidates. Only the signaling service is simulated.
				const NativePeerConnection = window.RTCPeerConnection;
				window.RTCPeerConnection = class extends NativePeerConnection {
					constructor(configuration?: RTCConfiguration) {
						super({ ...configuration, iceServers: [] });
					}
				};
			});
			await context.route("https://0.peerjs.com/peerjs/id?**", (route) =>
				route.fulfill({ body: randomUUID(), headers: { "Access-Control-Allow-Origin": "*" } }),
			);
			await context.routeWebSocket(/^wss:\/\/0\.peerjs\.com(?::443)?\/peerjs\?/u, (socket) => {
				const id = new URL(socket.url()).searchParams.get("id");
				if (!id) throw new Error("Missing PeerJS ID");
				peers.set(id, socket);
				socket.onClose(() => {
					peers.delete(id);
				});
				socket.onMessage((message) => {
					const packet = JSON.parse(message.toString()) as { type: string; dst?: string };
					if (!packet.dst) return;
					const target = peers.get(packet.dst);
					if (target) target.send(JSON.stringify({ ...packet, src: id }));
					else if (packet.type === "OFFER")
						socket.send(JSON.stringify({ type: "EXPIRE", src: packet.dst }));
				});
				socket.send(JSON.stringify({ type: "OPEN" }));
			});
		}),
	);
}

async function openReceiver(page: Page) {
	await page.getByRole("button", { name: "Transfer", exact: true }).click();
	await page
		.getByRole("dialog", { name: "Device transfer" })
		.getByRole("button", { name: "Receive", exact: true })
		.click();
	return page.getByRole("dialog", { name: "Receive resumes" });
}

test("scans one pairing QR for a batch and reviews conflicts before importing", async ({
	page: sender,
	browser,
	baseURL,
}) => {
	const otherDevice = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
	try {
		await useLocalSignaling(sender.context(), otherDevice);
		const incoming = {
			...createSampleResume("developer"),
			title: "Shared resume",
			summary: "Incoming summary",
			coverLetters: [
				{ id: randomUUID(), title: "Editorial role", text: "Letter for the editorial job." },
				{ id: randomUUID(), title: "Research role", text: "Letter for the research job." },
			],
		};
		const newResume = {
			...createBlankResume("New resume"),
			summary: "Content for a large data-channel message. ".repeat(2_500),
		};
		const omitted = createBlankResume("Unselected resume");
		await loadLibrary(sender, [incoming, newResume, omitted]);
		await sender.getByRole("link", { name: /^Shared resume /u }).click();
		await sender.getByRole("button", { name: /^Resume switcher/ }).click();
		await sender.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
		const snapshots = sender.getByRole("dialog");
		await snapshots.getByRole("textbox", { name: "Snapshot name" }).fill("Application history");
		await snapshots.getByRole("button", { name: "Save snapshot" }).click();
		await expect(snapshots.getByRole("button", { name: /^Application history/u })).toBeVisible();
		await sender.keyboard.press("Escape");
		await sender.getByRole("link", { name: "Library", exact: true }).click();
		for (const title of [incoming.title, newResume.title]) {
			await sender
				.getByRole("link")
				.filter({ has: sender.getByText(title, { exact: true }) })
				.hover();
			await sender
				.locator("label")
				.filter({
					has: sender.getByRole("checkbox", { name: `Select ${title}`, exact: true }),
				})
				.click();
		}
		await sender
			.getByRole("group", { name: "Selected resumes" })
			.getByRole("button", { name: "Export & send" })
			.click();
		await sender.getByRole("menuitem", { name: "Send to another device" }).click();
		const send = sender.getByRole("dialog", { name: "Send resumes" });
		const qr = send.getByRole("img", { name: "Resume pairing QR code" });
		await expect(qr).toBeVisible({ timeout: 15_000 });
		expect(await qr.evaluate((image) => image.clientWidth - image.clientHeight)).toBe(0);
		const src = (await qr.getAttribute("src"))!;

		const receiver = await otherDevice.newPage();
		await loadLibrary(receiver, [{ ...incoming, summary: "Local summary", coverLetters: [] }]);
		const receive = await openReceiver(receiver);
		await receiver.evaluate(async (dataUrl) => {
			const image = new Image();
			image.src = dataUrl;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.naturalWidth;
			canvas.height = image.naturalHeight;
			const ctx = canvas.getContext("2d")!;
			const stream = canvas.captureStream(5);
			const [track] = stream.getVideoTracks();
			const draw = window.setInterval(() => {
				if (track.readyState === "ended") window.clearInterval(draw);
				else ctx.drawImage(image, 0, 0);
			}, 200);
			Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => stream });
		}, src);
		await receive.getByRole("button", { name: "Start camera" }).click();
		await expect(receive.getByRole("heading", { name: "Review resumes" })).toBeFocused({
			timeout: 20_000,
		});
		await expect(receive.getByLabel("QR scanner camera")).toHaveCount(0);
		await expect(send.getByText(/^Resumes delivered/u)).toBeVisible();
		const importButton = receive.getByRole("button", { name: "Import resumes", exact: true });
		await expect(importButton).toBeDisabled();
		await expect(receive.getByText(newResume.title, { exact: true }).first()).toBeVisible();
		await expect(receive.getByText(omitted.title, { exact: true })).toHaveCount(0);
		await receive.getByText("Compare versions", { exact: true }).click();
		await expect(receive.getByText("Local summary", { exact: false })).toBeVisible();
		await expect(receive.getByText("Incoming summary", { exact: false })).toBeVisible();
		await expect(receive.getByLabel("Incoming cover letters")).toContainText(
			"Letter for the research job.",
		);
		await receive.getByText("Incoming snapshots (1)", { exact: true }).click();
		await expect(receive.getByText("Application history", { exact: true })).toBeVisible();
		const choice = receive.getByRole("combobox", { name: "Choose a version for Shared resume" });
		await choice.selectOption("keep-local");
		await expect(receive.getByText("Incoming snapshots will be skipped.")).toBeVisible();
		await choice.selectOption("keep-both");
		await receive.getByText("Snapshots to import (1)", { exact: true }).click();
		await expect(receive.getByText("Application history", { exact: true })).toBeVisible();
		await importButton.click();
		await expect(receive).toBeHidden();
		await expect(
			receiver.getByRole("link", { name: /^Shared resume \(Received\)/u }),
		).toBeVisible();
		await expect(receiver.getByRole("link", { name: /^Shared resume (?!\()/u })).toBeVisible();
		await expect(receiver.getByRole("link", { name: /^New resume /u })).toBeVisible();
		await expect(receiver.getByRole("link", { name: /^Unselected resume/u })).toHaveCount(0);
		await receiver.getByRole("link", { name: /^Shared resume (?!\()/u }).click();
		await receiver.getByRole("button", { name: /^Resume switcher/ }).click();
		await receiver.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
		await expect(receiver.getByText("No snapshots yet.")).toBeVisible();
		await receiver.keyboard.press("Escape");
		await receiver.getByRole("link", { name: "Library", exact: true }).click();
		await receiver.getByRole("link", { name: /^Shared resume \(Received\)/u }).click();
		const switcher = receiver.getByRole("button", { name: /^Resume switcher/ });
		await switcher.click();
		await receiver.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
		await expect(receiver.getByRole("button", { name: /^Application history/u })).toBeVisible();
		await receiver.keyboard.press("Escape");
		await switcher.click();
		await receiver.getByRole("menuitem", { name: "Cover letter", exact: true }).click();
		const letterField = receiver.getByRole("textbox", { name: "Letter text" });
		await expect(letterField).toHaveValue("Letter for the editorial job.");
		await receiver
			.getByRole("combobox", { name: "Saved letters" })
			.selectOption({ label: "Research role" });
		await expect(letterField).toHaveValue("Letter for the research job.");
	} finally {
		await otherDevice.close();
	}
});

test("connects with a short code and waits for sender approval", async ({
	page: sender,
	browser,
	baseURL,
}) => {
	const otherDevice = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
	try {
		await useLocalSignaling(sender.context(), otherDevice);
		await sender.setViewportSize({ width: 390, height: 844 });
		const included = { ...createSampleResume("developer"), title: "Send this resume" };
		const omitted = createBlankResume("Leave this resume");
		await loadLibrary(sender, [included, omitted]);
		await sender.getByRole("button", { name: "Transfer", exact: true }).click();
		await sender
			.getByRole("dialog", { name: "Device transfer" })
			.getByRole("button", { name: "Send", exact: true })
			.click();
		const picker = sender.getByRole("dialog", { name: "Select resumes to send" });
		await expect(picker.getByRole("button", { name: "Continue" })).toBeDisabled();
		await picker.getByRole("checkbox", { name: included.title }).check();
		await picker.getByRole("button", { name: "Continue" }).click();
		const send = sender.getByRole("dialog", { name: "Send resumes" });
		const pairingCode = send.getByLabel("Pairing code", { exact: true });
		await expect(pairingCode).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/u, { timeout: 15_000 });
		const code = (await pairingCode.textContent())!.trim();

		const receiver = await otherDevice.newPage();
		await receiver.goto("/");
		await receiver.getByRole("link", { name: "Library", exact: true }).click();
		const receive = await openReceiver(receiver);
		const input = receive.getByRole("textbox", { name: "Or enter a pairing code" });
		const connect = receive.getByRole("button", { name: "Connect", exact: true });
		await input.pressSequentially("a!o03");
		await expect(input).toHaveValue("A3");
		await expect(connect).toBeDisabled();
		await input.pressSequentially("23456789");
		await expect(input).toHaveValue("A3234567");
		await expect(connect).toBeEnabled();
		await input.fill("");
		await input.evaluate((element, formatted) => {
			const clipboardData = new DataTransfer();
			clipboardData.setData("text/plain", ` ${formatted.toLowerCase()} \n`);
			element.dispatchEvent(
				new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
			);
		}, code);
		await expect(input).toHaveValue(code.replace("-", ""));
		await connect.click();
		await expect(send.getByRole("heading", { name: "Match the verification number" })).toBeFocused({
			timeout: 20_000,
		});
		const senderVerification = send.getByLabel("Verification number");
		const receiverVerification = receive.getByLabel("Verification number");
		await expect(
			receive.getByRole("heading", { name: "Match the verification number" }),
		).toBeFocused();
		await expect(senderVerification).toHaveText(/^\d{6}$/u);
		await expect(receiverVerification).toHaveText((await senderVerification.textContent())!.trim());
		const review = receive.getByRole("heading", { name: "Review resumes" });
		await expect(review).toHaveCount(0);
		await send.getByRole("button", { name: "Reject" }).click();
		await expect(receive.getByRole("alert")).toHaveText(/connection closed/u);
		await expect(review).toHaveCount(0);
		await connect.click();
		await expect(send.getByRole("heading", { name: "Match the verification number" })).toBeFocused({
			timeout: 20_000,
		});
		await send.getByRole("button", { name: "Send resumes", exact: true }).click();
		await expect(review).toBeFocused({ timeout: 20_000 });
		await expect(send.getByRole("heading", { name: "Resumes delivered" })).toBeFocused();
		await send.getByRole("button", { name: "Done", exact: true }).click();
		await expect(sender.getByRole("button", { name: "Transfer", exact: true })).toBeFocused();
		await expect(receive.getByText(included.title, { exact: true })).toBeVisible();
		await expect(receive.getByText(omitted.title, { exact: true })).toHaveCount(0);
		await receive.getByRole("button", { name: "Import resumes" }).click();
		await expect(receive).toBeHidden();
		await expect(receiver.getByRole("link", { name: /^Send this resume /u })).toBeVisible();
	} finally {
		await otherDevice.close();
	}
});
