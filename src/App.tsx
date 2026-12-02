import { FileTextIcon } from "lucide-react";

export function App() {
	return (
		<main className="grid min-h-dvh place-items-center px-6" data-print-hide="true">
			<header className="text-center">
				<FileTextIcon aria-hidden="true" className="mx-auto mb-5 size-7" />
				<h1 className="font-display text-6xl">Pahina</h1>
				<p className="mt-2 text-muted-foreground">Your career, cleanly typeset.</p>
			</header>
		</main>
	);
}
