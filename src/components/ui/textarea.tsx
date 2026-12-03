import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				"subtle-scrollbar flex field-sizing-content max-h-48 min-h-16 w-full resize-y overflow-y-auto rounded-lg border border-input bg-surface px-2.5 py-2 text-base transition-colors duration-150 ease-out outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 supports-[field-sizing:content]:resize-none motion-reduce:transition-none md:text-sm dark:disabled:bg-muted dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 pointer-coarse:text-base",
				className,
			)}
			rows={3}
			{...props}
		/>
	);
}

export { Textarea };
