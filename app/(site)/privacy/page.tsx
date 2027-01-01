import type { Metadata } from "next";
import { PRODUCT } from "@/lib/brand";
import { Legal } from "../legal";
export const metadata: Metadata = { title: `Privacy | ${PRODUCT}` };
export default function Page() { return <Legal title="Privacy" parts={[
  ["What we keep", "For gym owners: your name, email, mobile number, gym details and logo. Your password is stored scrambled, so we can't read it.\nFor members of a gym: the name, mobile number, plan, payments and visits that the gym enters or records."],
  ["Racklane Club", "If you join the Club, we keep your name, mobile number, scrambled password, the fee and dates you enter, and the days you went. Someone who scans your Club QR sees your first name, how many times you went and how many days you missed. They never see your fee or your number.\nIf you add your gym pass, the gym's gate can check you in with your Club QR, and we read your visits there. The gym doesn't see your Club account. You can delete your account and everything in it yourself, at any time."],
  ["Who it belongs to", "Members' details belong to the gym that added them. We store them so the gym can run its app. We don't sell them, use them for advertising or show them to other gyms."],
  ["Who can see it", "The gym's own staff, and the member through their personal pass link. We look at a gym's records only to give support or keep the service running."],
  ["The gate camera", "Pictures from the gate camera are read on the gym's own device to find the QR. They are not saved or sent to us."],
  ["Cookies", "We use cookies only to keep you signed in. We don't use tracking or advertising cookies."],
  ["WhatsApp and online payment", "These are used only by gyms on Premium. To send a message, we share the member's mobile number and the message with WhatsApp. To take an online payment, we share the member's name, mobile number and the amount with Razorpay. Members can stop the messages by replying STOP."],
  ["Seeing, correcting or deleting it", "Members can ask their gym to correct or delete their details. Gym owners can download their records at any time, and can ask us to delete their gym and everything in it."]
]} />; }
