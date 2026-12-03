import { Component, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import Workspace from "@/features/workspace/workspace";
import { exportActiveResume } from "@/features/workspace/workspace-commands";
import { WorkspaceRecovery } from "@/features/workspace/workspace-states";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function EditorRecovery({ onRestart }: { onRestart: () => void }) {
	const [exportFailed, setExportFailed] = useState(false);
	const canExportDraft = useStore(
		editorStore,
		({ draft, saveStatus }) =>
			Boolean(draft) && (saveStatus === "saving" || saveStatus === "error"),
	);
	return (
		<WorkspaceRecovery
			title="The editor stopped unexpectedly"
			description="Restart the editor to continue working on your resume."
		>
			<div className="flex flex-wrap justify-center gap-2">
				<Button
					type="button"
					size="lg"
					className="touch-manipulation pointer-coarse:min-h-11"
					onClick={onRestart}
				>
					Restart editor
				</Button>
				{canExportDraft && (
					<Button
						type="button"
						size="lg"
						variant="outline"
						className="touch-manipulation pointer-coarse:min-h-11"
						onClick={() => {
							try {
								exportActiveResume();
								setExportFailed(false);
							} catch {
								setExportFailed(true);
							}
						}}
					>
						Export draft
					</Button>
				)}
			</div>
			{exportFailed && (
				<p role="alert" className="text-sm text-danger">
					Couldn’t export the draft. Try again.
				</p>
			)}
		</WorkspaceRecovery>
	);
}

export class App extends Component<Record<string, never>, { failed: boolean; restarted: boolean }> {
	state = { failed: false, restarted: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if (!this.state.failed) return <Workspace focusOnReady={this.state.restarted} />;

		return (
			<EditorRecovery
				onRestart={() => {
					uiStore.getState().setOverlay(null);
					this.setState({ failed: false, restarted: true });
				}}
			/>
		);
	}
}
