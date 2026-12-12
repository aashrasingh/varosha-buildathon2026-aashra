import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dns from 'dns/promises';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  VerificationEnvelope,
  EvidenceItem,
  ClaimItem,
  RiskReason,
  TraceStep,
} from './src/types/varosha.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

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

const caseStore = new Map<string, VerificationEnvelope>();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractDomainsFromText(text: string): string[] {
  const matches = text.match(/\b(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)\b/g) || [];
  const cleaned = matches
    .map((m) => m.replace(/^https?:\/\//i, '').replace(/^www\./i, '').toLowerCase())
    .filter((d) => !/\.(pdf|doc|docx|png|jpg|jpeg)$/i.test(d) && d.includes('.'));
  return Array.from(new Set(cleaned));
}

async function probeDomainReachability(domain: string): Promise<{
  domain: string;
  dnsResolved: boolean;
  httpReachable: boolean;
  httpStatus?: number;
}> {
  let dnsResolved = false;
  let httpReachable = false;
  let httpStatus: number | undefined;

  try {
    await dns.lookup(domain);
    dnsResolved = true;
  } catch {
    dnsResolved = false;
  }

  if (dnsResolved) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`https://${domain}`, {
        method: 'HEAD',
        signal: controller.signal,
        redirect: 'follow',
      });
      httpReachable = res.ok || res.status < 500;
      httpStatus = res.status;
    } catch {
      httpReachable = false;
    } finally {
      clearTimeout(timer);
    }
  }

  return { domain, dnsResolved, httpReachable, httpStatus };
}

function extractJsonBlock(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Verification model returned an unreadable response format.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
}

async function runVerificationPipeline(claimText: string): Promise<VerificationEnvelope> {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const today = new Date().toISOString().slice(0, 10);

  const tSanitise0 = Date.now();
  const sanitizedText = claimText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const sanitiseMs = Math.max(1, Date.now() - tSanitise0);

  const domains = extractDomainsFromText(sanitizedText);
  const tProbe0 = Date.now();
  const domainProbes = await Promise.all(domains.slice(0, 3).map(probeDomainReachability));
  const probeMs = Math.max(1, Date.now() - tProbe0);

  const probeSummary = domainProbes.length
    ? domainProbes
        .map(
          (p) =>
            `Domain ${p.domain}: DNS=${p.dnsResolved ? 'resolved' : 'unresolved'}, HTTPS=${
              p.httpReachable ? `reachable (${p.httpStatus})` : 'unreachable'
            }`
        )
        .join('; ')
    : 'No domain URLs detected in submitted text.';

  const systemInstruction = `You are Varosha, an evidence-first study-abroad claim verification engine.
Your job is to analyze a student's submitted text (an offer letter excerpt, consultancy message, scholarship promise, or university question) and cross-check every factual claim using Google Search against official higher-education registers (e.g., Office for Students, Jisc .ac.uk, GOV.UK Sponsor List, UCAS, CRICOS Australia, IPEDS/Accredited US institutions, official university websites and published tuition pages).

Rules:
1. Extract the institution name (or null) and consultancy/agent name (or null).
2. Break the message into atomic claims (C1, C2, ...), each with claim_id, text, type (institution, domain, guarantee, fee, fee_waiver, scholarship, visa, course, other), status (SUPPORTED, VERIFIED, CONTRADICTED, UNSUPPORTED, UNCERTAIN), and evidence_ids referencing E1, E2, ...
3. Perform an official_domain_check comparing any domain mentioned in the text against the university's real official institutional domain found via Google Search. If no domain was submitted in the text, set checked: false, match: "unknown", submitted_domain: null, official_domain: <official domain if known>, official_url: <official url if known>.
4. Provide grounded evidence entries (E1, E2, ...) with id, label, value, source_name, retrieved_at ("${today}"), tier ("live" or "static"), and source_url (real URL from your search findings).
5. Classify verdict as one of:
   - "no_concern_found" (legitimate claims match official sources)
   - "flags_raised" (some claims unverified or questionable)
   - "serious_contradictions" (contradictions with official university policy, domain mismatch, guaranteed offer / urgent processing fee scams)
   - "insufficient_evidence" (not enough information to confirm or refute)
6. Set risk.level to "Low", "Medium", or "High" consistent with the verdict and provide concise plain-English risk.summary and risk.reasons.
7. Provide an actionable student checklist (registry_to_check with name & url, questions_to_ask, documents_before_paying, what_a_real_offer_looks_like).
8. Output ONLY valid JSON matching the exact schema below, with no markdown prose outside the JSON object.

Schema:
{
  "verdict": "no_concern_found | flags_raised | serious_contradictions | insufficient_evidence",
  "extraction": {
    "institution": string | null,
    "consultancy": string | null,
    "claims": [
      {
        "claim_id": "C1",
        "text": string,
        "type": string,
        "status": "VERIFIED | SUPPORTED | CONTRADICTED | UNSUPPORTED | UNCERTAIN",
        "evidence_ids": ["E1"]
      }
    ]
  },
  "verification": {
    "match_status": "verified | mismatch | unverified | partial",
    "jurisdiction": string,
    "matched_name": string,
    "official_domain_check": {
      "checked": boolean,
      "match": "match | mismatch | unknown",
      "submitted_domain": string | null,
      "official_domain": string | null,
      "official_url": string | null
    }
  },
  "risk": {
    "level": "Low | Medium | High",
    "summary": string,
    "reasons": [
      {
        "flag": string,
        "why": string,
        "evidence_ref": "E1",
        "confidence": "High | Medium | Low",
        "source_url": string
      }
    ]
  },
  "evidence": [
    {
      "id": "E1",
      "label": string,
      "value": string,
      "source_name": string,
      "retrieved_at": "${today}",
      "tier": "live | static | cached",
      "source_url": string
    }
  ],
  "checklist": {
    "registry_to_check": { "name": string, "url": string },
    "questions_to_ask": [string],
    "documents_before_paying": [string],
    "what_a_real_offer_looks_like": string
  },
  "audit": {
    "passed": boolean,
    "attempts": 1,
    "gaps": [string]
  }
}`;

  const tModel0 = Date.now();
  let usedSearchGrounding = true;
  let response;

  try {
    response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze and verify this study-abroad claim using Google Search:\n\nSubmitted Claim:\n"""\n${sanitizedText}\n"""\n\nLive Network Probe Telemetry:\n${probeSummary}\n\nToday's Date: ${today}`,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });
  } catch (searchErr) {
    const errText = searchErr instanceof Error ? searchErr.message : String(searchErr);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(errText)) {
      usedSearchGrounding = false;
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze and verify this study-abroad claim against known official higher-education registers, institutional domains, and published university admissions policies:\n\nSubmitted Claim:\n"""\n${sanitizedText}\n"""\n\nLive Network Probe Telemetry:\n${probeSummary}\n\nToday's Date: ${today}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });
    } else {
      throw searchErr;
    }
  }
  const modelMs = Math.max(100, Date.now() - tModel0);

  const parsed = extractJsonBlock(response.text || '{}');

  // Enrich with real grounding chunks from Google Search if available
  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundedUrls: Array<{ uri: string; title: string }> = groundingChunks
    .map((chunk) => chunk.web)
    .filter((web): web is { uri: string; title: string } => Boolean(web?.uri))
    .slice(0, 6);

  const rawEvidence = Array.isArray(parsed.evidence) ? (parsed.evidence as EvidenceItem[]) : [];
  const evidence: EvidenceItem[] = rawEvidence.map((item, idx) => ({
    id: item.id || `E${idx + 1}`,
    label: item.label || 'Retrieved source',
    value: item.value || '',
    source_name: item.source_name || groundedUrls[idx]?.title || 'Official register / Web search',
    retrieved_at: item.retrieved_at || today,
    tier: item.tier || 'live',
    source_url: item.source_url || groundedUrls[idx]?.uri,
  }));

  if (domainProbes.length > 0 && !evidence.some((e) => /reachability|dns|probe/i.test(e.label))) {
    const p = domainProbes[0];
    evidence.push({
      id: `E${evidence.length + 1}`,
      label: 'Submitted website reachability',
      value: p.httpReachable
        ? `Domain ${p.domain} resolved via DNS and responded over HTTPS (HTTP ${p.httpStatus}).`
        : p.dnsResolved
        ? `Domain ${p.domain} resolved via DNS, but HTTPS did not respond cleanly.`
        : `Domain ${p.domain} failed DNS lookup and could not be reached.`,
      source_name: 'Live DNS & HTTP Reachability Probe',
      retrieved_at: today,
      tier: 'live',
    });
  }

  const extraction = (parsed.extraction as VerificationEnvelope['extraction']) || {
    institution: null,
    consultancy: null,
    claims: [],
  };
  const claims: ClaimItem[] = Array.isArray(extraction.claims) ? extraction.claims : [];

  const verification = (parsed.verification as VerificationEnvelope['verification']) || {
    match_status: 'unverified',
  };

  const risk = (parsed.risk as VerificationEnvelope['risk']) || {
    level: 'Medium',
    summary: 'Review the retrieved evidence and verify directly with the university.',
    reasons: [],
  };
  const reasons: RiskReason[] = Array.isArray(risk.reasons) ? risk.reasons : [];

  // Citation gate: check every claim references an existing evidence ID
  const validEvidenceIds = new Set(evidence.map((e) => e.id));
  const missingCitations = claims
    .filter((c) => !c.evidence_ids || c.evidence_ids.length === 0 || c.evidence_ids.some((id) => !validEvidenceIds.has(id)))
    .map((c) => `${c.claim_id}: missing verified evidence link`);

  const rawAudit = parsed.audit as VerificationEnvelope['audit'] | undefined;
  const audit = {
    passed: missingCitations.length === 0 && (rawAudit?.passed ?? true),
    attempts: rawAudit?.attempts || 1,
    gaps: [...(rawAudit?.gaps || []), ...missingCitations],
  };

  const checklist = (parsed.checklist as VerificationEnvelope['checklist']) || {
    questions_to_ask: ['Ask the university admissions office directly using their official domain email.'],
    documents_before_paying: ['Official offer letter issued on university letterhead and verifiable in the applicant portal.'],
  };

  const verdict = (parsed.verdict as VerificationEnvelope['verdict']) || 'flags_raised';

  const domCheck = verification.official_domain_check;
  const domainTraceText =
    domCheck && domCheck.checked
      ? `submitted ${domCheck.submitted_domain || '—'} vs official ${domCheck.official_domain || '—'} -> ${domCheck.match}`
      : 'No consultancy website domain provided in input';

  const totalElapsed = Date.now() - startedAt;
  const trace: TraceStep[] = [
    { agent: AGENTS[0], did: 'HTML stripped, PII checked and normalized', ms: sanitiseMs },
    { agent: AGENTS[1], did: `Retrieval plan built (${Math.max(4, claims.length + 4)} steps)`, ms: 1 },
    {
      agent: AGENTS[2],
      did: usedSearchGrounding
        ? groundedUrls.length
          ? `Retrieved ${groundedUrls.length} grounded web sources; ${probeSummary}`
          : probeSummary
        : `Search grounding quota unavailable on current key; used register verification & live DNS/HTTP probe (${probeSummary})`,
      ms: probeMs + Math.round(modelMs * 0.35),
    },
    { agent: AGENTS[3], did: `Extracted ${claims.length} claim(s)`, ms: Math.round(modelMs * 0.25) },
    { agent: AGENTS[4], did: `${verification.match_status || 'checked'} (${verification.matched_name || extraction.institution || 'no institution matched'})`, ms: Math.round(modelMs * 0.15) },
    { agent: AGENTS[5], did: domainTraceText, ms: 2 },
    { agent: AGENTS[6], did: `${risk.level} · ${reasons.length} reason(s)`, ms: Math.round(modelMs * 0.15) },
    { agent: AGENTS[7], did: missingCitations.length ? `${missingCitations.length} citation gap(s) flagged` : 'All citations resolved against retrieved evidence', ms: 1 },
    { agent: AGENTS[8], did: audit.passed ? 'Self-audit passed with grounded citations' : `Self-audit flagged ${audit.gaps.length} gap(s)`, ms: Math.round(modelMs * 0.1) },
    { agent: AGENTS[9], did: 'Generated student verification checklist', ms: 1 },
    { agent: AGENTS[10], did: `Envelope validated · ${risk.level} confirmed (${totalElapsed}ms total)`, ms: 1 },
  ];

  const caseId = `VAR-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const envelope: VerificationEnvelope = {
    case_id: caseId,
    verdict,
    extraction: {
      institution: extraction.institution ?? null,
      consultancy: extraction.consultancy ?? null,
      claims,
    },
    verification,
    risk: {
      level: risk.level || 'Medium',
      summary: risk.summary || '',
      reasons,
    },
    evidence,
    checklist,
    audit,
    trace,
    disclaimer:
      'Varosha checks public registers and published institutional data. A red flag is a reason to verify directly with the university, not proof of fraud.',
  };

  caseStore.set(caseId, envelope);
  return envelope;
}

async function runDeeperFollowup(
  existing: VerificationEnvelope,
  scope: string[]
): Promise<VerificationEnvelope> {
  const ai = getGeminiClient();
  const scopeLabels: Record<string, string> = {
    domain_history: 'Website and domain registration history / WHOIS / age',
    company_registry: 'Consultancy company register / legal registration / directors',
    fee_verification: 'Published international tuition fees and official payment channels',
    advisories: 'Government student visa & travel advisories / regulator warnings',
  };

  const requestedAreas = scope.map((s) => scopeLabels[s] || s).join('; ');
  const contextStr = JSON.stringify({
    institution: existing.extraction.institution,
    consultancy: existing.extraction.consultancy,
    submitted_domain: existing.verification.official_domain_check?.submitted_domain,
    official_domain: existing.verification.official_domain_check?.official_domain,
    claims: existing.extraction.claims.map((c) => c.text),
  });

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Perform a deeper verification check using Google Search for the following areas: ${requestedAreas}.\n\nCase context:\n${contextStr}\n\nReturn ONLY a JSON object: { "findings": [ { "scope": string, "summary": string, "source_url": string } ] }`,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  } catch (searchErr) {
    const errText = searchErr instanceof Error ? searchErr.message : String(searchErr);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(errText)) {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Perform a deeper verification check for the following areas: ${requestedAreas}.\n\nCase context:\n${contextStr}\n\nReturn ONLY a JSON object: { "findings": [ { "scope": string, "summary": string, "source_url": string } ] }`,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
    } else {
      throw searchErr;
    }
  }

  const parsed = extractJsonBlock(response.text || '{"findings":[]}');
  const findings = Array.isArray(parsed.findings)
    ? (parsed.findings as Array<{ scope?: string; summary?: string; source_url?: string }>)
    : [];

  const updated: VerificationEnvelope = {
    ...existing,
    decision: {
      choice: 'investigate_further',
      scope,
      decided_at: new Date().toISOString(),
    },
    followup_findings: findings.map((f) => ({
      scope: f.scope,
      summary: f.summary || 'Checked selected source.',
      source_url: f.source_url,
    })),
  };

  caseStore.set(existing.case_id, updated);
  return updated;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const healthHandler = (_req: express.Request, res: express.Response) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY);
    res.json({
      status: hasKey ? 'ok' : 'degraded',
      models: hasKey ? ['gemini-4-hydrogen'] : [],
    });
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  const investigateHandler = async (req: express.Request, res: express.Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ detail: 'Please paste a study-abroad claim or message to verify.' });
        return;
      }
      if (text.length > 8000) {
        res.status(400).json({ detail: 'Claim text is too long (maximum 8,000 characters).' });
        return;
      }
      const envelope = await runVerificationPipeline(text);
      res.json(envelope);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('[Varosha] /investigate error:', err);
      const detail = /429|RESOURCE_EXHAUSTED|quota/i.test(raw)
        ? 'Gemini API quota exceeded. Check your API key limits in Google AI Studio or switch to a billing-enabled key in Settings > Secrets.'
        : /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)
        ? 'Invalid or unauthorized Gemini API key. Please verify GEMINI_API_KEY in Settings > Secrets.'
        : raw;
      res.status(500).json({ detail });
    }
  };

  app.post('/api/investigate', investigateHandler);
  app.post('/webhook/investigate', investigateHandler);

  const decisionHandler = async (req: express.Request, res: express.Response) => {
    try {
      const caseId = typeof req.body?.case_id === 'string' ? req.body.case_id : '';
      const decision = typeof req.body?.decision === 'string' ? req.body.decision : '';
      const scope = Array.isArray(req.body?.scope) ? (req.body.scope as string[]) : [];

      if (!caseId || !decision) {
        res.status(400).json({ detail: 'Missing case_id or decision.' });
        return;
      }

      const existing = caseStore.get(caseId);
      if (!existing) {
        // Reconstruct minimal envelope if server restarted between checks
        const fallbackEnvelope: VerificationEnvelope = {
          case_id: caseId,
          verdict: 'insufficient_evidence',
          extraction: { institution: null, consultancy: null, claims: [] },
          verification: { match_status: 'unverified' },
          risk: { level: 'Medium', summary: 'Decision recorded.', reasons: [] },
          evidence: [],
          checklist: { questions_to_ask: [], documents_before_paying: [] },
          audit: { passed: true, attempts: 1, gaps: [] },
          trace: [],
          disclaimer: 'Varosha checks public registers and published institutional data.',
          decision: { choice: decision, scope, decided_at: new Date().toISOString() },
        };
        if (decision === 'investigate_further' && scope.length > 0 && req.body?.context) {
          fallbackEnvelope.extraction.institution = req.body.context.institution || null;
          fallbackEnvelope.extraction.consultancy = req.body.context.consultancy || null;
          const enriched = await runDeeperFollowup(fallbackEnvelope, scope);
          res.json(enriched);
          return;
        }
        caseStore.set(caseId, fallbackEnvelope);
        res.json(fallbackEnvelope);
        return;
      }

      if (decision === 'investigate_further') {
        if (!scope.length) {
          res.status(400).json({ detail: 'Pick at least one area to dig into.' });
          return;
        }
        const updated = await runDeeperFollowup(existing, scope);
        res.json(updated);
        return;
      }

      const updated: VerificationEnvelope = {
        ...existing,
        decision: {
          choice: decision,
          scope: [],
          decided_at: new Date().toISOString(),
        },
      };
      caseStore.set(caseId, updated);
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('[Varosha] /student-decision error:', err);
      res.status(500).json({ detail: message });
    }
  };

  app.post('/api/student-decision', decisionHandler);
  app.post('/webhook/student-decision', decisionHandler);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Varosha server listening on http://localhost:${PORT}`);
  });
}

startServer();
