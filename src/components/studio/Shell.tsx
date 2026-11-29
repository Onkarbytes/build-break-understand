"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BbuMark from "@/components/BbuMark";
import { ToastProvider } from "./Toast";

const NAV = [
  { href: "/studio", label: "Overview", icon: "M2 2h5v5H2zM9 2h5v3H9zM9 7h5v7H9zM2 9h5v5H2z" },
  { href: "/studio/posts", label: "Posts", icon: "M3 3h10M3 6.5h10M3 10h7M3 13.5h5" },
  { href: "/studio/media", label: "Media", icon: "M2 3h12v10H2zM2 11l4-4 3 3 2-2 3 3" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const editing = /^\/studio\/posts\/[^/]+\/[^/]+/.test(path);
  return (
    <ToastProvider>
      <div className={`studio${editing ? " is-editing" : ""}`}>
        <aside className="st-rail">
          <Link href="/studio" className="st-brand" aria-label="Studio overview">
            <BbuMark />
            <span>Studio</span>
          </Link>
          <nav aria-label="Studio">
            {NAV.map((n) => {
              const active = n.href === "/studio" ? path === "/studio" : path.startsWith(n.href);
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
            <button type="button" className="st-nav" onClick={async () => { await fetch("/api/studio/session", { method: "DELETE" }); window.location.assign("/studio/login"); }}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2H2.5v12H6M10.5 5 14 8l-3.5 3M14 8H6" /></svg>
              <span>Sign out</span>
            </button>
            <p className="st-where"><i aria-hidden="true" />Saving to files on this computer</p>
          </div>
        </aside>
        <div className="st-main">{children}</div>
      </div>
    </ToastProvider>
  );
}
