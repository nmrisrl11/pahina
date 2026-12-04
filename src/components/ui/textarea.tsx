import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				"subtle-scrollbar flex field-sizing-content max-h-48 min-h-16 w-full resize-y overflow-y-auto rounded-md border border-input bg-transparent px-2.5 py-2 text-base transition-colors duration-150 ease-out outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive supports-[field-sizing:content]:resize-none motion-reduce:transition-none md:text-sm dark:bg-surface-subtle dark:disabled:bg-muted pointer-coarse:text-base",
				className,
			)}
			rows={3}
			{...props}
		/>
	);
}

export { Textarea };
