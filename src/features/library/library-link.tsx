import type { ComponentProps } from "react";
import { useLinkClickHandler } from "react-router";

export function LibraryLink({
	replace,
	target,
	...props
}: Omit<ComponentProps<"a">, "href" | "onClick"> & { replace?: boolean }) {
	const navigate = useLinkClickHandler("/", { replace, target });
	return <a {...props} href="/" target={target} onClick={navigate} />;
}
