import type { RouteObject } from "react-router";
import { ResumeLibrary } from "@/features/library/resume-library";
import Workspace from "@/features/workspace/workspace";
import { loadLibrary, loadResume, loadWorkspace } from "@/features/workspace/workspace-loaders";
import { RouteNotFound, WorkspaceRouteError } from "@/features/workspace/workspace-route-errors";

export const workspaceRoutes: RouteObject[] = [
	{
		path: "/",
		Component: Workspace,
		loader: loadWorkspace,
		ErrorBoundary: WorkspaceRouteError,
		// The HTML splash remains visible until the first route is ready.
		HydrateFallback: () => null,
		children: [
			{ index: true, loader: loadLibrary, Component: ResumeLibrary },
			{
				path: "resume/:id",
				loader: loadResume,
				lazy: () => import("@/features/workspace/workspace-editor"),
			},
			{ path: "*", Component: RouteNotFound },
		],
	},
];
