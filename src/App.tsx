import { lazy, Suspense } from "react";

const Workspace = lazy(() => import("@/features/workspace/workspace"));

export function App() {
	return (
		<Suspense
			fallback={<main className="min-h-dvh" aria-busy="true" aria-label="Pahina workspace" />}
		>
			<Workspace />
		</Suspense>
	);
}
