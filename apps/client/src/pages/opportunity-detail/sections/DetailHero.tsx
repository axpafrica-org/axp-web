import "./DetailHero.css";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { Opportunity } from "@/data/opportunities";
import { trackClick } from "@/lib/track";

export function DetailHero({ opportunity }: { opportunity: Opportunity }) {
  return (
    <section className="opportunity-detail-hero">
      <img src={opportunity.image} alt={opportunity.headline} />
      <div className="page-hero-scrim" />
      <div className="shell opportunity-detail-hero-content">
        <p>{opportunity.location}</p>
        <h1>{opportunity.headline}</h1>
        <strong>{opportunity.price}</strong>
        <div className="button-row"><Link to={`/register?from=opportunity&slug=${encodeURIComponent(opportunity.slug)}`} className="button button--gold" onClick={() => trackClick("discuss_opportunity", opportunity.slug)}>Discuss this opportunity <ArrowRight size={16} /></Link><button className="button button--glass" disabled>Download brochure</button></div>
      </div>
    </section>
  );
}
