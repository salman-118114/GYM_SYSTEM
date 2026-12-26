"use client";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { CopyButton, Sheet } from "@/components/ui";
import { waLink } from "@/lib/rules";
import type { SendBill } from "@/lib/bills";
// A receipt or GST bill, ready to send. WhatsApp opens with the message filled in, and staff press send.
export function SendBillView({ bill, first, onDone }: { bill: SendBill; first: string; onDone?: () => void }) {
  return <><p className="sub num">{bill.tax ? "GST bill" : "Receipt"} {bill.no} is ready for {first}.</p><p className="bubble">{bill.text}</p>
    <div className="share-acts"><a className="btn main" href={waLink(bill.phone, bill.text)} target="_blank" rel="noopener noreferrer"><Icon name="chat" />Send on WhatsApp</a><a className="btn soft" href={bill.url} target="_blank" rel="noopener noreferrer"><Icon name="receipt" />Open or print</a><CopyButton text={bill.url} /></div>
    {onDone && <button type="button" className="linklike" onClick={onDone}>Done, don't send</button>}</>;
}
export function BillButton({ bill, first }: { bill: SendBill; first: string }) {
  const [open, setOpen] = useState(false);
  return <><button className="linklike num" onClick={() => setOpen(true)}>{bill.tax ? "GST bill" : "Receipt"} {bill.no}</button>{open && <Sheet title={bill.tax ? "Send the bill" : "Send the receipt"} onClose={() => setOpen(false)}><SendBillView bill={bill} first={first} /></Sheet>}</>;
}
