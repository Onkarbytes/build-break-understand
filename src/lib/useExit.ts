import { useEffect, useState } from "react";

/**
 * Keeps a surface on screen for a short exit after it closes, so it fades out instead of vanishing.
 * `shown` stays true for `ms` after `open` turns false, and `leaving` is true for that window: style it with
 * .out and make the surface inert, because focus and Escape are handled the moment it closes.
 */
export function useExit(open: boolean, ms = 160) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open || !shown) return;
    const t = setTimeout(() => setShown(false), ms);
    return () => clearTimeout(t);
  }, [open, shown, ms]);
  return { shown: open || shown, leaving: !open && shown };
}
