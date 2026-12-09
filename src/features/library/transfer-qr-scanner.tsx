import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { loadAppFeature } from "@/lib/load-app-feature";

const frameEdge = 960;
const imageLimit = 12 * 1024 * 1024;

function extractPixels(
	context: CanvasRenderingContext2D,
	image: CanvasImageSource,
	width: number,
	height: number,
) {
	const scale = Math.min(1, frameEdge / Math.max(width, height));
	const scaledWidth = Math.max(1, Math.round(width * scale));
	const scaledHeight = Math.max(1, Math.round(height * scale));
	if (context.canvas.width !== scaledWidth || context.canvas.height !== scaledHeight) {
		context.canvas.width = scaledWidth;
		context.canvas.height = scaledHeight;
	}
	context.drawImage(image, 0, 0, scaledWidth, scaledHeight);
	return context.getImageData(0, 0, scaledWidth, scaledHeight);
}

const loadDecoder = () => loadAppFeature(() => import("jsqr"));

export function TransferQrScanner({ onCode }: { onCode: (code: string) => boolean }) {
	const [camera, setCamera] = useState(false);
	const [readingImage, setReadingImage] = useState(false);
	const [error, setError] = useState<string>();
	const videoRef = useRef<HTMLVideoElement>(null);
	const imageInput = useRef<HTMLInputElement>(null);
	const alive = useRef(false);
	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
		};
	}, []);

	useEffect(() => {
		const video = videoRef.current;
		if (!camera || !video) return;
		let active = true;
		let stream: MediaStream | undefined;
		let timer: number | undefined;
		const stop = () => stream?.getTracks().forEach((track) => track.stop());

		async function start(video: HTMLVideoElement) {
			try {
				const context = document
					.createElement("canvas")
					.getContext("2d", { willReadFrequently: true });
				if (!context || !navigator.mediaDevices?.getUserMedia) {
					throw new Error(
						"Camera access requires a supported browser over HTTPS. Use the pairing code or a QR image.",
					);
				}
				const { default: decode } = await loadDecoder();
				if (!active) return;
				try {
					stream = await navigator.mediaDevices.getUserMedia({
						audio: false,
						video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
					});
				} catch {
					throw new Error(
						"The camera could not open. Check browser permissions or use the pairing code.",
					);
				}
				if (!active) {
					stop();
					return;
				}
				video.srcObject = stream;
				await video.play();
				if (!active) return;
				timer = window.setInterval(() => {
					if (document.hidden || !video.videoWidth || video.readyState < 2) return;
					const pixels = extractPixels(context, video, video.videoWidth, video.videoHeight);
					const decoded = decode(pixels.data, pixels.width, pixels.height, {
						inversionAttempts: "dontInvert",
					});
					if (decoded) onCode(decoded.data);
				}, 160);
			} catch (cause) {
				stop();
				if (active) {
					setError(cause instanceof Error ? cause.message : "Could not start the scanner.");
					setCamera(false);
				}
			}
		}
		void start(video);
		return () => {
			active = false;
			window.clearInterval(timer);
			stop();
			video.srcObject = null;
		};
	}, [camera, onCode]);

	async function scanImage(file: File) {
		if (readingImage) return;
		setError(undefined);
		setCamera(false);
		setReadingImage(true);
		let bitmap: ImageBitmap | undefined;
		try {
			if (file.size > imageLimit) throw new Error("Choose a QR image under 12 MB.");
			const context = document
				.createElement("canvas")
				.getContext("2d", { willReadFrequently: true });
			if (!context) throw new Error("This browser could not read the images.");
			const { default: decode } = await loadDecoder();
			if (!alive.current) return;
			bitmap = await createImageBitmap(file);
			if (!alive.current) return;
			const pixels = extractPixels(context, bitmap, bitmap.width, bitmap.height);
			const decoded = decode(pixels.data, pixels.width, pixels.height);
			if (!decoded || !onCode(decoded.data))
				setError("No Pahina pairing QR code found in that image.");
		} catch (cause) {
			if (alive.current)
				setError(cause instanceof Error ? cause.message : "Could not scan the image.");
		} finally {
			bitmap?.close();
			if (alive.current) setReadingImage(false);
		}
	}

	return (
		<div className="grid gap-3">
			{camera && (
				<video
					ref={videoRef}
					muted
					playsInline
					aria-label="QR scanner camera"
					className="aspect-video w-full rounded-md bg-muted object-contain"
				/>
			)}
			<FieldError>{error}</FieldError>
			<div className="flex flex-wrap items-center gap-2">
				<Button
					disabled={readingImage}
					onClick={() => {
						setError(undefined);
						setCamera(!camera);
					}}
				>
					{camera ? "Stop camera" : "Start camera"}
				</Button>
				<Button
					variant="outline"
					disabled={readingImage}
					onClick={() => imageInput.current?.click()}
				>
					{readingImage ? "Scanning image…" : "Scan QR image"}
				</Button>
				<input
					ref={imageInput}
					type="file"
					accept="image/*"
					hidden
					aria-label="QR image"
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						if (file) void scanImage(file);
					}}
				/>
			</div>
		</div>
	);
}
