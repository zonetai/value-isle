import Link from "next/link";
import { Folio } from "@/components/LayerBlocks";
import { NAV } from "@/lib/site";

export default function NotFound() {
  return (
    <section className="page-hero nf">
      <div className="container">
        <Folio en="404" label="找不到這一頁" />
        <h1>這一頁不在島上</h1>
        <p>網址可能打錯了，或這一頁已經搬家。可以從這裡回到島上：</p>
        <ul className="nf-links">
          {NAV.map((n) => <li key={n.href}><Link href={n.href}>{n.label}<i aria-hidden="true">→</i></Link></li>)}
        </ul>
      </div>
    </section>
  );
}
