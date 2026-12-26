import type { Metadata } from "next";
import { PRODUCT } from "@/lib/brand";
import { Legal } from "../legal";
export const metadata: Metadata = { title: `Privacy | ${PRODUCT}` };
export default function Page() { return <Legal title="Privacy" parts={[
  ["What we keep", "For gym owners: your name, email, mobile number, gym details and logo. Your password is stored scrambled, so we can't read it.\nFor members of a gym: the name, mobile number, plan, payments and visits that the gym enters or records."],
  ["Who it belongs to", "Members' details belong to the gym that added them. We store them so the gym can run its app. We don't sell them, use them for advertising or show them to other gyms."],
  ["Who can see it", "The gym's own staff, and the member through their personal pass link. We look at a gym's records only to give support or keep the service running."],
  ["The gate camera", "Pictures from the gate camera are read on the gym's own device to find the QR. They are not saved or sent to us."],
  ["Cookies", "We use one cookie to keep you signed in. We don't use tracking or advertising cookies."],
  ["WhatsApp and online payment", "These are used only by gyms on Premium. To send a message, we share the member's mobile number and the message with WhatsApp. To take an online payment, we share the member's name, mobile number and the amount with Razorpay. Members can stop the messages by replying STOP."],
  ["Seeing, correcting or deleting it", "Members can ask their gym to correct or delete their details. Gym owners can download their records at any time, and can ask us to delete their gym and everything in it."]
]} />; }
