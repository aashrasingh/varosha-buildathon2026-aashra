import React, { useEffect, useRef, useState } from 'react';
import type { HealthStatus, VerificationEnvelope } from '../types/varosha';
import { VerificationResults } from './VerificationResults';

interface ClaimCheckerProps {
  initialText?: string;
  onBackHome: () => void;
}

type Step = 1 | 2 | 3;

const AGENTS = [
  'Sanitiser',
  'Planner',
  'Evidence retrieval',
  'Extractor',
  'Register match',
  'Domain cross-check',
  'Risk reasoner',
  'Citation gate',
  'Self-audit',
  'Action planner',
  'Grounding gate',
];

const SAMPLES = [
  {
    id: 'fraud',
    title: 'Fraud sample',
    icon: 'gpp_maybe',
    iconColor: 'text-light-error',
    description: 'Guaranteed offer, £28k fee waiver & urgent payment request',
    text: 'A consultancy called Bright Path Education guarantees my University of Manchester offer, waives my GBP 28,000 fee and says the university has approved me. I must pay a processing fee today. Their site is bright-path-edu.com',
  },
  {
    id: 'simple',
    title: 'Simple check',
    icon: 'school',
    iconColor: 'text-success',
    description: 'Verify institution legitimacy & official university domain',
    text: 'Is the University of Manchester a real university, and what is their official website?',
  },
  {
    id: 'fee',
    title: 'Fee claim',
    icon: 'payments',
    iconColor: 'text-warning',
    description: 'Cross-check quoted MSc tuition against published fees',
    text: 'I have an offer letter from EduGlobal saying my tuition is 40,000 EUR for the MSc. Can you confirm this is the published international fee?',
  },
  {
    id: 'course',
    title: 'College profile',
    icon: 'menu_book',
    iconColor: 'text-info',
    description: 'Look up course details from official university listings',
    text: 'Tell me about the University of Manchester Computer Science course',
  },
];

export const ClaimChecker: React.FC<ClaimCheckerProps> = ({
  initialText = '',
  onBackHome,
}) => {
  const [step, setStep] = useState<Step>(1);
  const [claimText, setClaimText] = useState(initialText);
  const [health, setHealth] = useState<{ ok: boolean | null; label: string }>({
    ok: null,
    label: 'Checking service…',
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completedAgents, setCompletedAgents] = useState(0);
  const [envelope, setEnvelope] = useState<VerificationEnvelope | null>(null);
  const [finalDurationSec, setFinalDurationSec] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (initialText) {
      setClaimText(initialText);
    }
  }, [initialText]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: HealthStatus) => {
        if (!active) return;
        if (data.status === 'ok') {
          setHealth({
            ok: true,
            label: (data.models || []).length ? 'Model ready' : 'Model not loaded',
          });
        } else {
          setHealth({ ok: false, label: 'Service degraded' });
        }
      })
      .catch(() => {
        if (!active) return;
        setHealth({ ok: false, label: 'Offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  const [liveStatus, setLiveStatus] = useState<string>(
    'Checking official registers and domain records'
  );

  useEffect(() => {
    if (step !== 2) return;
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);

    return () => {
      clearInterval(timer);
    };
  }, [step]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = claimText.trim();
    if (!trimmed) return;

    setErrorMsg(null);
    setCompletedAgents(0);
    setLiveStatus('Checking official registers and domain records');
    setElapsedMs(0);
    startTimeRef.current = Date.now();
    setStep(2);
    window.scrollTo(0, 0);

    try {
      const response = await fetch('/api/investigate/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input_type: 'text', text: trimmed, source: 'web' }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Request failed (${response.status})`);
      }

      let finalEnvelope: VerificationEnvelope | null = null;

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split(/\r?\n/);
            let eventName = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLine += line.slice(5).trim();
              }
            }
            if (!dataLine) continue;
            const payload = JSON.parse(dataLine);
            if (eventName === 'progress') {
              if (typeof payload.completedAgents === 'number') {
                setCompletedAgents(payload.completedAgents);
              }
              if (typeof payload.message === 'string' && payload.message) {
                setLiveStatus(payload.message);
              }
            } else if (eventName === 'result') {
              finalEnvelope = payload as VerificationEnvelope;
            } else if (eventName === 'error') {
              throw new Error(payload.detail || 'Verification failed');
            }
          }
        }
      } else {
        finalEnvelope = (await response.json()) as VerificationEnvelope;
      }

      if (!finalEnvelope) {
        throw new Error('Verification stream ended before returning a report.');
      }

      const wallSec = Math.max(0.1, Math.round((Date.now() - startTimeRef.current) / 100) / 10);
      setCompletedAgents(AGENTS.length);
      setFinalDurationSec(wallSec);
      setEnvelope(finalEnvelope);
      setStep(3);
      window.scrollTo(0, 0);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error';
      setStep(1);
      setErrorMsg(`Could not complete the check: ${message}`);
    }
  };

  const handleClear = () => {
    setClaimText('');
    setErrorMsg(null);
    textareaRef.current?.focus();
  };

  const handleRestart = () => {
    setEnvelope(null);
    setClaimText('');
    setErrorMsg(null);
    setStep(1);
    window.scrollTo(0, 0);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSelectSample = (sampleText: string) => {
    setClaimText(sampleText);
    setErrorMsg(null);
    textareaRef.current?.focus();
  };

  const phase1Done = completedAgents >= 4;
  const phase2Done = completedAgents >= 9;

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* ============ HEADER ============ */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-2.5 sm:py-gutter-md flex items-center justify-between gap-3 sm:gap-gutter-md">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-gutter-sm sm:gap-gutter-md min-w-0 text-left cursor-pointer group"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-sm bg-white flex items-center justify-center shrink-0 overflow-hidden group-hover:opacity-90 transition-opacity">
              <img
                src="/assets/aistudio/Gemini_Generated_Image_dttr0kdttr0kdttr_1b3efc9a.png"
                alt=""
                aria-hidden="true"
                className="w-full h-full object-contain scale-[1.55]"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md text-light-on-surface leading-tight m-0">
                Varosha
              </h1>
              <p className="hidden sm:block font-body text-body-sm text-light-on-surface-variant text-pretty m-0">
                Check a university, consultancy or scholarship claim before you pay anyone
              </p>
            </div>
          </button>

          <div className="inline-flex items-center gap-gutter-xs sm:gap-gutter-sm px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant shrink-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                health.ok === true
                  ? 'bg-success'
                  : health.ok === false
                  ? 'bg-warning'
                  : 'bg-light-outline'
              }`}
            ></span>
            <span className="font-label text-label-sm sm:text-label-md text-light-on-surface-variant whitespace-nowrap">
              {health.label}
            </span>
          </div>
        </div>
      </header>

      {/* ============ MAIN WORKSPACE ============ */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-xl flex flex-col gap-gutter-md sm:gap-gutter-lg">
        {/* Step Progress Bar */}
        <nav
          aria-label="Verification progress"
          className="grid grid-cols-3 gap-1 sm:gap-gutter-sm bg-light-surface-container-low p-1 sm:p-1.5 rounded-md border border-light-outline-variant"
        >
          <button
            type="button"
            onClick={() => {
              if (step !== 2) setStep(1);
            }}
            disabled={step === 2}
            className={`min-w-0 flex items-center justify-center gap-1 sm:gap-gutter-xs py-2 px-1.5 sm:px-gutter-sm rounded-sm transition-colors duration-state-change whitespace-nowrap ${
              step === 1
                ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface cursor-pointer'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[15px] sm:text-[16px] shrink-0 ${
                step > 1 ? 'text-success' : step === 1 ? 'text-light-primary' : ''
              }`}
              aria-hidden="true"
            >
              {step > 1 ? 'check_circle' : 'edit_note'}
            </span>
            <span className="font-label text-label-sm sm:text-label-md truncate sm:hidden">
              1. Paste
            </span>
            <span className="font-label text-label-md hidden sm:inline">1. Paste claim</span>
          </button>

          <div
            className={`min-w-0 flex items-center justify-center gap-1 sm:gap-gutter-xs py-2 px-1.5 sm:px-gutter-sm rounded-sm transition-colors duration-state-change whitespace-nowrap ${
              step === 2
                ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                : 'text-light-on-surface-variant'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[15px] sm:text-[16px] shrink-0 ${
                step > 2 ? 'text-success' : step === 2 ? 'text-light-primary' : ''
              }`}
              aria-hidden="true"
            >
              {step > 2 ? 'check_circle' : 'manage_search'}
            </span>
            <span className="font-label text-label-sm sm:text-label-md truncate sm:hidden">
              2. Verify
            </span>
            <span className="font-label text-label-md hidden sm:inline">2. Verify registers</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (envelope && step !== 2) setStep(3);
            }}
            disabled={!envelope || step === 2}
            className={`min-w-0 flex items-center justify-center gap-1 sm:gap-gutter-xs py-2 px-1.5 sm:px-gutter-sm rounded-sm transition-colors duration-state-change whitespace-nowrap ${
              step === 3
                ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                : envelope && step !== 2
                ? 'text-light-on-surface-variant hover:text-light-on-surface cursor-pointer'
                : 'text-light-on-surface-variant opacity-70 cursor-default'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[15px] sm:text-[16px] shrink-0 ${
                step === 3 ? 'text-light-primary' : ''
              }`}
              aria-hidden="true"
            >
              fact_check
            </span>
            <span className="font-label text-label-sm sm:text-label-md truncate sm:hidden">
              3. Results
            </span>
            <span className="font-label text-label-md hidden sm:inline">3. Review evidence</span>
          </button>
        </nav>

        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="bg-light-error-container border border-light-error text-light-on-error-container rounded-lg p-gutter-md font-body text-body-md"
          >
            {errorMsg}
          </div>
        )}

        {/* ============ STEP 1 : INPUT ============ */}
        {step === 1 && (
          <section className="flex flex-col gap-gutter-lg">
            {/* Hero Intro */}
            <div className="flex flex-col gap-gutter-xs px-1">
              <h2 className="font-display text-display-lg-mobile sm:text-display-lg text-light-on-surface text-balance m-0">
                What did they tell you?
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty m-0">
                Paste the message, email, or offer letter, or describe it in your own words. Names,
                fees, deadlines and guarantees are pulled out and checked against official registers.
              </p>
            </div>

            {/* Primary Claim Form Card */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
                <label htmlFor="claim-input" className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-gutter-sm gap-y-1">
                    <span className="font-label text-label-lg text-light-on-surface">
                      Their message or your description
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {claimText.length} chars
                    </span>
                  </div>
                  <textarea
                    id="claim-input"
                    ref={textareaRef}
                    rows={5}
                    required
                    value={claimText}
                    onChange={(e) => setClaimText(e.target.value)}
                    placeholder="e.g. Global Gateway Education guarantees my University of Manchester offer and waives the £28,000 fee if I pay their processing fee today. Their site is globalgateway-edu.com"
                    aria-describedby="privacy-hint"
                    className="w-full min-h-[144px] px-gutter-md py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-body-lg placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none transition-colors duration-state-change resize-y"
                  />
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-sm">
                  <button
                    type="submit"
                    disabled={!claimText.trim()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.99] transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      verified_user
                    </span>
                    <span>Check this claim</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClear}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors duration-state-change cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Clear</span>
                  </button>
                </div>

                <div className="flex items-start gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <p
                    id="privacy-hint"
                    className="font-body text-body-sm text-light-on-surface-variant text-pretty m-0"
                  >
                    {health.ok === false
                      ? 'Service status is degraded — ensure GEMINI_API_KEY is configured before running a live check.'
                      : 'This checks facts against official registers. It never sends money or contacts anyone.'}
                  </p>
                </div>
              </form>
            </article>

            {/* Sample Scenarios Grid */}
            <section className="flex flex-col gap-gutter-sm" aria-labelledby="samples-heading">
              <div className="flex items-center justify-between gap-gutter-sm px-1">
                <h3
                  id="samples-heading"
                  className="font-label text-label-md text-light-on-surface-variant uppercase m-0"
                >
                  Try a sample claim
                </h3>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Click to populate
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample.text)}
                    className="text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md hover:border-light-primary hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change flex flex-col gap-gutter-xs cursor-pointer"
                  >
                    <div className="w-full flex items-center justify-between gap-gutter-sm">
                      <span className="inline-flex items-center gap-gutter-xs font-title text-title-md text-light-on-surface">
                        <span
                          className={`material-symbols-outlined text-[18px] ${sample.iconColor}`}
                          aria-hidden="true"
                        >
                          {sample.icon}
                        </span>
                        <span>{sample.title}</span>
                      </span>
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {sample.description}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </section>
        )}

        {/* ============ STEP 2 : LOADING ============ */}
        {step === 2 && (
          <section aria-live="polite" className="flex-1 flex flex-col justify-center">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex flex-col items-center text-center gap-gutter-sm">
                <span className="inline-flex items-center gap-gutter-xs px-3 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md">
                  <span
                    className="w-2 h-2 rounded-full bg-light-primary animate-pulse"
                    aria-hidden="true"
                  ></span>
                  <span>Verification in progress</span>
                </span>

                <div className="font-display text-display-lg text-light-on-surface tabular-nums mt-gutter-xs">
                  {(elapsedMs / 1000).toFixed(1)}s
                </div>

                <div className="flex flex-col gap-1 max-w-md">
                  <h2 className="font-headline text-headline-md text-light-on-surface m-0">
                    {liveStatus}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant m-0 text-pretty">
                    Eleven agents are working in parallel with live register and DNS checks. Usually
                    finishes in a few seconds.
                  </p>
                </div>
              </div>

              {/* Progress Track */}
              <div className="w-full max-w-xl mx-auto flex flex-col gap-gutter-xs">
                <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                  <div className="h-full w-2/5 rounded-full bg-light-primary varosha-bar-fill"></div>
                </div>
              </div>

              {/* 3-Phase Responsive Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                <div
                  className={`p-gutter-md rounded-md border flex items-center gap-gutter-sm ${
                    phase1Done
                      ? 'bg-success-container border-success text-on-success-container'
                      : 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                  }`}
                >
                  {phase1Done ? (
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      check_circle
                    </span>
                  ) : (
                    <span
                      className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin shrink-0"
                      aria-hidden="true"
                    ></span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg">Claims extracted</span>
                    <span className="font-body text-body-sm">Names, fees &amp; URLs parsed</span>
                  </div>
                </div>

                <div
                  className={`p-gutter-md rounded-md border flex items-center gap-gutter-sm ${
                    phase2Done
                      ? 'bg-success-container border-success text-on-success-container'
                      : phase1Done
                      ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  {phase2Done ? (
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      check_circle
                    </span>
                  ) : phase1Done ? (
                    <span
                      className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin shrink-0"
                      aria-hidden="true"
                    ></span>
                  ) : (
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      schedule
                    </span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg">Checking registers</span>
                    <span className="font-body text-body-sm">Matching domains &amp; providers</span>
                  </div>
                </div>

                <div
                  className={`p-gutter-md rounded-md border flex items-center gap-gutter-sm ${
                    phase2Done
                      ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  {phase2Done ? (
                    <span
                      className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin shrink-0"
                      aria-hidden="true"
                    ></span>
                  ) : (
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      schedule
                    </span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg">Building report</span>
                    <span className="font-body text-body-sm">Auditing sources &amp; checklist</span>
                  </div>
                </div>
              </div>

              {/* 11-Agent Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm text-left">
                {AGENTS.map((agent, index) => {
                  const isDone = index < completedAgents;
                  const isActive = index === completedAgents;
                  return (
                    <div
                      key={agent}
                      className={`flex items-center gap-gutter-sm px-3 py-2.5 rounded-md border font-body text-body-sm transition-colors duration-state-change ${
                        isDone
                          ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                          : isActive
                          ? 'bg-light-surface-container-lowest border-light-primary text-light-on-surface'
                          : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      {isDone ? (
                        <span className="w-3.5 h-3.5 rounded-full bg-light-primary shrink-0"></span>
                      ) : isActive ? (
                        <span className="w-3.5 h-3.5 rounded-full border-2 border-light-primary border-t-transparent animate-spin shrink-0"></span>
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border-2 border-light-outline shrink-0"></span>
                      )}
                      <span className="truncate">{agent}</span>
                    </div>
                  );
                })}
              </div>

              {/* Card Footer */}
              <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col sm:flex-row items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs text-light-on-surface-variant">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary shrink-0"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <span className="font-body text-body-sm">
                    Checks public registers only — nothing is sent anywhere.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onBackHome}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline shrink-0 cursor-pointer"
                >
                  <span>Back to overview</span>
                </button>
              </div>
            </article>
          </section>
        )}

        {/* ============ STEP 3 : RESULT ============ */}
        {step === 3 && envelope && (
          <VerificationResults
            envelope={envelope}
            elapsedSeconds={finalDurationSec}
            onUpdateEnvelope={setEnvelope}
            onRestart={handleRestart}
          />
        )}
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest py-gutter-lg px-gutter-md">
        <p className="max-w-4xl mx-auto text-center font-body text-body-sm text-light-on-surface-variant text-pretty m-0">
          Varosha · evidence, not accusations. A red flag is a reason to verify, not proof of fraud.
        </p>
      </footer>
    </div>
  );
};
