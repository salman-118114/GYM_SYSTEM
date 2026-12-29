import type { Metadata, Viewport } from "next";
import { fontClasses } from "./fonts";
import { PRODUCT, SITE_URL } from "@/lib/brand";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: { icon: "/icon.svg" },
  title: { default: `${PRODUCT}: your gym's own app`, template: "%s" },
  description: "See which members may be about to leave. QR check-in, payments, dues and reports in an app with your gym's own name, logo and colours. Free for 7 days."
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" className={fontClasses}><body>{children}</body></html>;
}
