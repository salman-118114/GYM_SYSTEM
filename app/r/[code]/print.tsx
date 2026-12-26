"use client";
import { Icon } from "@/components/icons";
export const PrintBill = () => <button className="btn main no-print" onClick={() => print()}><Icon name="receipt" />Print or save as PDF</button>;
