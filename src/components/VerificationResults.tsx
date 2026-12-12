import React, { useState } from 'react';
import type { VerificationEnvelope, VerdictType } from '../types/varosha';

interface VerificationResultsProps {
  envelope: VerificationEnvelope;
  elapsedSeconds: number;
  onUpdateEnvelope: (updated: VerificationEnvelope) => void;
  onRestart: () => void;
}

const VERDICT_STYLES: Record<
  VerdictType,
  {
    box: string;
    icBg: string;
    icon: string;
    title: string;
    message: string;
  }
> = {
  no_concern_found: {
    box: 'bg-success-container border-success text-on-success-container',
    icBg: 'bg-success text-on-success',
    icon: 'check_circle',
    title: 'No concerns found',
    message:
      'The claims we could check match independent sources. This is not a guarantee — verify the fee and visa conditions yourself before you pay.',
  },
  flags_raised: {
    box: 'bg-warning-container border-warning text-on-warning-container',
    icBg: 'bg-warning text-on-warning',
    icon: 'warning',
    title: 'Some claims need checking',
    message:
      'Parts of this could not be confirmed, and some do not match. Read the flags below before you rely on them.',
  },
  serious_contradictions: {
    box: 'bg-light-error-container border-light-error text-light-on-error-container',
    icBg: 'bg-light-error text-light-on-error',
    icon: 'gpp_bad',
    title: 'Serious contradictions',
    message:
      'Independent sources contradict what you were told. Do not pay anything yet — start with the checklist below.',
  },
  insufficient_evidence: {
    box: 'bg-info-container border-info text-on-info-container',
    icBg: 'bg-info text-on-info',
    icon: 'help',
    title: 'Not enough evidence',
    message:
      'We could not confirm or refute this. That is a gap in the evidence, not a clean bill of health. Here is what to check yourself.',
  },
};

const RISK_LEVEL_CLASSES: Record<string, string> = {
  High: 'bg-light-error-container text-light-on-error-container border-light-error',
  Medium: 'bg-warning-container text-on-warning-container border-warning',
  Low: 'bg-success-container text-on-success-container border-success',
};

const SCOPE_OPTIONS = [
  { value: 'domain_history', label: 'Website and domain history' },
  { value: 'company_registry', label: 'Consultancy company register' },
  { value: 'fee_verification', label: 'Published fee verification' },
  { value: 'advisories', label: 'Government travel advisories' },
];

function getClaimBadgeClass(status: string): string {
  if (/UNSUPPORTED|UNVERIFIABLE|CONTRADICT/i.test(status)) {
    return 'bg-light-error-container text-light-on-error-container border-light-error';
  }
  if (/UNCERTAIN|DISPUT/i.test(status)) {
    return 'bg-warning-container text-on-warning-container border-warning';
  }
  return 'bg-success-container text-on-success-container border-success';
}

export const VerificationResults: React.FC<VerificationResultsProps> = ({
  envelope,
  elapsedSeconds,
  onUpdateEnvelope,
  onRestart,
}) => {
  const [showScope, setShowScope] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionBanner, setDecisionBanner] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const verdictConfig =
    VERDICT_STYLES[envelope.verdict] || VERDICT_STYLES.insufficient_evidence;
  const risk = envelope.risk || { level: 'Medium', summary: '', reasons: [] };
  const ver = envelope.verification || { match_status: 'unknown' };
  const ex = envelope.extraction || { institution: null, consultancy: null, claims: [] };
  const checkedWho = [ex.institution, ex.consultancy]
    .filter((s): s is string => Boolean(s && s !== 'null'))
    .join(' · ');

  const dom = ver.official_domain_check;
  const claims = ex.claims || [];
  const evidence = envelope.evidence || [];
  const checklist = envelope.checklist || {
    questions_to_ask: [],
    documents_before_paying: [],
  };
  const hasChecklist =
    (checklist.questions_to_ask || []).length > 0 ||
    (checklist.documents_before_paying || []).length > 0 ||
    Boolean(checklist.what_a_real_offer_looks_like) ||
    Boolean(checklist.registry_to_check?.url);

  const trace = envelope.trace || [];
  const totalTraceSeconds =
    trace.reduce((acc, item) => acc + (item.ms || 0), 0) / 1000;

  const toggleScope = (value: string) => {
    setSelectedScopes((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const submitDecision = async (decision: string, scope: string[]) => {
    setDecisionError(null);
    setDecisionLoading(true);
    try {
      const response = await fetch('/api/student-decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          case_id: envelope.case_id,
          decision,
          scope,
          context: {
            institution: ex.institution,
            consultancy: ex.consultancy,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || `Failed (${response.status})`);
      }
      onUpdateEnvelope(data as VerificationEnvelope);
      setDecisionBanner({
        title:
          decision === 'accept'
            ? 'Noted — you have accepted this'
            : decision === 'dismiss'
            ? 'Noted — you have dismissed this'
            : 'Deeper check finished',
        message:
          decision === 'investigate_further'
            ? 'Additional grounded findings have been appended below. Nothing was sent anywhere.'
            : 'Your decision is recorded. Nothing was sent anywhere.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save decision';
      setDecisionError(`Could not save your decision: ${msg}`);
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleDecisionClick = (decision: 'investigate_further' | 'accept' | 'dismiss') => {
    if (decision === 'investigate_further') {
      setShowScope(true);
      setDecisionError(null);
      return;
    }
    setShowScope(false);
    void submitDecision(decision, []);
  };

  const handleRunDeeperCheck = () => {
    if (selectedScopes.length === 0) {
      setDecisionError('Pick at least one thing to dig into first.');
      return;
    }
    void submitDecision('investigate_further', selectedScopes);
  };

  const handleCopyJson = async () => {
    const jsonText = JSON.stringify(envelope, null, 2);
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(jsonText);
      }
    } finally {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1600);
    }
  };

  const handleDownloadJson = () => {
    const jsonText = JSON.stringify(envelope, null, 2);
    const url = URL.createObjectURL(new Blob([jsonText], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${envelope.case_id || 'varosha-report'}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-live="polite" className="flex flex-col gap-gutter-lg">
      {/* ============ VERDICT BANNER ============ */}
      <div
        className={`rounded-lg border p-gutter-md sm:p-gutter-lg flex items-start gap-3 sm:gap-gutter-md shadow-sm ${verdictConfig.box}`}
        role="status"
      >
        <div
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 ${verdictConfig.icBg}`}
        >
          <span className="material-symbols-outlined text-[20px] sm:text-[22px]" aria-hidden="true">
            {verdictConfig.icon}
          </span>
        </div>
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <h2 className="font-headline text-headline-lg m-0">{verdictConfig.title}</h2>
          <p className="font-body text-body-md m-0 text-pretty">{verdictConfig.message}</p>
        </div>
      </div>

      {/* ============ CASE SUMMARY & WEBSITE CHECK (2-COL ON DESKTOP) ============ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h3 className="font-headline text-headline-md text-light-on-surface m-0">
            Case summary
          </h3>
          <dl className="grid grid-cols-[minmax(88px,auto)_1fr] sm:grid-cols-[minmax(100px,auto)_1fr] gap-x-3 sm:gap-x-gutter-md gap-y-2.5 sm:gap-y-gutter-sm font-body text-body-md m-0">
            <dt className="text-light-on-surface-variant font-label text-label-md self-start sm:self-center">
              Checked
            </dt>
            <dd className="m-0 text-light-on-surface self-start sm:self-center">
              {checkedWho || '—'}
            </dd>

            <dt className="text-light-on-surface-variant font-label text-label-md self-center">
              Risk level
            </dt>
            <dd className="m-0 self-center">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-md uppercase ${
                  RISK_LEVEL_CLASSES[risk.level] ||
                  'bg-info-container text-on-info-container border-info'
                }`}
              >
                {risk.level || 'Unrated'}
              </span>
            </dd>

            <dt className="text-light-on-surface-variant font-label text-label-md self-center">
              Register
            </dt>
            <dd className="m-0 self-center">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-md uppercase ${
                  ver.match_status === 'verified'
                    ? 'bg-success-container text-on-success-container border-success'
                    : 'bg-warning-container text-on-warning-container border-warning'
                }`}
              >
                {String(ver.match_status || 'unknown').replace(/_/g, ' ')}
              </span>
            </dd>

            {ver.jurisdiction && (
              <>
                <dt className="text-light-on-surface-variant font-label text-label-md self-start sm:self-center">
                  Jurisdiction
                </dt>
                <dd className="m-0 text-light-on-surface self-start sm:self-center">
                  {ver.jurisdiction}
                </dd>
              </>
            )}

            {ver.matched_name && (
              <>
                <dt className="text-light-on-surface-variant font-label text-label-md self-start sm:self-center">
                  Matched
                </dt>
                <dd className="m-0 text-light-on-surface self-start sm:self-center">
                  {ver.matched_name}
                </dd>
              </>
            )}

            <dt className="text-light-on-surface-variant font-label text-label-md self-center">
              Case ID
            </dt>
            <dd className="m-0 font-mono text-mono-sm text-light-on-surface-variant break-all self-center">
              {envelope.case_id || '—'}
            </dd>

            <dt className="text-light-on-surface-variant font-label text-label-md self-center">
              Completed in
            </dt>
            <dd className="m-0 text-light-on-surface tabular-nums self-center">
              {elapsedSeconds.toFixed(1)}s
            </dd>
          </dl>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h3 className="font-headline text-headline-md text-light-on-surface m-0">
            Website check
          </h3>
          {dom && dom.checked ? (
            <div
              className={`flex-1 rounded-md border p-gutter-md flex items-start gap-gutter-sm ${
                dom.match === 'match'
                  ? 'bg-success-container border-success text-on-success-container'
                  : 'bg-light-error-container border-light-error text-light-on-error-container'
              }`}
            >
              <span
                className="material-symbols-outlined text-[22px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                {dom.match === 'match' ? 'verified' : 'dangerous'}
              </span>
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <h4 className="font-title text-title-md m-0">
                  {dom.match === 'match'
                    ? 'The website is the official one'
                    : "That is not the university's official website"}
                </h4>
                <p className="font-body text-body-sm m-0">
                  You were given{' '}
                  <span className="font-mono break-all">{dom.submitted_domain || '—'}</span>. The register
                  lists <span className="font-mono break-all">{dom.official_domain || '—'}</span>.
                </p>
                {dom.official_url && (
                  <div className="pt-gutter-xs">
                    <a
                      href={dom.official_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-label text-label-md underline underline-offset-2 hover:opacity-80"
                    >
                      Open the official site
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col justify-center gap-gutter-xs">
              <p className="font-body text-body-md text-light-on-surface-variant m-0">
                No consultancy or university website URL was included in the claim text.
              </p>
              {dom?.official_url && (
                <a
                  href={dom.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-label text-label-md text-light-primary underline underline-offset-2 hover:opacity-80"
                >
                  Open {dom.official_domain || 'official university site'}
                </a>
              )}
            </div>
          )}
        </article>
      </div>

      {/* ============ WHAT STANDS OUT ============ */}
      {risk.summary && (
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-lg text-light-on-surface m-0">
            What stands out
          </h2>
          <p className="font-body text-body-lg text-light-on-surface m-0 text-pretty">
            {risk.summary}
          </p>
          {(risk.reasons || []).length > 0 && (
            <ul className="flex flex-col gap-gutter-md m-0 p-0 list-none pt-gutter-sm border-t border-light-outline-variant">
              {risk.reasons.map((r, idx) => {
                const text = r.why || r.flag || '';
                if (!text) return null;
                const bits: string[] = [];
                if (r.flag) bits.push(r.flag.replace(/_/g, ' '));
                if (r.evidence_ref) bits.push(`evidence ${r.evidence_ref}`);
                if (r.confidence) bits.push(`${r.confidence} confidence`);
                return (
                  <li key={`${r.flag}-${idx}`} className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      arrow_right
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-body text-body-md text-light-on-surface">{text}</span>
                      {bits.length > 0 && (
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {bits.join(' · ')}
                        </span>
                      )}
                      {r.source_url && (
                        <div className="font-body text-body-sm">
                          <a
                            href={r.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-light-primary underline underline-offset-2 hover:opacity-80 break-all"
                          >
                            Source
                          </a>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      )}

      {/* ============ EVERY CLAIM, CHECKED SEPARATELY ============ */}
      {claims.length > 0 && (
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-lg text-light-on-surface m-0">
            Every claim, checked separately
          </h2>

          {/* Mobile Stacked Cards (< md) */}
          <div className="flex flex-col gap-gutter-sm md:hidden">
            {claims.map((c) => {
              const isBad = /UNSUPPORTED|UNVERIFIABLE|CONTRADICT/i.test(c.status || '');
              return (
                <div
                  key={c.claim_id}
                  className={`p-gutter-md rounded-md border flex flex-col gap-gutter-xs ${
                    isBad
                      ? 'bg-light-error-container/40 border-light-error'
                      : 'bg-light-surface-container-low border-light-outline-variant'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {c.claim_id}
                      {c.type ? ` · ${c.type}` : ''}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full border font-label text-label-sm sm:text-label-md uppercase ${getClaimBadgeClass(
                        c.status || ''
                      )}`}
                    >
                      {String(c.status || 'unchecked').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface m-0">{c.text}</p>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Backed by: {(c.evidence_ids || []).join(', ') || '—'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-light-outline-variant">
                  <th className="pb-2 pr-gutter-md font-label text-label-md text-light-on-surface-variant uppercase">
                    Claim
                  </th>
                  <th className="pb-2 pr-gutter-md font-label text-label-md text-light-on-surface-variant uppercase">
                    Type
                  </th>
                  <th className="pb-2 pr-gutter-md font-label text-label-md text-light-on-surface-variant uppercase">
                    Status
                  </th>
                  <th className="pb-2 font-label text-label-md text-light-on-surface-variant uppercase">
                    Backed by
                  </th>
                </tr>
              </thead>
              <tbody>
                {claims.map((c) => (
                  <tr
                    key={c.claim_id}
                    className="border-b border-light-outline-variant last:border-b-0"
                  >
                    <td className="py-3 pr-gutter-md align-top">
                      <div className="font-body text-body-md text-light-on-surface">{c.text}</div>
                      {c.claim_id && (
                        <div className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">
                          {c.claim_id}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-gutter-md align-top font-mono text-mono-sm text-light-on-surface-variant">
                      {c.type || '—'}
                    </td>
                    <td className="py-3 pr-gutter-md align-top">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-md uppercase whitespace-nowrap ${getClaimBadgeClass(
                          c.status || ''
                        )}`}
                      >
                        {String(c.status || 'unchecked').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 align-top font-mono text-mono-sm text-light-on-surface-variant">
                      {(c.evidence_ids || []).join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      {/* ============ WHERE THIS COMES FROM (EVIDENCE ACCORDIONS) ============ */}
      {evidence.length > 0 && (
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface m-0">
              Where this comes from
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant m-0">
              Every line in the report above points at one of these. Nothing is asserted without a
              source.
            </p>
          </div>

          <div className="divide-y divide-light-outline-variant border-y border-light-outline-variant">
            {evidence.map((e, idx) => {
              const srcBits = [
                e.source_name || '',
                e.retrieved_at ? `retrieved ${e.retrieved_at}` : '',
                e.tier || '',
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <details key={e.id || idx} className="py-2">
                  <summary className="cursor-pointer list-none flex items-center gap-2 sm:gap-gutter-sm py-1.5 font-title text-title-md text-light-on-surface select-none">
                    <span
                      className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change shrink-0"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                      {e.id}
                    </span>
                    <span className="flex-1 min-w-0 leading-snug">{e.label || 'Evidence'}</span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 sm:px-2.5 rounded-full border font-label text-label-sm sm:text-label-md uppercase shrink-0 ${
                        e.tier === 'static'
                          ? 'bg-success-container text-on-success-container border-success'
                          : 'bg-info-container text-on-info-container border-info'
                      }`}
                    >
                      {e.tier || 'live'}
                    </span>
                  </summary>
                  <div className="pb-3 pt-1 pl-2 sm:pl-7 flex flex-col gap-gutter-xs">
                    <div className="font-body text-body-md text-light-on-surface">{e.value}</div>
                    {srcBits && (
                      <div className="font-body text-body-sm text-light-on-surface-variant">
                        {srcBits}
                      </div>
                    )}
                    {e.source_url && (
                      <div>
                        <a
                          href={e.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-body text-body-sm text-light-primary underline underline-offset-2 break-all"
                        >
                          Open source
                        </a>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </article>
      )}

      {/* ============ WHAT TO DO NEXT ============ */}
      {hasChecklist && (
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-lg text-light-on-surface m-0">
            What to do next
          </h2>

          {checklist.registry_to_check?.url && (
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
                Check the register yourself
              </h3>
              <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                <span className="font-title text-title-md text-light-on-surface">
                  {checklist.registry_to_check.name || 'Official register'}
                </span>
                <a
                  href={checklist.registry_to_check.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-body text-body-sm text-light-primary underline underline-offset-2 break-all"
                >
                  {checklist.registry_to_check.url}
                </a>
              </div>
            </div>
          )}

          {(checklist.questions_to_ask || []).length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
                Ask them
              </h3>
              <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none">
                {checklist.questions_to_ask.map((q, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface"
                  >
                    <span
                      className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_small
                    </span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(checklist.documents_before_paying || []).length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
                Before you pay, get these
              </h3>
              <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none">
                {checklist.documents_before_paying.map((doc, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface"
                  >
                    <span
                      className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_small
                    </span>
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {checklist.what_a_real_offer_looks_like && (
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
                What a real offer looks like
              </h3>
              <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface">
                {checklist.what_a_real_offer_looks_like}
              </div>
            </div>
          )}
        </article>
      )}

      {/* ============ SELF-AUDIT WARNING ============ */}
      {envelope.audit && envelope.audit.passed === false && (
        <article className="bg-warning-container border border-warning text-on-warning-container rounded-lg p-gutter-md sm:p-gutter-lg flex items-start gap-gutter-md">
          <span
            className="material-symbols-outlined text-[22px] shrink-0 mt-0.5"
            aria-hidden="true"
          >
            warning
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md m-0">Our own check on this report</h2>
            <p className="font-title text-title-md m-0">The report did not pass its own audit</p>
            <p className="font-body text-body-md m-0">
              After {envelope.audit.attempts || 1} attempt(s) some claims were still left without a
              source. Treat those specific claims as unproven — they are the ones to chase yourself.
            </p>
            {(envelope.audit.gaps || []).length > 0 && (
              <ul className="flex flex-col gap-gutter-xs m-0 p-0 list-none pt-gutter-xs">
                {envelope.audit.gaps.map((gap, idx) => (
                  <li key={idx} className="flex items-start gap-gutter-sm font-body text-body-sm">
                    <span
                      className="material-symbols-outlined text-[16px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      info
                    </span>
                    <span>{gap}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      )}

      {/* ============ HOW THIS WAS CHECKED (11-AGENT TRACE) ============ */}
      {trace.length > 0 && (
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <details>
            <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-gutter-sm select-none">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
                <h2 className="font-headline text-headline-md text-light-on-surface m-0">
                  How this was checked
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {trace.length} agents · {totalTraceSeconds.toFixed(1)}s
              </span>
            </summary>

            <p className="font-body text-body-sm text-light-on-surface-variant pt-gutter-sm m-0">
              {trace.length} agents, {totalTraceSeconds.toFixed(1)}s of model time. The judgement
              calls are made by these agents; the facts are decided by the gates between them.
            </p>

            {/* Mobile Stacked Trace (< sm) */}
            <div className="sm:hidden pt-gutter-sm flex flex-col divide-y divide-light-outline-variant">
              {trace.map((t, idx) => (
                <div key={`${t.agent}-m-${idx}`} className="py-2.5 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface">
                      {t.agent}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {t.ms >= 1000 ? `${(t.ms / 1000).toFixed(1)}s` : `${t.ms}ms`}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {t.did}
                  </span>
                </div>
              ))}
            </div>

            {/* Desktop Trace Table (sm+) */}
            <div className="hidden sm:block pt-gutter-md overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-light-outline-variant">
                    <th className="pb-2 pr-gutter-md font-label text-label-md text-light-on-surface-variant uppercase">
                      Agent
                    </th>
                    <th className="pb-2 pr-gutter-md font-label text-label-md text-light-on-surface-variant uppercase">
                      Did
                    </th>
                    <th className="pb-2 font-label text-label-md text-light-on-surface-variant uppercase text-right">
                      Time
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {trace.map((t, idx) => (
                    <tr
                      key={`${t.agent}-${idx}`}
                      className="border-b border-light-outline-variant last:border-b-0"
                    >
                      <td className="py-2 pr-gutter-md font-label text-label-md text-light-on-surface whitespace-nowrap">
                        {t.agent}
                      </td>
                      <td className="py-2 pr-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        {t.did}
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-light-on-surface-variant tabular-nums text-right whitespace-nowrap">
                        {t.ms >= 1000 ? `${(t.ms / 1000).toFixed(1)}s` : `${t.ms}ms`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </article>
      )}

      {/* ============ DISCLAIMER ============ */}
      {envelope.disclaimer && (
        <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
          {envelope.disclaimer}
        </div>
      )}

      {/* ============ YOUR CALL (DECISION CARD) ============ */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-light-on-surface m-0">Your call</h2>
          <p className="font-body text-body-md text-light-on-surface-variant m-0">
            You decide — the check only brings you the evidence. Nothing is sent anywhere.
          </p>
        </header>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-sm">
          <button
            type="button"
            disabled={decisionLoading}
            onClick={() => handleDecisionClick('investigate_further')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              plagiarism
            </span>
            <span>Investigate further</span>
          </button>

          <button
            type="button"
            disabled={decisionLoading}
            onClick={() => handleDecisionClick('accept')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>I accept this — move on</span>
          </button>

          <button
            type="button"
            disabled={decisionLoading}
            onClick={() => handleDecisionClick('dismiss')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded-sm bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>Dismiss, I have decided</span>
          </button>
        </div>

        {showScope && (
          <div className="flex flex-col gap-gutter-md p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
              What should we dig into?
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {SCOPE_OPTIONS.map((opt) => {
                const checked = selectedScopes.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className="flex items-start gap-gutter-sm p-3 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant cursor-pointer hover:border-light-primary transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScope(opt.value)}
                      className="mt-0.5 rounded-sm text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-body text-body-md text-light-on-surface">
                      {opt.label}
                    </span>
                  </label>
                );
              })}
            </div>
            <div>
              <button
                type="button"
                disabled={decisionLoading}
                onClick={handleRunDeeperCheck}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer disabled:opacity-50"
              >
                <span>{decisionLoading ? 'Running deeper check…' : 'Run the deeper check'}</span>
              </button>
            </div>
          </div>
        )}

        {decisionLoading && !showScope && (
          <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface-variant">
            Saving your decision…
          </div>
        )}

        {decisionError && (
          <div className="p-gutter-md rounded-md bg-light-error-container border border-light-error text-light-on-error-container font-body text-body-md">
            {decisionError}
          </div>
        )}

        {decisionBanner && !decisionLoading && (
          <div className="flex flex-col gap-gutter-md">
            <div className="rounded-md border bg-success-container border-success text-on-success-container p-gutter-md flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[20px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                check_circle
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md m-0">{decisionBanner.title}</h3>
                <p className="font-body text-body-sm m-0">{decisionBanner.message}</p>
              </div>
            </div>

            {(envelope.followup_findings || []).length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-label text-label-md text-light-on-surface-variant uppercase m-0">
                  What the deeper check found
                </h3>
                <ul className="flex flex-col gap-gutter-sm m-0 p-0 list-none">
                  {envelope.followup_findings!.map((f, idx) => {
                    const text =
                      typeof f === 'string'
                        ? f
                        : f.summary || f.what || JSON.stringify(f);
                    const url = typeof f === 'string' ? undefined : f.source_url;
                    return (
                      <li
                        key={idx}
                        className="flex items-start gap-gutter-sm font-body text-body-md text-light-on-surface"
                      >
                        <span
                          className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          check_small
                        </span>
                        <div className="flex flex-col gap-1">
                          <span>{text}</span>
                          {url && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-body text-body-sm text-light-primary underline underline-offset-2 break-all"
                            >
                              Open source
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </article>

      {/* ============ RAW REPORT ============ */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface m-0">
              Raw report
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant m-0">
              The complete evidence envelope, exactly as the API returns it.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center justify-center gap-gutter-xs px-3 py-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                content_copy
              </span>
              <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center justify-center gap-gutter-xs px-3 py-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span>Download</span>
            </button>
          </div>
        </div>

        <details className="border-t border-light-outline-variant pt-gutter-sm">
          <summary className="cursor-pointer list-none flex items-center gap-gutter-sm py-2 font-label text-label-lg text-light-on-surface select-none">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-surface-variant varosha-chevron transition-transform duration-state-change"
              aria-hidden="true"
            >
              chevron_right
            </span>
            <span>Show JSON</span>
          </summary>
          <div className="pt-gutter-sm">
            <pre className="font-mono text-mono-sm text-light-on-surface bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md max-h-[420px] overflow-auto whitespace-pre-wrap break-words m-0">
              {JSON.stringify(envelope, null, 2)}
            </pre>
          </div>
        </details>
      </article>

      {/* ============ CHECK ANOTHER CLAIM ============ */}
      <div className="flex justify-center pt-gutter-sm">
        <button
          type="button"
          onClick={onRestart}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shadow-sm cursor-pointer whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            refresh
          </span>
          <span>Check another claim</span>
        </button>
      </div>
    </section>
  );
};
