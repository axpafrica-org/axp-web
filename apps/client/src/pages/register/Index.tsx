import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useOpportunity } from "@/data/useOpportunities";
import { RegisterFlow } from "./sections/RegisterFlow";
import { RegisterShowcase } from "./sections/RegisterShowcase";
import { readRegisterContext } from "./register-context";

/**
 * /register — the single public way to register interest (HomeReady,
 * co-ownership, a specific opportunity, or a general home-buyer enquiry).
 * Standalone split-screen: showcase on the left, verified form on the right.
 */
export function RegisterPage() {
  const location = useLocation();
  const context = useMemo(() => readRegisterContext(location.search), [location.search]);
  const { opportunity } = useOpportunity(context.from === "opportunity" && context.slug ? context.slug : undefined);
  const opportunityTitle = opportunity?.headline;

  return (
    <div className="register-page">
      <RegisterShowcase from={context.from} opportunityTitle={opportunityTitle} />
      <RegisterFlow
        from={context.from}
        route={context.route}
        slug={context.slug}
        opportunityTitle={opportunityTitle}
        analyticsLabel={context.label}
      />
    </div>
  );
}
