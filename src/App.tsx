import { createHashRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { workspaceRoutes } from "@/features/workspace/workspace-routes";
import { useDraftLifecycle } from "@/hooks/use-draft-lifecycle";

const router = createHashRouter(workspaceRoutes);

export function App() {
	useDraftLifecycle();
	return <RouterProvider router={router} />;
}
