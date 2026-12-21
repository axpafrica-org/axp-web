import "@/pages/register/sections/RegisterFlow.css";
import { useEffect } from "react";
import { portalHref } from "@/lib/portal";

/**
 * Old website account addresses (/auth, /dashboard, /sign-in, /login) now go to
 * the customer portal. The move happens after first render so the page stays
 * safe to prerender; the link covers browsers that block it.
 */
export function PortalRedirect({ to }: { to: "/" | "/sign-in" | "/sign-up" }) {
  const href = portalHref(to);
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return (
    <main className="register-main" aria-live="polite">
      <div className="register-panel">
        <h1>Taking you to your HomeReady account</h1>
        <p className="register-lead">
          Your AXP account now lives in the HomeReady portal. If nothing happens, <a href={href}>open it here</a>.
        </p>
      </div>
    </main>
  );
}
