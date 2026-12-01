/**
 * Re-mounts on every navigation between module pages (the layout and its FlyIn wipe stay put), so the new
 * page's content rises in instead of swapping in place. Reduced motion: no animation (lab.css).
 */
export default function LabTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
