import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { env } from '../config/env.js';
import { getPool, withTransaction } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  auditPayloadSchema,
  clarityLanguageSchema,
  type ActiveClarityLinkSummary,
  type AuditPayload,
  type BriefDetail,
  type ClarityLanguage,
  type ClarifyingQuestion,
  type PatchBriefRequest,
  type ProvenanceEntry,
  type ScopeCheckResult,
  type SourceTag
} from '../schemas/audit.schema.js';
import type {
  ClarityTranslationsMap,
  NormalizedClarityAnswer
} from '../schemas/clarity.schema.js';

export interface ScopedClarityPayload {
  questions: ClarifyingQuestion[];
  translations: ClarityTranslationsMap;
}

export interface BriefRow {
  id: string;
  session_id: string;
  title: string;
  raw_message: string;
  detected_language: string;
  output_language: ClarityLanguage;
  audit_payload: AuditPayload;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ClarityLinkRow {
  token: string;
  brief_id: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  scoped_questions: ScopedClarityPayload | ClarifyingQuestion[];
  client_answers: NormalizedClarityAnswer[] | null;
  expires_at: Date | string;
  submitted_at: Date | string | null;
  created_at: Date | string;
}

export interface ProvenanceRow {
  id: string | number;
  brief_id: string;
  item_id: string;
  source_tag: SourceTag;
  previous_value: string | null;
  new_value: string;
  english_gloss: string | null;
  created_at: Date | string;
}

export interface CreateBriefRecordInput {
  id: string;
  sessionId: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: ClarityLanguage;
  auditPayload: AuditPayload;
}

export interface BriefRecordWithOwner {
  sessionId: string;
  detail: BriefDetail;
}

export interface ClarityReceiptEntry {
  questionId: string;
  itemId: string;
  question: string;
  value: string;
  answer: string;
  isCustom: boolean;
  englishGloss: string | null;
  answeredAt: string;
}

export interface ClarityGetResult {
  token: string;
  status: 'ACTIVE' | 'SUBMITTED';
  briefTitle: string;
  outputLanguage: ClarityLanguage;
  expiresAt: string;
  submittedAt: string | null;
  questions: ClarifyingQuestion[];
  translations: ClarityTranslationsMap | null;
  receipt: ClarityReceiptEntry[] | null;
}

export interface ClaritySubmitResult {
  status: 'SUBMITTED';
  briefId: string;
  submittedAt: string;
  updatedItemCount: number;
  receipt: ClarityReceiptEntry[];
}

export interface BriefRepository {
  createBrief(input: CreateBriefRecordInput): Promise<BriefDetail>;
  listBriefsBySession?(sessionId: string): Promise<BriefDetail[]>;
  getBriefWithOwner(id: string): Promise<BriefRecordWithOwner | null>;
  patchBrief(
    id: string,
    sessionId: string,
    patch: PatchBriefRequest
  ): Promise<BriefDetail>;
  lockBrief?(id: string, sessionId: string): Promise<BriefDetail>;
  recordScopeCheck?(
    id: string,
    sessionId: string,
    result: ScopeCheckResult
  ): Promise<ScopeCheckResult[]>;
  deleteBrief(id: string, sessionId: string): Promise<void>;
  getUnresolvedQuestions(
    briefId: string,
    sessionId: string
  ): Promise<{ briefTitle: string; questions: ClarifyingQuestion[] }>;
  createClarityLink(
    briefId: string,
    sessionId: string,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload
  ): Promise<{
    token: string;
    url: string;
    status: 'ACTIVE';
    expiresAt: string;
    questionCount: number;
  }>;
  getClarityLink(token: string): Promise<ClarityGetResult>;
  submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[]
  ): Promise<ClaritySubmitResult>;
}

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

export function buildClarityUrl(token: string): string {
  const base = env.PUBLIC_APP_URL.replace(/\/+$/, '');
  return `${base}/c/${token}`;
}

export function unwrapScopedClarityPayload(raw: ClarityLinkRow['scoped_questions']): {
  questions: ClarifyingQuestion[];
  translations: ClarityTranslationsMap | null;
} {
  if (Array.isArray(raw)) {
    return { questions: raw, translations: null };
  }
  return {
    questions: raw?.questions ?? [],
    translations: raw?.translations ?? null
  };
}

function toActiveClaritySummary(link: ClarityLinkRow | null): ActiveClarityLinkSummary | null {
  if (!link) return null;
  const nowMs = Date.now();
  const expiresMs = new Date(link.expires_at).getTime();
  const effectiveStatus =
    link.status === 'ACTIVE' && nowMs >= expiresMs ? 'EXPIRED' : link.status;

  if (effectiveStatus === 'REVOKED' || effectiveStatus === 'EXPIRED') {
    return null;
  }

  const { questions } = unwrapScopedClarityPayload(link.scoped_questions);

  return {
    token: link.token,
    url: buildClarityUrl(link.token),
    status: effectiveStatus,
    expiresAt: toIso(link.expires_at),
    submittedAt: link.submitted_at ? toIso(link.submitted_at) : null,
    questionCount: questions.length
  };
}

function assembleBriefDetail(
  row: BriefRow,
  link: ClarityLinkRow | null,
  provenance: ProvenanceRow[]
): BriefDetail {
  const payload = auditPayloadSchema.parse(row.audit_payload);
  return {
    id: row.id,
    title: row.title,
    rawMessage: row.raw_message,
    detectedLanguage: row.detected_language,
    outputLanguage: clarityLanguageSchema.parse(row.output_language),
    isLocked: Boolean(payload.isLocked),
    lockedAt: payload.lockedAt ?? null,
    items: payload.items,
    vagueTerms: payload.vagueTerms,
    unsettledDecisions: payload.unsettledDecisions,
    checklist: payload.checklist,
    questions: payload.questions,
    activeClarityLink: toActiveClaritySummary(link),
    scopeChecks: payload.scopeChecks ?? [],
    provenanceLogs: provenance.map(
      (p): ProvenanceEntry => ({
        id: Number(p.id),
        itemId: p.item_id,
        sourceTag: p.source_tag,
        previousValue: p.previous_value,
        newValue: p.new_value,
        englishGloss: p.english_gloss ?? null,
        createdAt: toIso(p.created_at)
      })
    ),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

function buildReceipt(
  questions: ClarifyingQuestion[],
  answers: NormalizedClarityAnswer[],
  submittedAt: string
): ClarityReceiptEntry[] {
  const byQId = new Map(questions.map((q) => [q.id, q]));
  const byItemId = new Map(questions.map((q) => [q.itemId, q]));
  const receipt: ClarityReceiptEntry[] = [];

  for (const ans of answers) {
    const q = ans.questionId
      ? byQId.get(ans.questionId)
      : ans.itemId
        ? byItemId.get(ans.itemId)
        : undefined;
    if (!q) continue;

    receipt.push({
      questionId: q.id,
      itemId: q.itemId,
      question: q.question,
      value: ans.answer,
      answer: ans.answer,
      isCustom: ans.isCustom,
      englishGloss: ans.englishGloss ?? null,
      answeredAt: submittedAt
    });
  }

  return receipt;
}

export class PostgresBriefRepository implements BriefRepository {
  public async createBrief(input: CreateBriefRecordInput): Promise<BriefDetail> {
    return withTransaction(async (client: PoolClient) => {
      const insertRes = await client.query<BriefRow>(
        `INSERT INTO briefs (
          id, session_id, title, raw_message, detected_language,
          output_language, audit_payload
        ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        RETURNING *`,
        [
          input.id,
          input.sessionId,
          input.title,
          input.rawMessage,
          input.detectedLanguage,
          input.outputLanguage,
          JSON.stringify(input.auditPayload)
        ]
      );
      const briefRow = insertRes.rows[0]!;

      const provenanceRows: ProvenanceRow[] = [];
      for (const item of input.auditPayload.items) {
        const provRes = await client.query<ProvenanceRow>(
          `INSERT INTO provenance_logs (
            brief_id, item_id, source_tag, previous_value, new_value, english_gloss
          ) VALUES ($1, $2, 'Original Request', NULL, $3, $4)
          RETURNING *`,
          [input.id, item.id, item.value, item.translatedGloss ?? null]
        );
        if (provRes.rows[0]) {
          provenanceRows.push(provRes.rows[0]);
        }
      }

      return assembleBriefDetail(briefRow, null, provenanceRows);
    });
  }

  public async listBriefsBySession(sessionId: string): Promise<BriefDetail[]> {
    if (!sessionId) return [];
    const pool = getPool();
    const res = await pool.query<BriefRow>(
      `SELECT * FROM briefs WHERE session_id = $1 ORDER BY updated_at DESC LIMIT 20`,
      [sessionId]
    );
    const out: BriefDetail[] = [];
    for (const row of res.rows) {
      const linkRes = await pool.query<ClarityLinkRow>(
        `SELECT * FROM clarity_links
         WHERE brief_id = $1 AND status IN ('ACTIVE', 'SUBMITTED')
         ORDER BY created_at DESC
         LIMIT 1`,
        [row.id]
      );
      const provRes = await pool.query<ProvenanceRow>(
        `SELECT * FROM provenance_logs WHERE brief_id = $1 ORDER BY id ASC`,
        [row.id]
      );
      out.push(assembleBriefDetail(row, linkRes.rows[0] ?? null, provRes.rows));
    }
    return out;
  }

  public async getBriefWithOwner(id: string): Promise<BriefRecordWithOwner | null> {
    const pool = getPool();
    const briefRes = await pool.query<BriefRow>('SELECT * FROM briefs WHERE id = $1', [id]);
    const row = briefRes.rows[0];
    if (!row) return null;

    const linkRes = await pool.query<ClarityLinkRow>(
      `SELECT * FROM clarity_links
       WHERE brief_id = $1 AND status IN ('ACTIVE', 'SUBMITTED')
       ORDER BY created_at DESC
       LIMIT 1`,
      [id]
    );

    const provRes = await pool.query<ProvenanceRow>(
      `SELECT * FROM provenance_logs
       WHERE brief_id = $1
       ORDER BY id ASC`,
      [id]
    );

    return {
      sessionId: row.session_id,
      detail: assembleBriefDetail(row, linkRes.rows[0] ?? null, provRes.rows)
    };
  }

  public async patchBrief(
    id: string,
    sessionId: string,
    patch: PatchBriefRequest
  ): Promise<BriefDetail> {
    return withTransaction(async (client) => {
      const res = await client.query<BriefRow>(
        'SELECT * FROM briefs WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = res.rows[0];
      if (!existing) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      if (existing.session_id !== sessionId) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
      }

      const prevPayload = auditPayloadSchema.parse(existing.audit_payload);
      if (prevPayload.isLocked) {
        throw new AppError(
          409,
          'BASELINE_LOCKED',
          'This brief baseline is locked. Use ScopeGuard for mid-project changes.'
        );
      }
      const nowIso = new Date().toISOString();

      const nextItems = (patch.items ?? prevPayload.items).map((nextItem) => {
        const prevItem = prevPayload.items.find((p) => p.id === nextItem.id);
        if (!prevItem || prevItem.value !== nextItem.value || prevItem.tier !== nextItem.tier) {
          return {
            ...nextItem,
            provenance: {
              source: 'Manual Edit' as const,
              timestamp: nowIso
            }
          };
        }
        return nextItem;
      });

      const nextPayload: AuditPayload = {
        ...prevPayload,
        items: nextItems,
        vagueTerms: patch.vagueTerms ?? prevPayload.vagueTerms,
        unsettledDecisions: patch.unsettledDecisions ?? prevPayload.unsettledDecisions,
        checklist: patch.checklist ?? prevPayload.checklist,
        questions: patch.questions ?? prevPayload.questions
      };

      const nextTitle = patch.title ?? existing.title;

      const updatedRes = await client.query<BriefRow>(
        `UPDATE briefs
         SET title = $2,
             audit_payload = $3::jsonb,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, nextTitle, JSON.stringify(nextPayload)]
      );

      if (patch.title !== undefined && patch.title !== existing.title) {
        await client.query(
          `INSERT INTO provenance_logs (brief_id, item_id, source_tag, previous_value, new_value)
           VALUES ($1, 'title', 'Manual Edit', $2, $3)`,
          [id, existing.title, patch.title]
        );
      }

      for (const nextItem of nextItems) {
        const prevItem = prevPayload.items.find((p) => p.id === nextItem.id);
        if (!prevItem || prevItem.value !== nextItem.value || prevItem.tier !== nextItem.tier) {
          await client.query(
            `INSERT INTO provenance_logs (brief_id, item_id, source_tag, previous_value, new_value)
             VALUES ($1, $2, 'Manual Edit', $3, $4)`,
            [id, nextItem.id, prevItem?.value ?? null, nextItem.value]
          );
        }
      }

      const linkRes = await client.query<ClarityLinkRow>(
        `SELECT * FROM clarity_links
         WHERE brief_id = $1 AND status IN ('ACTIVE', 'SUBMITTED')
         ORDER BY created_at DESC
         LIMIT 1`,
        [id]
      );
      const provRes = await client.query<ProvenanceRow>(
        'SELECT * FROM provenance_logs WHERE brief_id = $1 ORDER BY id ASC',
        [id]
      );

      return assembleBriefDetail(updatedRes.rows[0]!, linkRes.rows[0] ?? null, provRes.rows);
    });
  }

  public async lockBrief(id: string, sessionId: string): Promise<BriefDetail> {
    return withTransaction(async (client) => {
      const res = await client.query<BriefRow>(
        'SELECT * FROM briefs WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = res.rows[0];
      if (!existing) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      if (existing.session_id !== sessionId) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
      }

      const payload = auditPayloadSchema.parse(existing.audit_payload);
      const lockedAt = new Date().toISOString();
      const nextPayload: AuditPayload = {
        ...payload,
        isLocked: true,
        lockedAt
      };

      const updatedRes = await client.query<BriefRow>(
        `UPDATE briefs SET audit_payload = $2::jsonb, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [id, JSON.stringify(nextPayload)]
      );

      await client.query(
        `UPDATE clarity_links SET status = 'REVOKED' WHERE brief_id = $1 AND status = 'ACTIVE'`,
        [id]
      );

      const linkRes = await client.query<ClarityLinkRow>(
        `SELECT * FROM clarity_links
         WHERE brief_id = $1 AND status IN ('ACTIVE', 'SUBMITTED')
         ORDER BY created_at DESC LIMIT 1`,
        [id]
      );
      const provRes = await client.query<ProvenanceRow>(
        'SELECT * FROM provenance_logs WHERE brief_id = $1 ORDER BY id ASC',
        [id]
      );

      return assembleBriefDetail(updatedRes.rows[0]!, linkRes.rows[0] ?? null, provRes.rows);
    });
  }

  public async recordScopeCheck(
    id: string,
    sessionId: string,
    result: ScopeCheckResult
  ): Promise<ScopeCheckResult[]> {
    return withTransaction(async (client) => {
      const res = await client.query<BriefRow>(
        'SELECT * FROM briefs WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = res.rows[0];
      if (!existing) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      if (existing.session_id !== sessionId) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
      }
      const payload = auditPayloadSchema.parse(existing.audit_payload);
      const nextChecks = [result, ...(payload.scopeChecks ?? [])].slice(0, 20);
      const nextPayload: AuditPayload = { ...payload, scopeChecks: nextChecks };

      await client.query(
        `UPDATE briefs SET audit_payload = $2::jsonb, updated_at = NOW() WHERE id = $1`,
        [id, JSON.stringify(nextPayload)]
      );

      return nextChecks;
    });
  }

  public async deleteBrief(id: string, sessionId: string): Promise<void> {
    return withTransaction(async (client) => {
      const res = await client.query<{ session_id: string }>(
        'SELECT session_id FROM briefs WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = res.rows[0];
      if (!existing) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      if (existing.session_id !== sessionId) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
      }
      await client.query('DELETE FROM briefs WHERE id = $1', [id]);
    });
  }

  public async getUnresolvedQuestions(
    briefId: string,
    sessionId: string
  ): Promise<{ briefTitle: string; questions: ClarifyingQuestion[] }> {
    const pool = getPool();
    const res = await pool.query<BriefRow>('SELECT * FROM briefs WHERE id = $1', [briefId]);
    const brief = res.rows[0];
    if (!brief) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${briefId}' not found.`);
    }
    if (brief.session_id !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
    }

    const payload = auditPayloadSchema.parse(brief.audit_payload);
    const unresolvedIds = new Set(
      payload.items.filter((i) => i.tier !== 'CONFIRMED').map((i) => i.id)
    );
    const scopedQuestions = payload.questions.filter((q) => unresolvedIds.has(q.itemId));

    if (scopedQuestions.length === 0) {
      throw new AppError(
        400,
        'NO_OPEN_QUESTIONS',
        'All scope items are already confirmed; no Clarity Link questions remain.'
      );
    }

    return {
      briefTitle: brief.title,
      questions: scopedQuestions
    };
  }

  public async createClarityLink(
    briefId: string,
    sessionId: string,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload
  ) {
    return withTransaction(async (client) => {
      const briefRes = await client.query<{ session_id: string }>(
        'SELECT session_id FROM briefs WHERE id = $1 FOR UPDATE',
        [briefId]
      );
      const brief = briefRes.rows[0];
      if (!brief) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${briefId}' not found.`);
      }
      if (brief.session_id !== sessionId) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
      }

      await client.query(
        `UPDATE clarity_links
         SET status = 'REVOKED'
         WHERE brief_id = $1 AND status = 'ACTIVE'`,
        [briefId]
      );

      const token = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

      await client.query(
        `INSERT INTO clarity_links (
          token, brief_id, status, scoped_questions, expires_at
        ) VALUES ($1, $2, 'ACTIVE', $3::jsonb, $4)`,
        [token, briefId, JSON.stringify(scopedPayload), expiresAt.toISOString()]
      );

      return {
        token,
        url: buildClarityUrl(token),
        status: 'ACTIVE' as const,
        expiresAt: expiresAt.toISOString(),
        questionCount: scopedPayload.questions.length
      };
    });
  }

  public async getClarityLink(token: string): Promise<ClarityGetResult> {
    const pool = getPool();
    const res = await pool.query<
      ClarityLinkRow & { brief_title: string; output_language: ClarityLanguage }
    >(
      `SELECT cl.*, b.title AS brief_title, b.output_language
       FROM clarity_links cl
       JOIN briefs b ON b.id = cl.brief_id
       WHERE cl.token = $1`,
      [token]
    );
    const link = res.rows[0];
    if (!link) {
      throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    }

    if (link.status === 'REVOKED') {
      throw new AppError(
        410,
        'CLARITY_LINK_REVOKED',
        'This Clarity Link has been revoked by the freelancer.'
      );
    }

    const isExpired =
      link.status === 'EXPIRED' ||
      (link.status === 'ACTIVE' && Date.now() >= new Date(link.expires_at).getTime());

    if (isExpired) {
      if (link.status === 'ACTIVE') {
        await pool.query("UPDATE clarity_links SET status = 'EXPIRED' WHERE token = $1", [
          token
        ]);
      }
      throw new AppError(
        410,
        'CLARITY_LINK_EXPIRED',
        `This Clarity Link expired after ${env.CLARITY_LINK_TTL_DAYS} days. Please ask your freelancer for a new link.`
      );
    }

    const { questions, translations } = unwrapScopedClarityPayload(link.scoped_questions);

    if (link.status === 'SUBMITTED') {
      const submittedAt = link.submitted_at ? toIso(link.submitted_at) : new Date().toISOString();
      return {
        token: link.token,
        status: 'SUBMITTED',
        briefTitle: link.brief_title,
        outputLanguage: clarityLanguageSchema.parse(link.output_language),
        expiresAt: toIso(link.expires_at),
        submittedAt,
        questions,
        translations,
        receipt: buildReceipt(questions, link.client_answers ?? [], submittedAt)
      };
    }

    return {
      token: link.token,
      status: 'ACTIVE',
      briefTitle: link.brief_title,
      outputLanguage: clarityLanguageSchema.parse(link.output_language),
      expiresAt: toIso(link.expires_at),
      submittedAt: null,
      questions,
      translations,
      receipt: null
    };
  }

  public async submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[]
  ): Promise<ClaritySubmitResult> {
    return withTransaction(async (client) => {
      const linkRes = await client.query<ClarityLinkRow>(
        'SELECT * FROM clarity_links WHERE token = $1 FOR UPDATE',
        [token]
      );
      const link = linkRes.rows[0];
      if (!link) {
        throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
      }
      if (link.status === 'REVOKED') {
        throw new AppError(
          410,
          'CLARITY_LINK_REVOKED',
          'This Clarity Link has been revoked by the freelancer.'
        );
      }
      if (link.status === 'SUBMITTED') {
        throw new AppError(
          409,
          'CLARITY_LINK_ALREADY_SUBMITTED',
          'This Clarity Link has already been submitted and locked as a read-only receipt.'
        );
      }
      if (
        link.status === 'EXPIRED' ||
        Date.now() >= new Date(link.expires_at).getTime()
      ) {
        if (link.status === 'ACTIVE') {
          await client.query("UPDATE clarity_links SET status = 'EXPIRED' WHERE token = $1", [
            token
          ]);
        }
        throw new AppError(
          410,
          'CLARITY_LINK_EXPIRED',
          `This Clarity Link expired after ${env.CLARITY_LINK_TTL_DAYS} days. Please ask your freelancer for a new link.`
        );
      }

      const { questions } = unwrapScopedClarityPayload(link.scoped_questions);
      const byQId = new Map(questions.map((q) => [q.id, q]));
      const byItemId = new Map(questions.map((q) => [q.itemId, q]));

      const matchedAnswers: Array<NormalizedClarityAnswer & { resolvedItemId: string }> = [];
      for (const ans of answers) {
        const q = ans.questionId
          ? byQId.get(ans.questionId)
          : ans.itemId
            ? byItemId.get(ans.itemId)
            : undefined;
        if (q) {
          matchedAnswers.push({
            ...ans,
            questionId: q.id,
            itemId: q.itemId,
            resolvedItemId: q.itemId
          });
        }
      }

      if (matchedAnswers.length === 0) {
        throw new AppError(
          400,
          'INVALID_CLARITY_ANSWERS',
          'None of the submitted answers match questions in this Clarity Link.'
        );
      }

      const briefRes = await client.query<BriefRow>(
        'SELECT * FROM briefs WHERE id = $1 FOR UPDATE',
        [link.brief_id]
      );
      const brief = briefRes.rows[0];
      if (!brief) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', 'Parent brief no longer exists.');
      }

      const payload = auditPayloadSchema.parse(brief.audit_payload);
      const submittedAt = new Date().toISOString();
      const updatesByItemId = new Map(
        matchedAnswers.map((a) => [a.resolvedItemId, a])
      );

      let updatedItemCount = 0;
      const updatedItems = payload.items.map((item) => {
        const ans = updatesByItemId.get(item.id);
        if (!ans) return item;
        updatedItemCount += 1;
        return {
          ...item,
          tier: 'CONFIRMED' as const,
          value: ans.answer,
          translatedGloss: ans.englishGloss ?? item.translatedGloss ?? null,
          provenance: {
            source: 'Clarity Link' as const,
            timestamp: submittedAt
          }
        };
      });

      const updatedItemLabels = new Map(
        updatedItems
          .filter((i) => updatesByItemId.has(i.id))
          .map((i) => [i.label.toLowerCase(), i])
      );
      const updatedChecklist = payload.checklist.map((chk) => {
        if (chk.isConfirmed) return chk;
        const lowerText = chk.text.toLowerCase();
        for (const [label, item] of updatedItemLabels) {
          if (lowerText.includes(label)) {
            return {
              ...chk,
              isConfirmed: true,
              text: `${item.label}: ${item.value}`
            };
          }
        }
        return chk;
      });

      const nextPayload: AuditPayload = {
        ...payload,
        items: updatedItems,
        checklist: updatedChecklist
      };

      await client.query(
        `UPDATE briefs
         SET audit_payload = $2::jsonb,
             updated_at = NOW()
         WHERE id = $1`,
        [brief.id, JSON.stringify(nextPayload)]
      );

      for (const item of payload.items) {
        const ans = updatesByItemId.get(item.id);
        if (!ans) continue;
        await client.query(
          `INSERT INTO provenance_logs (
            brief_id, item_id, source_tag, previous_value, new_value, english_gloss
          ) VALUES ($1, $2, 'Clarity Link', $3, $4, $5)`,
          [brief.id, item.id, item.value, ans.answer, ans.englishGloss ?? null]
        );
      }

      await client.query(
        `UPDATE clarity_links
         SET status = 'SUBMITTED',
             client_answers = $2::jsonb,
             submitted_at = $3
         WHERE token = $1`,
        [token, JSON.stringify(matchedAnswers), submittedAt]
      );

      return {
        status: 'SUBMITTED',
        briefId: brief.id,
        submittedAt,
        updatedItemCount,
        receipt: buildReceipt(questions, matchedAnswers, submittedAt)
      };
    });
  }
}

export const defaultBriefRepository = new PostgresBriefRepository();
