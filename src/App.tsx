import { createHashRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { workspaceRoutes } from "@/features/workspace/workspace-routes";

const router = createHashRouter(workspaceRoutes);

export function App() {
	return <RouterProvider router={router} />;
}
