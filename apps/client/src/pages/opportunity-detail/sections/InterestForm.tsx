import "./InterestForm.css";
import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { registerHref } from "@/lib/register-link";
import { trackClick } from "@/lib/track";

/**
 * Register interest for a specific opportunity. The form used to post to
 * /api/leads (CRM); that path is shut down. Visitors now complete the shared
 * /register flow, with the opportunity slug carried as context.
 */
export function InterestForm() {
  const { slug } = useParams<{ slug: string }>();
  const to = registerHref({ from: "opportunity", slug });

  return (
    <section className="section interest-concept">
      <div className="shell interest-grid">
        <div>
          <p className="eyebrow">Register interest</p>
          <h2>Tell us where you are, and we’ll help you take the next step.</h2>
          <p>
            Register your interest in this opportunity and an advisor will be in touch
            with the next steps.
          </p>
        </div>
        <div className="interest-cta">
          <Link
            to={to}
            className="button button--primary"
            onClick={() => trackClick("register_interest_opportunity", slug)}
          >
            Register interest <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
