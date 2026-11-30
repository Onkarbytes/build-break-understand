import BbuMark from "@/components/BbuMark";

/** Shown when a request reaches /admin without a valid Cloudflare Access sign-in. */
export default function Locked() {
  return (
    <div className="studio st-login">
      <div className="st-login-card">
        <div className="st-login-brand"><BbuMark /><span>Studio</span></div>
        <h1>Studio is locked</h1>
        <p className="st-sub">Sign in through Cloudflare Access to write. If you just signed in, reload this page.</p>
      </div>
    </div>
  );
}
