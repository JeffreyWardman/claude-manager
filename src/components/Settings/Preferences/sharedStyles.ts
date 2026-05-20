import type { CSSProperties } from "react";
import { sectionLabel } from "../../Sidebar/styles";

/** Small uppercase section heading used at the top of each preferences section. */
export const SECTION_HEADER_STYLE: CSSProperties = {
	...sectionLabel,
	marginBottom: 8,
};
