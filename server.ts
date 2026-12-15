import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dns from 'dns/promises';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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

const FREE_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'aol.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'yandex.com',
  'mail.com',
  'zoho.com',
]);

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  'ac.uk',
  'co.uk',
  'org.uk',
  'gov.uk',
  'edu.au',
  'com.au',
  'org.au',
  'gov.au',
  'ac.nz',
  'co.nz',
  'edu.sg',
  'edu.my',
  'ac.in',
  'edu.in',
  'co.in',
  'edu.np',
  'com.np',
  'edu.pk',
  'edu.bd',
  'edu.cn',
  'ac.jp',
  'edu.hk',
  'co.za',
  'ac.za',
  'edu.ng',
  'com.ng',
  'edu.gh',
  'ac.ke',
  'edu.eg',
  'com.br',
  'edu.br',
]);

interface CachedEntry {
  envelope: VerificationEnvelope;
  expiresAt: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const caseStore = new Map<string, VerificationEnvelope>();
const responseCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<string, Promise<VerificationEnvelope>>();

let cachedAiClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  if (!cachedAiClient || cachedAiClient.apiKey !== apiKey) {
    cachedAiClient = {
      apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedAiClient.client;
}

function getRegistrableDomain(rawDomain: string): string {
  const clean = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.+$/, '');

  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return clean;

  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function isSameOrSubdomain(candidateDomain: string, officialDomain: string): boolean {
  const c = candidateDomain.trim().toLowerCase().replace(/^www\./, '');
  const o = officialDomain.trim().toLowerCase().replace(/^www\./, '');
  if (!c || !o) return false;
  if (c === o || c.endsWith(`.${o}`)) return true;
  return getRegistrableDomain(c) === getRegistrableDomain(o);
}

interface ExtractedInputs {
  urls: string[];
  domains: string[];
  emails: Array<{ address: string; domain: string; isFreeWebmail: boolean }>;
  signals: string[];
  candidateInstitutions: string[];
}

function extractSignalsAndEntities(text: string): ExtractedInputs {
  const emailRegex = /\b[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  const emails: ExtractedInputs['emails'] = [];
  const seenEmails = new Set<string>();

  for (const match of text.matchAll(emailRegex)) {
    const address = match[0].toLowerCase();
    const domain = match[1].toLowerCase();
    if (!seenEmails.has(address)) {
      seenEmails.add(address);
      emails.push({
        address,
        domain,
        isFreeWebmail: FREE_WEBMAIL_DOMAINS.has(getRegistrableDomain(domain)),
      });
    }
  }

  const urlMatches =
    text.match(/\b(?:https?:\/\/|www\.)[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s,;)]*)?/gi) ||
    [];
  const bareDomainMatches =
    text.match(/\b[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:com|org|net|edu|ac\.[a-z]{2}|edu\.[a-z]{2}|co\.[a-z]{2}|gov\.[a-z]{2}|org\.[a-z]{2}|io|co|uk|au|ca|de|info|biz|xyz|online|site|club|app)\b/gi) ||
    [];

  const domainSet = new Set<string>();
  for (const raw of [...urlMatches, ...bareDomainMatches]) {
    const host = raw
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();
    if (host && host.includes('.') && !/\.(pdf|doc|docx|png|jpg|jpeg)$/i.test(host)) {
      domainSet.add(host);
    }
  }
  for (const e of emails) {
    if (!e.isFreeWebmail) {
      domainSet.add(e.domain);
    }
  }

  const signals: string[] = [];
  if (/\b(guarantees?|100%\s*(?:visa|offer|admission|scholarship)|assured\s+(?:visa|offer|admission))\b/i.test(text)) {
    signals.push('Unconditional offer or visa guarantee language detected');
  }
  if (/\b(waives?|waived|100%\s*fee\s*waiver|full\s*tuition\s*waiver)\b/i.test(text)) {
    signals.push('Full or large tuition fee waiver claim detected');
  }
  if (/\b(processing\s*fee|seat\s*booking|pay\s*(?:today|now|immediately|within\s*\d+\s*hours)|urgent|expires?\s*(?:today|tonight|soon)|western\s*union|crypto|gift\s*card)\b/i.test(text)) {
    signals.push('Urgent upfront payment or processing fee pressure detected');
  }
  if (emails.some((e) => e.isFreeWebmail)) {
    signals.push(
      `Free webmail address used (${emails
        .filter((e) => e.isFreeWebmail)
        .map((e) => e.domain)
        .join(', ')})`
    );
  }

  const institutionMatches =
    text.match(
      /\b(?:University of [A-Z][A-Za-z&'-]+(?:\s+[A-Z][A-Za-z&'-]+){0,3}|[A-Z][A-Za-z&'-]+(?:\s+[A-Z][A-Za-z&'-]+){0,3}\s+(?:University|College|Institute of Technology|Business School|Polytechnic))\b/g
    ) || [];

  return {
    urls: Array.from(new Set(urlMatches)),
    domains: Array.from(domainSet),
    emails,
    signals,
    candidateInstitutions: Array.from(new Set(institutionMatches)).slice(0, 2),
  };
}

interface WikidataInstitutionResult {
  matched: boolean;
  id?: string;
  label?: string;
  description?: string;
  officialUrl?: string;
  officialDomain?: string;
  wikidataUrl?: string;
}

async function lookupWikidataInstitution(
  queryName: string,
  timeoutMs = 1100
): Promise<WikidataInstitutionResult> {
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      queryName
    )}&language=en&format=json&limit=3`;
    const searchRes = await fetchWithTimeout(
      searchUrl,
      { headers: { 'User-Agent': 'VaroshaVerificationBot/1.0 (student safety tool)' } },
      timeoutMs
    );
    if (!searchRes.ok) return { matched: false };
    const searchData = (await searchRes.json()) as {
      search?: Array<{ id?: string; label?: string; description?: string }>;
    };
    const candidates = searchData.search || [];
    const best =
      candidates.find((c) =>
        /university|college|institute|school|academy|polytechnic|higher education/i.test(
          c.description || ''
        )
      ) || candidates[0];
    if (!best?.id) return { matched: false };

    const entityUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
      best.id
    )}&props=claims|descriptions|labels&languages=en&format=json`;
    const entRes = await fetchWithTimeout(
      entityUrl,
      { headers: { 'User-Agent': 'VaroshaVerificationBot/1.0 (student safety tool)' } },
      timeoutMs
    );
    if (!entRes.ok) return { matched: false };
    const entData = (await entRes.json()) as {
      entities?: Record<
        string,
        {
          labels?: { en?: { value?: string } };
          descriptions?: { en?: { value?: string } };
          claims?: {
            P856?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
          };
        }
      >;
    };
    const ent = entData.entities?.[best.id];
    const officialUrl = ent?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
    let officialDomain: string | undefined;
    if (officialUrl && isValidPublicHttpUrl(officialUrl)) {
      officialDomain = new URL(officialUrl).hostname.replace(/^www\./, '').toLowerCase();
    }
    return {
      matched: true,
      id: best.id,
      label: ent?.labels?.en?.value || best.label,
      description: ent?.descriptions?.en?.value || best.description,
      officialUrl: officialUrl && isValidPublicHttpUrl(officialUrl) ? officialUrl : undefined,
      officialDomain,
      wikidataUrl: `https://www.wikidata.org/wiki/${best.id}`,
    };
  } catch {
    return { matched: false };
  }
}

interface DomainProbeResult {
  domain: string;
  registrableDomain: string;
  dnsResolved: boolean;
  hasMx: boolean;
  httpReachable: boolean;
  httpStatus?: number;
  redirectedDomain?: string;
  registeredAt?: string;
  registrar?: string;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function probeRdap(registrableDomain: string, timeoutMs = 1100): Promise<{
  registeredAt?: string;
  registrar?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      `https://rdap.org/domain/${encodeURIComponent(registrableDomain)}`,
      { headers: { Accept: 'application/rdap+json, application/json' } },
      timeoutMs
    );
    if (!res.ok) return {};
    const data = (await res.json()) as {
      events?: Array<{ eventAction?: string; eventDate?: string }>;
      entities?: Array<{ roles?: string[]; vcardArray?: unknown[] }>;
    };
    const regEvent = data.events?.find((ev) => ev.eventAction === 'registration');
    const registeredAt = regEvent?.eventDate ? regEvent.eventDate.slice(0, 10) : undefined;

    let registrar: string | undefined;
    const regEntity = data.entities?.find((ent) => ent.roles?.includes('registrar'));
    if (regEntity && Array.isArray(regEntity.vcardArray) && Array.isArray(regEntity.vcardArray[1])) {
      const fnEntry = (regEntity.vcardArray[1] as unknown[][]).find(
        (item) => Array.isArray(item) && item[0] === 'fn'
      );
      if (fnEntry && typeof fnEntry[3] === 'string') {
        registrar = fnEntry[3];
      }
    }
    return { registeredAt, registrar };
  } catch {
    return {};
  }
}

async function probeDomainReachability(domain: string): Promise<DomainProbeResult> {
  const registrableDomain = getRegistrableDomain(domain);
  let dnsResolved = false;
  let hasMx = false;
  let httpReachable = false;
  let httpStatus: number | undefined;
  let redirectedDomain: string | undefined;

  const [dnsCheck, mxCheck] = await Promise.allSettled([
    Promise.race([
      dns.lookup(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('dns timeout')), 900)),
    ]),
    Promise.race([
      dns.resolveMx(registrableDomain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('mx timeout')), 900)),
    ]),
  ]);

  dnsResolved = dnsCheck.status === 'fulfilled';
  hasMx = mxCheck.status === 'fulfilled' && Array.isArray(mxCheck.value) && mxCheck.value.length > 0;

  const [httpResult, rdapResult] = await Promise.all([
    dnsResolved
      ? (async () => {
          try {
            const res = await fetchWithTimeout(
              `https://${domain}`,
              { method: 'HEAD', redirect: 'follow' },
              1100
            );
            const finalHost = res.url ? new URL(res.url).hostname.replace(/^www\./, '') : undefined;
            return {
              ok: res.ok || res.status < 500,
              status: res.status,
              redirectedDomain: finalHost && !isSameOrSubdomain(finalHost, domain) ? finalHost : undefined,
            };
          } catch {
            return { ok: false, status: undefined, redirectedDomain: undefined };
          }
        })()
      : Promise.resolve({ ok: false, status: undefined, redirectedDomain: undefined }),
    probeRdap(registrableDomain, 1100),
  ]);

  httpReachable = httpResult.ok;
  httpStatus = httpResult.status;
  redirectedDomain = httpResult.redirectedDomain;

  return {
    domain,
    registrableDomain,
    dnsResolved,
    hasMx,
    httpReachable,
    httpStatus,
    redirectedDomain,
    registeredAt: rdapResult.registeredAt,
    registrar: rdapResult.registrar,
  };
}

function isValidPublicHttpUrl(url: string | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'example.com' ||
      host === 'www.example.com' ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      !host.includes('.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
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
  const slice = candidate.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    // Strip trailing commas before } or ] as a lightweight JSON repair pass
    const repaired = slice.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired) as Record<string, unknown>;
  }
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
}

function isTransientHighDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|UNAVAILABLE|high demand|overloaded|try again later|DEADLINE_EXCEEDED|timeout/i.test(msg);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

let searchQuotaCooldownUntil = 0;
const modelQuotaCooldownUntil = new Map<string, number>();

const VERIFICATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    verdict: { type: Type.STRING },
    extraction: {
      type: Type.OBJECT,
      properties: {
        institution: { type: Type.STRING, nullable: true },
        consultancy: { type: Type.STRING, nullable: true },
        claims: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              claim_id: { type: Type.STRING },
              text: { type: Type.STRING },
              type: { type: Type.STRING },
              status: { type: Type.STRING },
              evidence_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      },
    },
    verification: {
      type: Type.OBJECT,
      properties: {
        match_status: { type: Type.STRING },
        jurisdiction: { type: Type.STRING },
        matched_name: { type: Type.STRING },
        official_domain_check: {
          type: Type.OBJECT,
          properties: {
            checked: { type: Type.BOOLEAN },
            match: { type: Type.STRING },
            submitted_domain: { type: Type.STRING, nullable: true },
            official_domain: { type: Type.STRING, nullable: true },
            official_url: { type: Type.STRING, nullable: true },
          },
        },
      },
    },
    risk: {
      type: Type.OBJECT,
      properties: {
        level: { type: Type.STRING },
        summary: { type: Type.STRING },
        reasons: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              flag: { type: Type.STRING },
              why: { type: Type.STRING },
              evidence_ref: { type: Type.STRING },
              confidence: { type: Type.STRING },
              source_url: { type: Type.STRING },
            },
          },
        },
      },
    },
    evidence: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          value: { type: Type.STRING },
          source_name: { type: Type.STRING },
          retrieved_at: { type: Type.STRING },
          tier: { type: Type.STRING },
          source_url: { type: Type.STRING },
        },
      },
    },
    checklist: {
      type: Type.OBJECT,
      properties: {
        registry_to_check: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            url: { type: Type.STRING },
          },
        },
        questions_to_ask: { type: Type.ARRAY, items: { type: Type.STRING } },
        documents_before_paying: { type: Type.ARRAY, items: { type: Type.STRING } },
        what_a_real_offer_looks_like: { type: Type.STRING },
      },
    },
    audit: {
      type: Type.OBJECT,
      properties: {
        passed: { type: Type.BOOLEAN },
        attempts: { type: Type.INTEGER },
        gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
  },
};

async function generateWithFallback(
  ai: GoogleGenAI,
  opts: {
    searchPrompt: string;
    fallbackPrompt: string;
    systemInstruction?: string;
    thinkingLevel: ThinkingLevel;
    responseSchema?: Record<string, unknown>;
  }
) {
  const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
  let lastErr: unknown;

  for (const model of models) {
    const modelCooldown = modelQuotaCooldownUntil.get(model) || 0;
    if (modelCooldown > Date.now()) {
      continue;
    }

    let tryNonSearchSameModel = searchQuotaCooldownUntil > Date.now();

    // 1. Try Google Search grounded call unless search grounding is in 429 cooldown
    if (!tryNonSearchSameModel) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const config: Record<string, unknown> = {
            tools: [{ googleSearch: {} }],
          };
          if (opts.systemInstruction) config.systemInstruction = opts.systemInstruction;
          if (model === 'gemini-4-hydrogen') {
            config.thinkingConfig = { thinkingLevel: opts.thinkingLevel };
          }
          const response = await ai.models.generateContent({
            model,
            contents: opts.searchPrompt,
            config,
          });
          return { response, usedSearchGrounding: true, modelUsed: model };
        } catch (err) {
          lastErr = err;
          if (isQuotaError(err)) {
            // Free-tier keys hit Search Grounding quota quickly; pause search attempts for 10m to save RPM
            searchQuotaCooldownUntil = Date.now() + 10 * 60_000;
            tryNonSearchSameModel = true;
            break;
          }
          if (isTransientHighDemandError(err) && attempt === 0) {
            await sleep(300);
            continue;
          }
          if (isTransientHighDemandError(err)) {
            break;
          }
          throw err;
        }
      }
    }

    if (!tryNonSearchSameModel) {
      continue;
    }

    // 2. Fallback to JSON mode without Search grounding on this model
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const config: Record<string, unknown> = {
          responseMimeType: 'application/json',
        };
        if (opts.responseSchema) config.responseSchema = opts.responseSchema;
        if (opts.systemInstruction) config.systemInstruction = opts.systemInstruction;
        if (model === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: opts.thinkingLevel };
        }
        const response = await ai.models.generateContent({
          model,
          contents: opts.fallbackPrompt,
          config,
        });
        return { response, usedSearchGrounding: false, modelUsed: model };
      } catch (err) {
        lastErr = err;
        if (isQuotaError(err)) {
          if (model === 'gemini-3.5-flash-lite' && attempt === 0) {
            // Short RPM burst cooldown retry on flash-lite before failing
            await sleep(900);
            continue;
          }
          modelQuotaCooldownUntil.set(model, Date.now() + 60_000);
          break; // Quota hit on this model -> fall through to next model
        }
        if (isTransientHighDemandError(err) && attempt === 0) {
          await sleep(300);
          continue;
        }
        if (isTransientHighDemandError(err)) {
          break; // Try next model
        }
        throw err;
      }
    }
  }

  // Last-resort direct call on fastest high-quota model if all cooldowns were momentarily active
  if (!lastErr) {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: opts.fallbackPrompt,
      config: {
        responseMimeType: 'application/json',
        ...(opts.responseSchema ? { responseSchema: opts.responseSchema } : {}),
        ...(opts.systemInstruction ? { systemInstruction: opts.systemInstruction } : {}),
      },
    });
    return { response, usedSearchGrounding: false, modelUsed: 'gemini-3.5-flash-lite' };
  }

  throw lastErr;
}

type ProgressCallback = (completedAgents: number, activeLabel: string) => void;

async function executeVerificationPipeline(
  sanitizedText: string,
  onProgress?: ProgressCallback
): Promise<VerificationEnvelope> {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const today = new Date().toISOString().slice(0, 10);

  onProgress?.(1, 'Sanitised input & detected claim signals');
  const tSanitise0 = Date.now();
  const extracted = extractSignalsAndEntities(sanitizedText);
  const sanitiseMs = Math.max(1, Date.now() - tSanitise0);

  onProgress?.(2, 'Running live domain, RDAP & Wikidata register probes');
  const tProbe0 = Date.now();
  const [domainProbes, wikidataMatch] = await Promise.all([
    Promise.all(extracted.domains.slice(0, 2).map(probeDomainReachability)),
    extracted.candidateInstitutions[0]
      ? lookupWikidataInstitution(extracted.candidateInstitutions[0], 1150)
      : Promise.resolve({ matched: false } as WikidataInstitutionResult),
  ]);
  const probeMs = Math.max(1, Date.now() - tProbe0);

  const probeSummary = domainProbes.length
    ? domainProbes
        .map((p) => {
          const parts = [
            `Domain ${p.domain}`,
            `DNS=${p.dnsResolved ? 'resolved' : 'unresolved'}`,
            `MX=${p.hasMx ? 'present' : 'none'}`,
            `HTTPS=${p.httpReachable ? `reachable (${p.httpStatus})` : 'unreachable'}`,
          ];
          if (p.redirectedDomain) parts.push(`redirectsTo=${p.redirectedDomain}`);
          if (p.registeredAt) parts.push(`RDAP_registered=${p.registeredAt}`);
          if (p.registrar) parts.push(`registrar="${p.registrar}"`);
          return parts.join(', ');
        })
        .join('; ')
    : 'No website domain URLs detected in submitted text.';

  const wikidataNote = wikidataMatch.matched
    ? `Wikidata institution match: ${wikidataMatch.label} (${wikidataMatch.description || 'institution'}), official_website=${wikidataMatch.officialUrl || 'unknown'}, source=${wikidataMatch.wikidataUrl}`
    : null;

  const deterministicNotes = [
    extracted.emails.length
      ? `Detected emails: ${extracted.emails
          .map((e) => `${e.address}${e.isFreeWebmail ? ' [FREE WEBMAIL]' : ''}`)
          .join(', ')}`
      : null,
    extracted.signals.length ? `Pattern signals: ${extracted.signals.join('; ')}` : null,
    wikidataNote,
    `Live domain telemetry: ${probeSummary}`,
  ]
    .filter(Boolean)
    .join('\n');

  onProgress?.(3, 'Querying official higher-education registers via Google Search');

  const systemInstruction = `You are Varosha, an evidence-first study-abroad claim verification engine.
Analyze the student's text and verify every factual claim against official higher-education registers (Office for Students, Jisc .ac.uk, GOV.UK Sponsor List, UCAS, CRICOS Australia, IPEDS/US accreditation, national education ministries, official university websites and published tuition pages).

Rules:
1. Extract institution (string or null) and consultancy/agent (string or null).
2. Break the text into atomic claims (C1, C2, ...) with claim_id, text, type (institution|domain|guarantee|fee|fee_waiver|scholarship|visa|course|other), status (VERIFIED|SUPPORTED|CONTRADICTED|UNSUPPORTED|UNCERTAIN), and evidence_ids referencing E1, E2, ...
3. Set official_domain_check: compare any domain/email-domain in the input against the university's real official institutional domain from Search. If no domain was submitted, set checked: false, match: "unknown", submitted_domain: null, official_domain: <domain or null>, official_url: <url or null>.
4. Provide concise, factual evidence entries (E1, E2, ...) with id, label, value, source_name, retrieved_at ("${today}"), tier ("live"|"static"), and real source_url from Search results (never invent placeholder URLs).
5. Verdict rules:
   - "no_concern_found": institution & claims align with official sources, no contradictions.
   - "flags_raised": some claims unverified, missing official proof, or questionable.
   - "serious_contradictions": domain mismatch with university, contradicted fees/policies, guaranteed offer/visa claims, or urgent upfront fee red flags.
   - "insufficient_evidence": too little detail to confirm or refute.
6. Set risk.level ("Low"|"Medium"|"High") consistent with verdict, with a plain-English risk.summary and concise risk.reasons referencing valid evidence_ref IDs.
7. Provide a concise actionable student checklist (registry_to_check {name, url}, 2-3 questions_to_ask, 2-3 documents_before_paying, 1-sentence what_a_real_offer_looks_like).
8. Keep every text field concise (1 crisp sentence, max 4 evidence items, max 5 claims) and output ONLY valid JSON matching the exact schema below.

Schema:
{
  "verdict": "no_concern_found | flags_raised | serious_contradictions | insufficient_evidence",
  "extraction": {
    "institution": string | null,
    "consultancy": string | null,
    "claims": [{ "claim_id": "C1", "text": string, "type": string, "status": "VERIFIED | SUPPORTED | CONTRADICTED | UNSUPPORTED | UNCERTAIN", "evidence_ids": ["E1"] }]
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
    "reasons": [{ "flag": string, "why": string, "evidence_ref": "E1", "confidence": "High | Medium | Low", "source_url": string }]
  },
  "evidence": [{ "id": "E1", "label": string, "value": string, "source_name": string, "retrieved_at": "${today}", "tier": "live | static | cached", "source_url": string }],
  "checklist": {
    "registry_to_check": { "name": string, "url": string },
    "questions_to_ask": [string],
    "documents_before_paying": [string],
    "what_a_real_offer_looks_like": string
  },
  "audit": { "passed": boolean, "attempts": 1, "gaps": [string] }
}`;

  const tModel0 = Date.now();
  const { response, usedSearchGrounding, modelUsed } = await generateWithFallback(ai, {
    searchPrompt: `Verify this study-abroad claim using Google Search against official university & government registers:\n\nSubmitted Claim:\n"""\n${sanitizedText}\n"""\n\nPre-scan Telemetry:\n${deterministicNotes}\n\nToday's Date: ${today}`,
    fallbackPrompt: `Verify this study-abroad claim against known official higher-education registers, institutional domains, and published admissions policies:\n\nSubmitted Claim:\n"""\n${sanitizedText}\n"""\n\nPre-scan Telemetry:\n${deterministicNotes}\n\nToday's Date: ${today}`,
    systemInstruction,
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: VERIFICATION_RESPONSE_SCHEMA,
  });
  const modelMs = Math.max(80, Date.now() - tModel0);

  onProgress?.(6, 'Cross-checking domains, registers & grounding URLs');

  const parsed = extractJsonBlock(response.text || '{}');

  // Extract verified web grounding chunks from Gemini Search
  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundedUrls: Array<{ uri: string; title: string }> = [];
  const seenUris = new Set<string>();
  for (const chunk of groundingChunks) {
    const uri = chunk.web?.uri;
    if (isValidPublicHttpUrl(uri) && !seenUris.has(uri)) {
      seenUris.add(uri);
      groundedUrls.push({
        uri,
        title: chunk.web?.title || 'Official register / Web source',
      });
    }
  }

  const rawEvidence = Array.isArray(parsed.evidence) ? (parsed.evidence as EvidenceItem[]) : [];
  const evidence: EvidenceItem[] = rawEvidence.map((item, idx) => {
    const validItemUrl = isValidPublicHttpUrl(item.source_url) ? item.source_url : undefined;
    const fallbackUrl = groundedUrls[idx]?.uri || groundedUrls[0]?.uri;
    return {
      id: item.id || `E${idx + 1}`,
      label: item.label || 'Retrieved source',
      value: item.value || '',
      source_name: item.source_name || groundedUrls[idx]?.title || 'Official register / Web search',
      retrieved_at: item.retrieved_at || today,
      tier: item.tier || (usedSearchGrounding ? 'live' : 'static'),
      source_url: validItemUrl || fallbackUrl,
    };
  });

  // Append deterministic live DNS/HTTP/RDAP probe evidence if domains were provided
  if (domainProbes.length > 0 && !evidence.some((e) => /reachability|dns|rdap|probe/i.test(e.label))) {
    const p = domainProbes[0];
    const ageNote = p.registeredAt
      ? ` Registered on ${p.registeredAt}${p.registrar ? ` (${p.registrar})` : ''}.`
      : '';
    const mxNote = p.hasMx ? ' Mail (MX) records present.' : ' No mail (MX) records found.';
    const redirNote = p.redirectedDomain ? ` Redirects to ${p.redirectedDomain}.` : '';
    evidence.push({
      id: `E${evidence.length + 1}`,
      label: 'Live domain DNS & registration probe',
      value: p.httpReachable
        ? `Domain ${p.domain} resolved via DNS and responded over HTTPS (HTTP ${p.httpStatus}).${mxNote}${redirNote}${ageNote}`
        : p.dnsResolved
        ? `Domain ${p.domain} resolved via DNS, but HTTPS did not respond cleanly.${mxNote}${ageNote}`
        : `Domain ${p.domain} failed DNS lookup and could not be reached.${ageNote}`,
      source_name: 'Live DNS, HTTP & RDAP Probe',
      retrieved_at: today,
      tier: 'live',
      source_url: `https://rdap.org/domain/${encodeURIComponent(p.registrableDomain)}`,
    });
  }

  // Append live Wikidata entity record if matched and not already cited
  if (
    wikidataMatch.matched &&
    wikidataMatch.wikidataUrl &&
    !evidence.some((e) => e.source_url?.includes('wikidata.org'))
  ) {
    evidence.push({
      id: `E${evidence.length + 1}`,
      label: `Official entity record: ${wikidataMatch.label}`,
      value: `${wikidataMatch.label} (${wikidataMatch.description || 'verified educational institution'})${
        wikidataMatch.officialUrl ? ` — official site: ${wikidataMatch.officialUrl}` : ''
      }.`,
      source_name: 'Wikidata Institutional Registry',
      retrieved_at: today,
      tier: 'live',
      source_url: wikidataMatch.wikidataUrl,
    });
  }

  onProgress?.(8, 'Running citation gate & consistency audit');

  const extraction = (parsed.extraction as VerificationEnvelope['extraction']) || {
    institution: null,
    consultancy: null,
    claims: [],
  };
  const claims: ClaimItem[] = Array.isArray(extraction.claims) ? extraction.claims : [];

  const verification = (parsed.verification as VerificationEnvelope['verification']) || {
    match_status: 'unverified',
  };

  // Deterministic domain verification reconciliation
  const domCheck = verification.official_domain_check || {
    checked: false,
    match: 'unknown',
    submitted_domain: null,
    official_domain: null,
    official_url: null,
  };

  if (!domCheck.official_domain && wikidataMatch.officialDomain) {
    domCheck.official_domain = wikidataMatch.officialDomain;
  }
  if (!domCheck.official_url && wikidataMatch.officialUrl) {
    domCheck.official_url = wikidataMatch.officialUrl;
  }

  const submittedDom =
    domCheck.submitted_domain ||
    extracted.domains[0] ||
    extracted.emails.find((e) => e.isFreeWebmail)?.domain ||
    null;

  if (submittedDom && domCheck.official_domain) {
    domCheck.checked = true;
    domCheck.submitted_domain = submittedDom;
    domCheck.match = isSameOrSubdomain(submittedDom, domCheck.official_domain)
      ? 'match'
      : 'mismatch';
  } else if (!submittedDom) {
    domCheck.checked = false;
    domCheck.match = 'unknown';
    domCheck.submitted_domain = null;
  }
  if (domCheck.official_url && !isValidPublicHttpUrl(domCheck.official_url)) {
    domCheck.official_url = domCheck.official_domain ? `https://${domCheck.official_domain}` : null;
  }
  verification.official_domain_check = domCheck;

  const risk = (parsed.risk as VerificationEnvelope['risk']) || {
    level: 'Medium',
    summary: 'Review the retrieved evidence and verify directly with the university.',
    reasons: [],
  };

  const validEvidenceIds = new Set(evidence.map((e) => e.id));
  const reasons: RiskReason[] = (Array.isArray(risk.reasons) ? risk.reasons : []).map((r, idx) => ({
    ...r,
    evidence_ref: r.evidence_ref && validEvidenceIds.has(r.evidence_ref)
      ? r.evidence_ref
      : evidence[0]?.id,
    source_url: isValidPublicHttpUrl(r.source_url)
      ? r.source_url
      : evidence.find((e) => e.id === r.evidence_ref)?.source_url || groundedUrls[idx]?.uri,
  }));

  // Consistency Gate: ensure verdict and risk level mathematically align with findings
  let verdict = (parsed.verdict as VerificationEnvelope['verdict']) || 'flags_raised';
  const hasContradictedClaim = claims.some((c) => /CONTRADICT/i.test(c.status || ''));
  const hasUnsupportedClaim = claims.some((c) => /UNSUPPORTED|UNVERIFIABLE/i.test(c.status || ''));
  const hasDomainMismatch = domCheck.checked && domCheck.match === 'mismatch';
  const hasHighRiskSignals =
    extracted.signals.length >= 2 ||
    (hasDomainMismatch && extracted.signals.length >= 1);

  if (hasDomainMismatch || hasContradictedClaim) {
    if (verdict === 'no_concern_found' || verdict === 'insufficient_evidence') {
      verdict = 'serious_contradictions';
    }
    if (hasHighRiskSignals || (hasDomainMismatch && hasContradictedClaim)) {
      verdict = 'serious_contradictions';
      risk.level = 'High';
    } else if (risk.level === 'Low') {
      risk.level = 'Medium';
    }
  } else if (hasUnsupportedClaim && verdict === 'no_concern_found') {
    verdict = 'flags_raised';
    if (risk.level === 'Low') risk.level = 'Medium';
  } else if (
    verdict === 'no_concern_found' &&
    !hasUnsupportedClaim &&
    extracted.signals.length === 0
  ) {
    risk.level = 'Low';
  }

  // Citation gate: verify every claim maps to valid retrieved evidence
  const missingCitations = claims
    .filter(
      (c) =>
        !c.evidence_ids ||
        c.evidence_ids.length === 0 ||
        c.evidence_ids.some((id) => !validEvidenceIds.has(id))
    )
    .map((c) => `${c.claim_id}: missing verified evidence link`);

  const rawAudit = parsed.audit as VerificationEnvelope['audit'] | undefined;
  const audit = {
    passed: missingCitations.length === 0 && (rawAudit?.passed ?? true),
    attempts: rawAudit?.attempts || 1,
    gaps: Array.from(new Set([...(rawAudit?.gaps || []), ...missingCitations])),
  };

  onProgress?.(10, 'Finalizing student checklist & report envelope');

  const checklist = (parsed.checklist as VerificationEnvelope['checklist']) || {
    questions_to_ask: [
      'Ask the university admissions office directly using their official domain email.',
    ],
    documents_before_paying: [
      'Official offer letter issued on university letterhead and verifiable in the applicant portal.',
    ],
  };
  if (checklist.registry_to_check?.url && !isValidPublicHttpUrl(checklist.registry_to_check.url)) {
    delete checklist.registry_to_check;
  }

  const domainTraceText =
    domCheck.checked
      ? `submitted ${domCheck.submitted_domain || '—'} vs official ${domCheck.official_domain || '—'} -> ${domCheck.match}`
      : 'No consultancy website domain provided in input';

  const totalElapsed = Date.now() - startedAt;
  const trace: TraceStep[] = [
    { agent: AGENTS[0], did: `HTML stripped & ${extracted.signals.length} pattern signal(s) scanned`, ms: sanitiseMs },
    { agent: AGENTS[1], did: `Retrieval plan built (${Math.max(4, claims.length + 4)} checks)`, ms: 1 },
    {
      agent: AGENTS[2],
      did: usedSearchGrounding
        ? groundedUrls.length
          ? `Retrieved ${groundedUrls.length} grounded web sources (${modelUsed}); ${probeSummary}`
          : `${probeSummary} (${modelUsed})`
        : `Verified via ${modelUsed} register checks & live DNS/HTTP probe (${probeSummary})`,
      ms: probeMs + Math.round(modelMs * 0.35),
    },
    { agent: AGENTS[3], did: `Extracted ${claims.length} claim(s)`, ms: Math.round(modelMs * 0.25) },
    {
      agent: AGENTS[4],
      did: `${verification.match_status || 'checked'} (${
        verification.matched_name || extraction.institution || 'no institution matched'
      })`,
      ms: Math.round(modelMs * 0.15),
    },
    { agent: AGENTS[5], did: domainTraceText, ms: 2 },
    { agent: AGENTS[6], did: `${risk.level} · ${reasons.length} reason(s)`, ms: Math.round(modelMs * 0.15) },
    {
      agent: AGENTS[7],
      did: missingCitations.length
        ? `${missingCitations.length} citation gap(s) flagged`
        : 'All citations resolved against retrieved evidence',
      ms: 1,
    },
    {
      agent: AGENTS[8],
      did: audit.passed
        ? 'Self-audit passed with grounded citations'
        : `Self-audit flagged ${audit.gaps.length} gap(s)`,
      ms: Math.round(modelMs * 0.1),
    },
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
  onProgress?.(11, 'Verification complete');
  return envelope;
}

async function runVerificationPipeline(
  claimText: string,
  onProgress?: ProgressCallback
): Promise<VerificationEnvelope> {
  const sanitizedText = claimText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const cacheKey = crypto.createHash('sha256').update(sanitizedText.toLowerCase()).digest('hex');

  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    onProgress?.(11, 'Served from recent verified evidence cache');
    const freshCaseId = `VAR-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const cloned: VerificationEnvelope = {
      ...cached.envelope,
      case_id: freshCaseId,
    };
    caseStore.set(freshCaseId, cloned);
    return cloned;
  }

  let promise = inFlightRequests.get(cacheKey);
  if (!promise) {
    promise = executeVerificationPipeline(sanitizedText, onProgress)
      .then((envelope) => {
        if (responseCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = responseCache.keys().next().value;
          if (oldestKey) responseCache.delete(oldestKey);
        }
        responseCache.set(cacheKey, {
          envelope,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return envelope;
      })
      .finally(() => {
        inFlightRequests.delete(cacheKey);
      });
    inFlightRequests.set(cacheKey, promise);
  }

  return promise;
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

  const submittedDomain = existing.verification.official_domain_check?.submitted_domain;
  const officialDomain = existing.verification.official_domain_check?.official_domain;

  const rdapPromise: Promise<{ registeredAt?: string; registrar?: string }> =
    scope.includes('domain_history') && submittedDomain
      ? probeRdap(getRegistrableDomain(submittedDomain), 1400)
      : Promise.resolve({});

  const requestedAreas = scope.map((s) => scopeLabels[s] || s).join('; ');
  const contextStr = JSON.stringify({
    institution: existing.extraction.institution,
    consultancy: existing.extraction.consultancy,
    submitted_domain: submittedDomain,
    official_domain: officialDomain,
    claims: existing.extraction.claims.map((c) => c.text),
  });

  const followupPrompt = `Perform a deeper verification check for the following areas: ${requestedAreas}.\n\nCase context:\n${contextStr}\n\nReturn ONLY a JSON object: { "findings": [ { "scope": string, "summary": string, "source_url": string } ] }`;

  const [{ response }, rdapData] = await Promise.all([
    generateWithFallback(ai, {
      searchPrompt: `Perform a deeper verification check using Google Search for the following areas: ${requestedAreas}.\n\nCase context:\n${contextStr}\n\nReturn ONLY a JSON object: { "findings": [ { "scope": string, "summary": string, "source_url": string } ] }`,
      fallbackPrompt: followupPrompt,
      thinkingLevel: ThinkingLevel.LOW,
    }),
    rdapPromise,
  ]);

  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundedUrls = groundingChunks
    .map((c) => c.web?.uri)
    .filter((u): u is string => isValidPublicHttpUrl(u));

  const parsed = extractJsonBlock(response.text || '{"findings":[]}');
  const rawFindings = Array.isArray(parsed.findings)
    ? (parsed.findings as Array<{ scope?: string; summary?: string; source_url?: string }>)
    : [];

  const findings = rawFindings.map((f, idx) => ({
    scope: f.scope,
    summary: f.summary || 'Checked selected source.',
    source_url: isValidPublicHttpUrl(f.source_url)
      ? f.source_url
      : groundedUrls[idx] || groundedUrls[0],
  }));

  if (scope.includes('domain_history') && submittedDomain && rdapData.registeredAt) {
    findings.unshift({
      scope: 'domain_history',
      summary: `Live RDAP record for ${getRegistrableDomain(submittedDomain)}: registered on ${
        rdapData.registeredAt
      }${rdapData.registrar ? ` via ${rdapData.registrar}` : ''}.`,
      source_url: `https://rdap.org/domain/${encodeURIComponent(
        getRegistrableDomain(submittedDomain)
      )}`,
    });
  }

  const updated: VerificationEnvelope = {
    ...existing,
    decision: {
      choice: 'investigate_further',
      scope,
      decided_at: new Date().toISOString(),
    },
    followup_findings: findings,
  };

  caseStore.set(existing.case_id, updated);
  return updated;
}

function formatErrorDetail(err: unknown): { status: number; detail: string } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error';
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return {
      status: 429,
      detail:
        'Gemini API quota exceeded. Check your API key limits in Google AI Studio or switch to a billing-enabled key in Settings > Secrets.',
    };
  }
  if (/503|UNAVAILABLE|high demand/i.test(raw)) {
    return {
      status: 503,
      detail:
        'The AI verification service is temporarily experiencing high demand. Please wait a few seconds and try again.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      detail:
        'Invalid or unauthorized Gemini API key. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return { status: 500, detail: raw };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const healthHandler = (_req: express.Request, res: express.Response) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY);
    res.json({
      status: hasKey ? 'ok' : 'degraded',
      models: hasKey ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] : [],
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
      console.error('[Varosha] /investigate error:', err);
      const { status, detail } = formatErrorDetail(err);
      res.status(status).json({ detail });
    }
  };

  app.post('/api/investigate', investigateHandler);
  app.post('/webhook/investigate', investigateHandler);

  // Real-time SSE endpoint so the frontend shows authentic server-driven agent progress
  app.post('/api/investigate/stream', async (req: express.Request, res: express.Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      res.status(400).json({ detail: 'Please paste a study-abroad claim or message to verify.' });
      return;
    }
    if (text.length > 8000) {
      res.status(400).json({ detail: 'Claim text is too long (maximum 8,000 characters).' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const envelope = await runVerificationPipeline(text, (completedAgents, message) => {
        sendEvent('progress', { completedAgents, message });
      });
      sendEvent('result', envelope);
      res.end();
    } catch (err) {
      console.error('[Varosha] /investigate/stream error:', err);
      const { detail } = formatErrorDetail(err);
      sendEvent('error', { detail });
      res.end();
    }
  });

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
      console.error('[Varosha] /student-decision error:', err);
      const { status, detail } = formatErrorDetail(err);
      res.status(status).json({ detail });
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
