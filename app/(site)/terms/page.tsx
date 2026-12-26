import type { Metadata } from "next";
import { PRODUCT } from "@/lib/brand";
import { Legal } from "../legal";
export const metadata: Metadata = { title: `Terms | ${PRODUCT}` };
export default function Page() { return <Legal title="Terms" parts={[
  ["Free trial", "You can use everything in Basic free for 7 days. We don't ask for a card, and nothing is charged by itself."],
  ["After the trial", "Your account becomes view only. You can still see and download your records. To continue, book a demo and we'll agree the plan and price with you before you pay anything."],
  ["Your records", "You own what you enter. Please make sure you're allowed to store your members' details, and keep your password and owner PIN safe."],
  ["What it does and doesn't do", "The app records payments that you take yourself. It doesn't lock or unlock doors. The gate needs a working internet connection."],
  ["Premium", "We start setting Premium up when we have your payment and the details we need. We'll tell you the expected date before you pay. WhatsApp and Razorpay check new businesses themselves, and we can't control how long that takes.\nYou pay WhatsApp's message charges and Razorpay's fees directly to them. Online payments go from your members to your own Razorpay account. We never hold your money."],
  ["Fair use", "One free trial for each gym. We may pause an account that is used to harm others or break the law."]
]} />; }
