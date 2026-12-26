import { PRODUCT, SUPPORT_WHATSAPP } from "@/lib/brand";
import { Landing } from "./landing";
export const dynamic = "force-dynamic"; // settings are read on the server, not at build time
export default function Page() { return <Landing product={PRODUCT} whatsapp={SUPPORT_WHATSAPP} />; }
