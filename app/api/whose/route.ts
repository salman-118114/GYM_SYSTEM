// proxy.ts answers this on a gym's own address. Here it means no gym uses this address.
export const dynamic = "force-dynamic";
export const GET = () => Response.json({ gym: null });
