import "./RegisterFlow.css";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { registerInterest } from "@/lib/homeready";
import { portalHref } from "@/lib/portal";
import { getSessionId, trackClick } from "@/lib/track";
import { readUtm } from "@/lib/utm";
import { CodeStep } from "./CodeStep";
import { DetailsForm, EMPTY_DETAILS, type DetailsValues } from "./DetailsForm";

type Step =
  | { kind: "details"; notice?: string }
  | { kind: "code"; pendingId: string; email: string; resendAfterSeconds: number }
  | { kind: "done"; name: string };

type Props = {
  from?: string;
  route?: string;
  slug?: string;
  opportunityTitle?: string;
  /** Passed through verify for signup_completed analytics. */
  analyticsLabel?: string;
};

/**
 * The right half of /register: details -> emailed code -> confirmation.
 * Nothing is saved as a lead until the code is confirmed (see
 * routes/homeready.route.ts).
 */
export function RegisterFlow({ from, route, slug, opportunityTitle, analyticsLabel }: Props) {
  const [step, setStep] = useState<Step>({ kind: "details" });
  const [values, setValues] = useState<DetailsValues>(EMPTY_DETAILS);
  const [submitting, setSubmitting] = useState(false);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step.kind === "done") doneRef.current?.focus();
  }, [step.kind]);

  const submitDetails = async (details: DetailsValues) => {
    setSubmitting(true);
    const result = await registerInterest({
      ...details,
      ...readUtm(),
      listingSlug: from === "opportunity" && slug ? slug : null
    });
    setSubmitting(false);

    if (result.ok) {
      setStep({
        kind: "code",
        pendingId: result.data.pendingId,
        email: details.email.trim().toLowerCase(),
        resendAfterSeconds: result.data.resendAfterSeconds
      });
      return;
    }
    return { fields: result.error.fields, message: result.error.fields ? undefined : result.error.message };
  };

  const leadCopy =
    from === "opportunity" && opportunityTitle
      ? `You're registering interest in ${opportunityTitle}. Takes about a minute — an advisor will be in touch.`
      : from === "homeready"
        ? "Takes about a minute. A HomeReady officer will be in touch."
        : from === "co-ownership"
          ? "Takes about a minute. An advisor will talk you through Co-Ownership."
          : from === "contact" && route
            ? `Takes about a minute. An advisor will follow up about “${route}”.`
            : "Takes about a minute. An advisor will be in touch.";

  const doneCopy =
    from === "homeready"
      ? "We've received your details and a HomeReady officer will contact you shortly."
      : "We've received your details and an advisor will contact you shortly.";

  const doneCta =
    from === "co-ownership"
      ? { to: "/co-ownership", label: "Learn more about Co-Ownership" }
      : from === "opportunity" && slug
        ? { to: `/opportunities/${encodeURIComponent(slug)}`, label: "Back to this opportunity" }
        : { to: "/homeready", label: "Learn more about HomeReady" };

  return (
    <main className="register-main">
      <div className="register-panel">
        {step.kind === "details" && (
          <>
            <h1>Register your interest</h1>
            <p className="register-lead">{leadCopy}</p>
            <DetailsForm
              values={values}
              onChange={setValues}
              onSubmit={submitDetails}
              submitting={submitting}
              notice={step.notice}
            />
          </>
        )}

        {step.kind === "code" && (
          <CodeStep
            key={step.pendingId}
            pendingId={step.pendingId}
            email={step.email}
            resendAfterSeconds={step.resendAfterSeconds}
            sessionId={getSessionId()}
            analyticsLabel={analyticsLabel}
            targetSlug={slug || undefined}
            onVerified={(name) => setStep({ kind: "done", name })}
            onRestart={(notice) => setStep({ kind: "details", notice })}
          />
        )}

        {step.kind === "done" && (
          <div className="register-done">
            <AnimatedCheck />
            <h1 ref={doneRef} tabIndex={-1}>
              Thanks{step.name ? `, ${step.name}` : ""}.
            </h1>
            <p className="register-lead">{doneCopy}</p>
            <Link to={doneCta.to} className="button button--primary">
              {doneCta.label}
            </Link>
            <p className="register-portal-note">
              Want to follow your progress?{" "}
              <a href={portalHref("/sign-up")} onClick={() => trackClick("portal_sign_up_after_register")}>
                Create your HomeReady account
              </a>
            </p>
          </div>
        )}
      </div>

      <Link to="/" className="register-back">
        <ArrowLeft size={14} aria-hidden /> Back to homepage
      </Link>
    </main>
  );
}

/** The circle draws itself, then the tick strokes in once it has closed. */
function AnimatedCheck() {
  return (
    <svg className="register-check" viewBox="0 0 52 52" aria-hidden="true" focusable="false">
      <circle className="register-check-circle" cx="26" cy="26" r="24" fill="none" />
      <path className="register-check-tick" d="M15 27 l7.5 7.5 L37.5 19" fill="none" />
    </svg>
  );
}
