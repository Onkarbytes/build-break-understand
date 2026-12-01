"use client";

import { useLayoutEffect, useRef } from "react";
import { pageSwapDir } from "@/components/lab/Shell";

/**
 * Moving between module pages keeps the lab layout mounted, so without this the old page would cut straight to
 * the new one. Next remounts a template on every navigation: the new page fades up, or slides in from the side
 * when the visitor used the header's previous/next arrows (lab.css, "page swap"). The first page of a visit is
 * left to FlyIn's wipe.
 */
export default function LabTemplate({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, dir = pageSwapDir();
    if (!el || dir === null) return;
    el.dataset.dir = dir;
    el.classList.add("pg-in");
  }, []);
  return <div ref={ref} className="pg">{children}</div>;
}
