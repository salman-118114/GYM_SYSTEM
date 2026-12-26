import { redirect } from "next/navigation";
// A gym's address on its own opens the staff sign-in. Members use their own pass link.
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { redirect(`/g/${encodeURIComponent((await params).slug)}/login`); }
