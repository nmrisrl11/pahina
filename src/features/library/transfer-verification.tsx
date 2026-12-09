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
			<div className="grid justify-items-center gap-2 rounded-md border bg-surface px-4 py-5 text-center">
				<h3 ref={heading} tabIndex={-1} className="font-medium outline-none">
					Match the verification number
				</h3>
				<output
					aria-label="Verification number"
					className="my-1 flex gap-3 font-mono text-3xl tracking-wider tabular-nums"
				>
					<span>{number.slice(0, 3)}</span>
					<span>{number.slice(3)}</span>
				</output>
				<p className="text-sm text-muted-foreground">{instruction}</p>
			</div>
			<DialogFooter>{children}</DialogFooter>
		</>
	);
}
