import { rupees } from "@/lib/rules";
export const verdict = (gap: number): [string, string] => (gap === 0 ? ["good", "The cash matches"] : gap < 0 ? ["bad", `${rupees(-gap)} is missing`] : ["warn", `${rupees(gap)} extra in the drawer`]);
