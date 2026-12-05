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
  type SourceTag
} from '../schemas/audit.schema.js';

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
  scoped_questions: {
    questions?: ClarifyingQuestion[];
  } | ClarifyingQuestion[];
  client_answers: unknown;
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

export interface BriefRepository {
  createBrief(input: CreateBriefRecordInput): Promise<BriefDetail>;
  getBriefWithOwner(id: string): Promise<BriefRecordWithOwner | null>;
  patchBrief(
    id: string,
    sessionId: string,
    patch: PatchBriefRequest
  ): Promise<BriefDetail>;
  deleteBrief(id: string, sessionId: string): Promise<void>;
}

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

export function buildClarityUrl(token: string): string {
  const base = env.PUBLIC_APP_URL.replace(/\/+$/, '');
  return `${base}/c/${token}`;
}

function countScopedQuestions(scoped: ClarityLinkRow['scoped_questions']): number {
  if (Array.isArray(scoped)) return scoped.length;
  if (scoped && Array.isArray(scoped.questions)) return scoped.questions.length;
  return 0;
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

  return {
    token: link.token,
    url: buildClarityUrl(link.token),
    status: effectiveStatus,
    expiresAt: toIso(link.expires_at),
    submittedAt: link.submitted_at ? toIso(link.submitted_at) : null,
    questionCount: countScopedQuestions(link.scoped_questions)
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
    items: payload.items,
    vagueTerms: payload.vagueTerms,
    unsettledDecisions: payload.unsettledDecisions,
    checklist: payload.checklist,
    questions: payload.questions,
    activeClarityLink: toActiveClaritySummary(link),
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
}

export const defaultBriefRepository = new PostgresBriefRepository();
