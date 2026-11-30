"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BbuMark from "@/components/BbuMark";
import { ToastProvider } from "./Toast";

const NAV = [
  { href: "/admin", label: "Overview", icon: "M2 2h5v5H2zM9 2h5v3H9zM9 7h5v7H9zM2 9h5v5H2z" },
  { href: "/admin/posts", label: "Posts", icon: "M3 3h10M3 6.5h10M3 10h7M3 13.5h5" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const editing = /^\/admin\/posts\/[^/]+\/[^/]+/.test(path);
  return (
    <ToastProvider>
      <div className={`studio${editing ? " is-editing" : ""}`}>
        <aside className="st-rail">
          <Link href="/admin" className="st-brand" aria-label="Studio overview">
            <BbuMark />
            <span>Studio</span>
          </Link>
          <nav aria-label="Studio">
            {NAV.map((n) => {
              const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className="st-nav" aria-current={active ? "page" : undefined}>
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d={n.icon} /></svg>
                  <span>{n.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="st-rail-foot">
            <a href="/" target="_blank" rel="noreferrer" className="st-nav">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2h5v5M14 2 7 9M12 10v4H2V4h4" /></svg>
              <span>Open the site</span>
            </a>
            {/* Ends the Cloudflare Access session. Under npm run dev there's no Access, so it just goes home. */}
            <a className="st-nav" href={process.env.NODE_ENV === "development" ? "/" : "/cdn-cgi/access/logout"}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2H2.5v12H6M10.5 5 14 8l-3.5 3M14 8H6" /></svg>
              <span>Sign out</span>
            </a>
            <p className="st-where"><i aria-hidden="true" />{process.env.NODE_ENV === "development" ? "Saving to the local database" : "Saving to Cloudflare D1"}</p>
          </div>
        </aside>
        <div className="st-main">{children}</div>
      </div>
    </ToastProvider>
  );
}
