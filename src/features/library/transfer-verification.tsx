import { useLayoutEffect, useRef, type ReactNode } from "react";
import { DialogFooter } from "@/components/ui/dialog";

export function TransferVerification({
	number,
	instruction,
	children,
}: {
	number: string;
	instruction: string;
	children: ReactNode;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	useLayoutEffect(() => heading.current?.focus(), []);

	return (
		<>
			<div className="grid gap-2 rounded-md border bg-surface p-3">
				<h3 ref={heading} tabIndex={-1} className="font-medium outline-none">
					Match the verification number
				</h3>
				<output
					aria-label="Verification number"
					className="font-mono text-xl tracking-wider tabular-nums"
				>
					{number}
				</output>
				<p className="text-sm text-muted-foreground">{instruction}</p>
			</div>
			<DialogFooter>{children}</DialogFooter>
		</>
	);
}
