import React, { useState } from 'react';

interface LandingPageProps {
  onOpenChecker: (prefillText?: string) => void;
}

const SAMPLE_PREVIEW_CLAIM =
  'A consultancy called Bright Path Education guarantees my University of Manchester offer, waives my GBP 28,000 fee and says the university has approved me. I must pay a processing fee today. Their site is bright-path-edu.com';

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenChecker }) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const isAnnual = billingCycle === 'annual';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* ============ TOP NAVIGATION ============ */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-3 sm:py-gutter-md flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#top"
            className="flex items-center gap-gutter-sm text-light-on-surface no-underline whitespace-nowrap shrink-0"
          >
            <div
              className="w-9 h-9 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 shadow-sm"
              aria-hidden="true"
            >
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified_user
              </span>
            </div>
            <span className="font-headline text-headline-md text-light-on-surface whitespace-nowrap shrink-0">
              Varosha
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-lg">
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#testimonials"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              Stories
            </a>
            <a
              href="#pricing"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => onOpenChecker()}
              className="inline-flex items-center justify-center gap-gutter-xs px-3 py-2 sm:px-gutter-md sm:py-2.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md sm:text-label-lg shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Claim Checker</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 flex flex-col">
        {/* ============ HERO SECTION ============ */}
        <section className="max-w-6xl mx-auto w-full px-gutter-md sm:px-gutter-lg pt-gutter-lg pb-gutter-xl sm:py-16 flex flex-col items-center text-center gap-gutter-md sm:gap-gutter-lg">
          <div className="inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-light-primary-container text-light-on-primary-container border border-light-outline-variant">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              shield_lock
            </span>
            <span className="font-label text-label-md">
              11-agent evidence engine · Free for students
            </span>
          </div>

          <h1 className="font-display text-display-lg-mobile sm:text-display-lg text-light-on-surface max-w-3xl text-balance">
            Verify any study-abroad claim before you pay anyone.
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
            Paste an offer letter, consultancy message, or scholarship promise. Varosha extracts
            every claim and cross-checks it against official university registers, domain records,
            and published tuition fees.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onOpenChecker()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                verified_user
              </span>
              <span>Start a Claim Check</span>
            </button>

            <a
              href="#how-it-works"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span>See how it works</span>
            </a>
          </div>

          {/* Product Preview Card */}
          <div className="w-full max-w-4xl mt-gutter-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-sm overflow-hidden text-left">
            <div className="px-gutter-md py-3 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="hidden sm:flex items-center gap-gutter-xs" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-light-outline-variant"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-light-outline-variant"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-light-outline-variant"></span>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                varosha.app · Case VAR-2026-0842
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md shrink-0">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  gpp_bad
                </span>
                <span>High risk</span>
              </span>
            </div>

            <div className="p-gutter-md sm:p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
              <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant uppercase">
                  Submitted claim
                </span>
                <p className="font-body text-body-md text-light-on-surface text-pretty">
                  &ldquo;Bright Path Education guarantees my University of Manchester offer, waives
                  the £28,000 fee if I pay a processing fee today at bright-path-edu.com.&rdquo;
                </p>
                <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">
                    guarantee
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">
                    fee_waiver
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">
                    domain
                  </span>
                </div>
              </div>

              <div className="p-gutter-md rounded-md bg-light-error-container border border-light-error text-light-on-error-container flex flex-col justify-between gap-gutter-sm">
                <div className="flex items-start gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[22px] shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    dangerous
                  </span>
                  <div className="flex flex-col gap-1">
                    <h2 className="font-title text-title-md">Serious contradictions found</h2>
                    <p className="font-body text-body-sm">
                      Submitted domain <span className="font-mono">bright-path-edu.com</span> does
                      not match the official register (<span className="font-mono">manchester.ac.uk</span>).
                    </p>
                  </div>
                </div>
                <div className="pt-gutter-xs border-t border-light-error/30 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md">
                    3 claims checked · 3 official sources
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenChecker(SAMPLE_PREVIEW_CLAIM)}
                    className="font-label text-label-md underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Try live check
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ TRUSTED REGISTERS STRIP ============ */}
        <section className="border-y border-light-outline-variant bg-light-surface-container-lowest py-gutter-lg">
          <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg flex flex-col items-center gap-gutter-md">
            <p className="font-label text-label-md text-light-on-surface-variant uppercase text-center">
              Cross-checks against official higher-education &amp; domain registers
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-gutter-xl gap-y-gutter-sm text-light-on-surface-variant">
              <span className="font-title text-title-md">Office for Students</span>
              <span className="font-title text-title-md">Jisc .ac.uk Registry</span>
              <span className="font-title text-title-md">GOV.UK Sponsor List</span>
              <span className="font-title text-title-md">UCAS</span>
              <span className="font-title text-title-md">CRICOS Australia</span>
              <span className="font-title text-title-md">ENIC-NARIC</span>
            </div>
          </div>
        </section>

        {/* ============ FEATURES GRID ============ */}
        <section
          id="features"
          className="max-w-6xl mx-auto w-full px-gutter-md sm:px-gutter-lg py-section sm:py-16 flex flex-col gap-gutter-xl"
        >
          <div className="flex flex-col items-center text-center gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              Why students use Varosha
            </h2>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
              Built to replace guesswork with verifiable, cited facts before you sign an offer or
              transfer tuition.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">account_balance</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Official register matching
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Confirms whether an institution holds degree-awarding powers and active sponsor
                status in its national register.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">language</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Domain &amp; lookalike checks
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Compares consultancy URLs and email domains directly against the university&rsquo;s
                verified institutional domain.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">payments</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Published fee verification
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Flags suspicious tuition waivers, urgent &ldquo;processing fees,&rdquo; or quoted
                amounts that conflict with published international rates.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">fact_check</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Claim-by-claim breakdown
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Splits a long message into individual claims and marks each one as supported,
                contradicted, or unproven.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">checklist</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Next-step student checklist
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Gives you the exact questions to ask, documents to demand before paying, and direct
                register links to verify yourself.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div
                className="w-10 h-10 rounded-sm bg-light-primary-container text-light-on-primary-container flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">lock</span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Private &amp; citation-gated
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Nothing is ever sent to a consultancy or university. Every finding must pass a
                strict grounding gate with a real source.
              </p>
            </article>
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section
          id="how-it-works"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-section sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg flex flex-col gap-gutter-xl">
            <div className="flex flex-col items-center text-center gap-gutter-xs">
              <h2 className="font-headline text-headline-lg text-light-on-surface">
                How a check works
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
                Three calm steps from a confusing WhatsApp or email offer to a grounded evidence
                report.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-primary uppercase">
                  Step 1 · Paste
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Share the message or offer
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Paste the consultancy text, scholarship email, or website URL—or start with one
                  of four realistic sample claims.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-primary uppercase">
                  Step 2 · Verify
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Eleven agents cross-check
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Specialized agents extract entities, match national registers, inspect domain
                  records, and audit every citation.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-primary uppercase">
                  Step 3 · Decide
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Review evidence &amp; act safely
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  See a plain-English verdict, inspect every source link, or run a deeper follow-up
                  check before you decide.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* ============ TESTIMONIALS ============ */}
        <section
          id="testimonials"
          className="max-w-6xl mx-auto w-full px-gutter-md sm:px-gutter-lg py-section sm:py-16 flex flex-col gap-gutter-xl"
        >
          <div className="flex flex-col items-center text-center gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              Trusted by applicants &amp; advisors
            </h2>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
              Clear evidence helps students avoid costly mistakes without slowing down legitimate
              applications.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
              <p className="font-body text-body-md text-light-on-surface text-pretty">
                &ldquo;An agent asked me for a £1,200 &lsquo;priority waiver&rsquo; deposit by
                Friday. Varosha showed their domain wasn&rsquo;t on the university&rsquo;s partner
                list and saved me from paying.&rdquo;
              </p>
              <div className="flex flex-col">
                <span className="font-title text-title-md text-light-on-surface">Ananya Sharma</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  MSc Applicant · Bengaluru
                </span>
              </div>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
              <p className="font-body text-body-md text-light-on-surface text-pretty">
                &ldquo;I love that it doesn&rsquo;t just shout &lsquo;scam&rsquo;—it gives the exact
                Office for Students link and official admissions email so students can verify it
                themselves.&rdquo;
              </p>
              <div className="flex flex-col">
                <span className="font-title text-title-md text-light-on-surface">Daniel Okafor</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  International Student Advisor · Lagos
                </span>
              </div>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
              <p className="font-body text-body-md text-light-on-surface text-pretty">
                &ldquo;Checking my offer letter took under a minute. Seeing every claim broken down
                with its own source gave my family real peace of mind.&rdquo;
              </p>
              <div className="flex flex-col">
                <span className="font-title text-title-md text-light-on-surface">Mei-Ling Chen</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Postgraduate Student · Taipei
                </span>
              </div>
            </article>
          </div>
        </section>

        {/* ============ PRICING PLANS ============ */}
        <section
          id="pricing"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-section sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg flex flex-col gap-gutter-xl">
            <div className="flex flex-col items-center text-center gap-gutter-sm">
              <h2 className="font-headline text-headline-lg text-light-on-surface">
                Simple, transparent pricing
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
                Start verifying offers for free as a student, or upgrade for unlimited deep checks
                and advisor team tools.
              </p>

              {/* Billing Cycle Toggle */}
              <div
                className="inline-flex items-center gap-gutter-xs p-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant mt-gutter-xs"
                role="group"
                aria-label="Billing cycle"
              >
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  aria-pressed={!isAnnual}
                  className={`px-gutter-md py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                    !isAnnual
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  aria-pressed={isAnnual}
                  className={`px-gutter-md py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change inline-flex items-center gap-gutter-xs whitespace-nowrap shrink-0 cursor-pointer ${
                    isAnnual
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span>Annually</span>
                  <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md">
                    Save 20%
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {/* Plan 1: Student Free */}
              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface">Student Free</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      For prospective students verifying their own offers before paying.
                    </p>
                  </div>

                  <div className="flex items-baseline gap-gutter-xs">
                    <span className="font-display text-display-lg text-light-on-surface tabular-nums">
                      $0
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      / month
                    </span>
                  </div>

                  <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none pt-gutter-sm border-t border-light-outline-variant">
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>5 full claim checks per month</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Official university &amp; domain check</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Next-step verification checklist</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Private — nothing shared externally</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenChecker()}
                  className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-3 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer"
                >
                  <span>Start Free Check</span>
                </button>
              </article>

              {/* Plan 2: Applicant Plus (Highlighted) */}
              <article className="h-full bg-light-surface-container-lowest border-2 border-light-primary rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        Applicant Plus
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md">
                        Most popular
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      For active applicants comparing multiple universities, fees, and agents.
                    </p>
                  </div>

                  <div className="flex items-baseline gap-gutter-xs">
                    <span className="font-display text-display-lg text-light-on-surface tabular-nums">
                      {isAnnual ? '$7' : '$9'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      / month
                    </span>
                  </div>

                  <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none pt-gutter-sm border-t border-light-outline-variant">
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Unlimited claim &amp; offer checks</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Deep domain &amp; company registry history</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Published international fee comparison</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Downloadable JSON &amp; evidence reports</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenChecker()}
                  className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-3 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer"
                >
                  <span>Try Applicant Plus</span>
                </button>
              </article>

              {/* Plan 3: Advisor & University */}
              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Advisor &amp; University
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      For student counselors, high schools, and international admissions teams.
                    </p>
                  </div>

                  <div className="flex items-baseline gap-gutter-xs">
                    <span className="font-display text-display-lg text-light-on-surface tabular-nums">
                      {isAnnual ? '$39' : '$49'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      / month
                    </span>
                  </div>

                  <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none pt-gutter-sm border-t border-light-outline-variant">
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Up to 10 counselor &amp; staff seats</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Batch offer &amp; consultancy screening</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Webhook &amp; API register access</span>
                    </li>
                    <li className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>Priority verification support</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenChecker()}
                  className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-3 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer"
                >
                  <span>Open Claim Checker</span>
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* ============ FAQ ============ */}
        <section
          id="faq"
          className="max-w-3xl mx-auto w-full px-gutter-md sm:px-gutter-lg py-section sm:py-16 flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col items-center text-center gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              Frequently asked questions
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Everything you need to know about how Varosha checks claims.
            </p>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant shadow-sm">
            <details className="p-gutter-md sm:p-gutter-lg" open>
              <summary className="cursor-pointer list-none flex items-center justify-between gap-gutter-sm font-title text-title-md text-light-on-surface select-none">
                <span>What is Varosha?</span>
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </summary>
              <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-sm m-0">
                Varosha is an evidence-first verification tool for prospective international
                students. It extracts specific claims from consultancy messages, offer letters, and
                scholarship emails, then checks them against official government and university
                registers.
              </p>
            </details>

            <details className="p-gutter-md sm:p-gutter-lg">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-gutter-sm font-title text-title-md text-light-on-surface select-none">
                <span>Does Varosha contact the consultancy or university?</span>
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </summary>
              <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-sm m-0">
                Never. Your check only queries public registers and published institutional pages.
                Nothing is ever sent to any third party.
              </p>
            </details>

            <details className="p-gutter-md sm:p-gutter-lg">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-gutter-sm font-title text-title-md text-light-on-surface select-none">
                <span>Is a red flag proof of fraud?</span>
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </summary>
              <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-sm m-0">
                No. Varosha surfaces evidence, not accusations. A contradiction or missing register
                entry is a reason to pause and verify directly with the university before
                transferring money.
              </p>
            </details>

            <details className="p-gutter-md sm:p-gutter-lg">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-gutter-sm font-title text-title-md text-light-on-surface select-none">
                <span>How long does a full check take?</span>
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </summary>
              <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-sm m-0">
                A live 11-agent verification usually completes in 30–60 seconds, and you can also
                test the full workflow immediately using the built-in sample claims.
              </p>
            </details>
          </div>
        </section>

        {/* ============ BOTTOM CTA BANNER ============ */}
        <section className="max-w-6xl mx-auto w-full px-gutter-md sm:px-gutter-lg pb-section">
          <div className="bg-light-primary text-light-on-primary rounded-xl p-gutter-lg sm:p-gutter-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg shadow-sm">
            <div className="flex flex-col gap-gutter-xs max-w-xl">
              <h2 className="font-headline text-headline-lg text-light-on-primary">
                Ready to check an offer?
              </h2>
              <p className="font-body text-body-md text-light-on-primary/90 text-pretty">
                Paste your message or try a sample scenario in the Claim Checker—no sign-up
                required.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenChecker()}
              className="w-full md:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-surface-container-lowest text-light-primary font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-on-primary transition-colors duration-state-change shrink-0 whitespace-nowrap cursor-pointer"
            >
              <span>Launch Claim Checker</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest py-gutter-xl px-gutter-md sm:px-gutter-lg">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div
              className="w-8 h-8 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified_user
              </span>
            </div>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Varosha · evidence, not accusations.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-lg">
            <a
              href="#features"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              How it works
            </a>
            <a
              href="#pricing"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenChecker()}
              className="font-body text-body-sm text-light-primary hover:underline cursor-pointer"
            >
              Claim Checker
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
