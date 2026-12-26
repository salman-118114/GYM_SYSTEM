import { Archivo, Barlow, Barlow_Condensed, Bricolage_Grotesque, Figtree } from "next/font/google";

const archivo = Archivo({ subsets: ["latin"], display: "swap", variable: "--f-archivo", axes: ["wdth"] });
const barlow = Barlow({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-barlow", weight: ["400", "500", "600"] });
const condensed = Barlow_Condensed({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-condensed", weight: "700" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-bricolage" });
const figtree = Figtree({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-figtree" });
export const fontClasses = [archivo, barlow, condensed, bricolage, figtree].map((f) => f.variable).join(" ");
