import Link from "next/link";
import "./_css/app.css";
import { Themed } from "@/components/themed";
export default function NotFound() { return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>We can't find this page</h1><p className="lead">Check the link, or go back to the start.</p><Link className="btn main go" href="/">Go to the home page</Link></main></Themed>; }
