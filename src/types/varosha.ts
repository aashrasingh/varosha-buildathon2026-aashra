export type VerdictType =
  | 'no_concern_found'
  | 'flags_raised'
  | 'serious_contradictions'
  | 'insufficient_evidence';

export type ClaimStatus =
  | 'VERIFIED'
  | 'SUPPORTED'
  | 'CONTRADICTED'
  | 'UNSUPPORTED'
  | 'UNCERTAIN'
  | 'UNVERIFIABLE';

export interface ClaimItem {
  claim_id: string;
  text: string;
  type: string;
  status: ClaimStatus | string;
  evidence_ids: string[];
}

export interface OfficialDomainCheck {
  checked: boolean;
  match: 'match' | 'mismatch' | 'unknown' | string;
  submitted_domain?: string | null;
  official_domain?: string | null;
  official_url?: string | null;
}

export interface RiskReason {
  flag: string;
  why: string;
  evidence_ref?: string;
  confidence?: string;
  source_url?: string;
}

export interface EvidenceItem {
  id: string;
  label: string;
  value: string;
  source_name: string;
  retrieved_at: string;
  tier: 'static' | 'cached' | 'live' | string;
  source_url?: string;
}

export interface Checklist {
  registry_to_check?: {
    name: string;
    url: string;
  };
  questions_to_ask: string[];
  documents_before_paying: string[];
  what_a_real_offer_looks_like?: string;
}

export interface AuditResult {
  passed: boolean;
  attempts: number;
  gaps: string[];
}

export interface TraceStep {
  agent: string;
  did: string;
  ms: number;
}

export interface FollowupFinding {
  scope?: string;
  summary?: string;
  what?: string;
  source_url?: string;
}

export interface VerificationEnvelope {
  case_id: string;
  verdict: VerdictType;
  extraction: {
    institution: string | null;
    consultancy: string | null;
    claims: ClaimItem[];
  };
  verification: {
    match_status: string;
    jurisdiction?: string;
    matched_name?: string;
    official_domain_check?: OfficialDomainCheck;
  };
  risk: {
    level: 'Low' | 'Medium' | 'High' | string;
    summary: string;
    reasons: RiskReason[];
  };
  evidence: EvidenceItem[];
  checklist: Checklist;
  audit: AuditResult;
  trace: TraceStep[];
  disclaimer: string;
  decision?: {
    choice: string;
    scope: string[];
    decided_at: string;
  };
  followup_findings?: Array<string | FollowupFinding>;
}

export interface HealthStatus {
  status: string;
  models: string[];
}
