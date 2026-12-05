import crypto from 'node:crypto';
import { AppError } from '../../src/middleware/errorHandler.js';
import {
  auditPayloadSchema,
  type AuditPayload,
  type BriefDetail,
  type ClarityLanguage,
  type ClarifyingQuestion,
  type PatchBriefRequest,
  type ProvenanceEntry
} from '../../src/schemas/audit.schema.js';
import type {
  ClarityTranslationsMap,
  NormalizedClarityAnswer
} from '../../src/schemas/clarity.schema.js';
import {
  buildClarityUrl,
  type BriefRecordWithOwner,
  type BriefRepository,
  type ClarityGetResult,
  type ClarityReceiptEntry,
  type ClaritySubmitResult,
  type CreateBriefRecordInput,
  type ScopedClarityPayload
} from '../../src/services/brief.repository.js';

interface StoredBrief {
  id: string;
  sessionId: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: ClarityLanguage;
  auditPayload: AuditPayload;
  createdAt: string;
  updatedAt: string;
}

export interface StoredClarityLink {
  token: string;
  briefId: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  scopedQuestions: ScopedClarityPayload;
  clientAnswers: NormalizedClarityAnswer[] | null;
  expiresAt: string;
  submittedAt: string | null;
  createdAt: string;
}

export class InMemoryBriefRepository implements BriefRepository {
  public briefs = new Map<string, StoredBrief>();
  public links = new Map<string, StoredClarityLink>();
  public provenance = new Map<string, ProvenanceEntry[]>();
  private provCounter = 1;

  public async createBrief(input: CreateBriefRecordInput): Promise<BriefDetail> {
    const now = new Date().toISOString();
    const record: StoredBrief = {
      id: input.id,
      sessionId: input.sessionId,
      title: input.title,
      rawMessage: input.rawMessage,
      detectedLanguage: input.detectedLanguage,
      outputLanguage: input.outputLanguage,
      auditPayload: structuredClone(input.auditPayload),
      createdAt: now,
      updatedAt: now
    };
    this.briefs.set(record.id, record);

    const logs: ProvenanceEntry[] = record.auditPayload.items.map((item) => ({
      id: this.provCounter++,
      itemId: item.id,
      sourceTag: 'Original Request',
      previousValue: null,
      newValue: item.value,
      englishGloss: item.translatedGloss ?? null,
      createdAt: now
    }));
    this.provenance.set(record.id, logs);

    return this.assemble(record);
  }

  public async getBriefWithOwner(id: string): Promise<BriefRecordWithOwner | null> {
    const record = this.briefs.get(id);
    if (!record) return null;
    return {
      sessionId: record.sessionId,
      detail: this.assemble(record)
    };
  }

  public async patchBrief(
    id: string,
    sessionId: string,
    patch: PatchBriefRequest
  ): Promise<BriefDetail> {
    const existing = this.briefs.get(id);
    if (!existing) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
    }
    if (existing.sessionId !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
    }

    const now = new Date().toISOString();
    const prevPayload = existing.auditPayload;
    const logs = this.provenance.get(id) ?? [];

    const nextItems = (patch.items ?? prevPayload.items).map((nextItem) => {
      const prevItem = prevPayload.items.find((p) => p.id === nextItem.id);
      if (!prevItem || prevItem.value !== nextItem.value || prevItem.tier !== nextItem.tier) {
        logs.push({
          id: this.provCounter++,
          itemId: nextItem.id,
          sourceTag: 'Manual Edit',
          previousValue: prevItem?.value ?? null,
          newValue: nextItem.value,
          englishGloss: null,
          createdAt: now
        });
        return {
          ...nextItem,
          provenance: { source: 'Manual Edit' as const, timestamp: now }
        };
      }
      return nextItem;
    });

    if (patch.title !== undefined && patch.title !== existing.title) {
      logs.push({
        id: this.provCounter++,
        itemId: 'title',
        sourceTag: 'Manual Edit',
        previousValue: existing.title,
        newValue: patch.title,
        englishGloss: null,
        createdAt: now
      });
    }

    existing.title = patch.title ?? existing.title;
    existing.auditPayload = auditPayloadSchema.parse({
      items: nextItems,
      vagueTerms: patch.vagueTerms ?? prevPayload.vagueTerms,
      unsettledDecisions: patch.unsettledDecisions ?? prevPayload.unsettledDecisions,
      checklist: patch.checklist ?? prevPayload.checklist,
      questions: patch.questions ?? prevPayload.questions
    });
    existing.updatedAt = now;
    this.provenance.set(id, logs);

    return this.assemble(existing);
  }

  public async deleteBrief(id: string, sessionId: string): Promise<void> {
    const existing = this.briefs.get(id);
    if (!existing) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
    }
    if (existing.sessionId !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
    }
    this.briefs.delete(id);
    this.provenance.delete(id);
    for (const [token, link] of this.links.entries()) {
      if (link.briefId === id) {
        this.links.delete(token);
      }
    }
  }

  public async getUnresolvedQuestions(briefId: string, sessionId: string) {
    const brief = this.briefs.get(briefId);
    if (!brief) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${briefId}' not found.`);
    }
    if (brief.sessionId !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
    }

    const unresolvedIds = new Set(
      brief.auditPayload.items.filter((i) => i.tier !== 'CONFIRMED').map((i) => i.id)
    );
    const questions = brief.auditPayload.questions.filter((q) =>
      unresolvedIds.has(q.itemId)
    );
    if (questions.length === 0) {
      throw new AppError(
        400,
        'NO_OPEN_QUESTIONS',
        'All scope items are already confirmed; no Clarity Link questions remain.'
      );
    }

    return { briefTitle: brief.title, questions };
  }

  public async createClarityLink(
    briefId: string,
    sessionId: string,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload
  ) {
    const brief = this.briefs.get(briefId);
    if (!brief) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${briefId}' not found.`);
    }
    if (brief.sessionId !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
    }

    for (const link of this.links.values()) {
      if (link.briefId === briefId && link.status === 'ACTIVE') {
        link.status = 'REVOKED';
      }
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    this.links.set(token, {
      token,
      briefId,
      status: 'ACTIVE',
      scopedQuestions: structuredClone(scopedPayload),
      clientAnswers: null,
      expiresAt,
      submittedAt: null,
      createdAt: new Date().toISOString()
    });

    return {
      token,
      url: buildClarityUrl(token),
      status: 'ACTIVE' as const,
      expiresAt,
      questionCount: scopedPayload.questions.length
    };
  }

  public async getClarityLink(token: string): Promise<ClarityGetResult> {
    const link = this.links.get(token);
    if (!link) {
      throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    }
    const brief = this.briefs.get(link.briefId);
    if (!brief) {
      throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Parent brief not found.');
    }
    if (link.status === 'REVOKED') {
      throw new AppError(
        410,
        'CLARITY_LINK_REVOKED',
        'This Clarity Link has been revoked by the freelancer.'
      );
    }
    if (
      link.status === 'EXPIRED' ||
      (link.status === 'ACTIVE' && Date.now() >= new Date(link.expiresAt).getTime())
    ) {
      link.status = 'EXPIRED';
      throw new AppError(
        410,
        'CLARITY_LINK_EXPIRED',
        'This Clarity Link expired after 7 days. Please ask your freelancer for a new link.'
      );
    }

    const { questions, translations } = link.scopedQuestions;

    if (link.status === 'SUBMITTED') {
      const submittedAt = link.submittedAt ?? new Date().toISOString();
      return {
        token: link.token,
        status: 'SUBMITTED',
        briefTitle: brief.title,
        outputLanguage: brief.outputLanguage,
        expiresAt: link.expiresAt,
        submittedAt,
        questions,
        translations,
        receipt: this.buildReceipt(questions, link.clientAnswers ?? [], submittedAt)
      };
    }

    return {
      token: link.token,
      status: 'ACTIVE',
      briefTitle: brief.title,
      outputLanguage: brief.outputLanguage,
      expiresAt: link.expiresAt,
      submittedAt: null,
      questions,
      translations: translations as ClarityTranslationsMap,
      receipt: null
    };
  }

  public async submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[]
  ): Promise<ClaritySubmitResult> {
    const link = this.links.get(token);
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
      Date.now() >= new Date(link.expiresAt).getTime()
    ) {
      link.status = 'EXPIRED';
      throw new AppError(
        410,
        'CLARITY_LINK_EXPIRED',
        'This Clarity Link expired after 7 days. Please ask your freelancer for a new link.'
      );
    }

    const brief = this.briefs.get(link.briefId);
    if (!brief) {
      throw new AppError(404, 'BRIEF_NOT_FOUND', 'Parent brief no longer exists.');
    }

    const { questions } = link.scopedQuestions;
    const byQId = new Map(questions.map((q) => [q.id, q]));
    const byItemId = new Map(questions.map((q) => [q.itemId, q]));

    const matched: Array<NormalizedClarityAnswer & { resolvedItemId: string }> = [];
    for (const ans of answers) {
      const q = ans.questionId
        ? byQId.get(ans.questionId)
        : ans.itemId
          ? byItemId.get(ans.itemId)
          : undefined;
      if (q) {
        matched.push({
          ...ans,
          questionId: q.id,
          itemId: q.itemId,
          resolvedItemId: q.itemId
        });
      }
    }

    if (matched.length === 0) {
      throw new AppError(
        400,
        'INVALID_CLARITY_ANSWERS',
        'None of the submitted answers match questions in this Clarity Link.'
      );
    }

    const submittedAt = new Date().toISOString();
    const updatesByItemId = new Map(matched.map((m) => [m.resolvedItemId, m]));
    const logs = this.provenance.get(brief.id) ?? [];
    let updatedItemCount = 0;

    brief.auditPayload.items = brief.auditPayload.items.map((item) => {
      const ans = updatesByItemId.get(item.id);
      if (!ans) return item;
      updatedItemCount += 1;
      logs.push({
        id: this.provCounter++,
        itemId: item.id,
        sourceTag: 'Clarity Link',
        previousValue: item.value,
        newValue: ans.answer,
        englishGloss: ans.englishGloss ?? null,
        createdAt: submittedAt
      });
      return {
        ...item,
        tier: 'CONFIRMED',
        value: ans.answer,
        translatedGloss: ans.englishGloss ?? item.translatedGloss ?? null,
        provenance: { source: 'Clarity Link', timestamp: submittedAt }
      };
    });

    brief.updatedAt = submittedAt;
    this.provenance.set(brief.id, logs);

    link.status = 'SUBMITTED';
    link.clientAnswers = matched;
    link.submittedAt = submittedAt;

    return {
      status: 'SUBMITTED',
      briefId: brief.id,
      submittedAt,
      updatedItemCount,
      receipt: this.buildReceipt(questions, matched, submittedAt)
    };
  }

  private buildReceipt(
    questions: ClarifyingQuestion[],
    answers: NormalizedClarityAnswer[],
    submittedAt: string
  ): ClarityReceiptEntry[] {
    const byQId = new Map(questions.map((q) => [q.id, q]));
    const byItemId = new Map(questions.map((q) => [q.itemId, q]));
    const out: ClarityReceiptEntry[] = [];
    for (const ans of answers) {
      const q = ans.questionId
        ? byQId.get(ans.questionId)
        : ans.itemId
          ? byItemId.get(ans.itemId)
          : undefined;
      if (!q) continue;
      out.push({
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
    return out;
  }

  private assemble(record: StoredBrief): BriefDetail {
    const linksForBrief = [...this.links.values()]
      .filter((l) => l.briefId === record.id && (l.status === 'ACTIVE' || l.status === 'SUBMITTED'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latestLink = linksForBrief[0];

    const isExpired =
      latestLink?.status === 'ACTIVE' &&
      Date.now() >= new Date(latestLink.expiresAt).getTime();

    return {
      id: record.id,
      title: record.title,
      rawMessage: record.rawMessage,
      detectedLanguage: record.detectedLanguage,
      outputLanguage: record.outputLanguage,
      items: record.auditPayload.items,
      vagueTerms: record.auditPayload.vagueTerms,
      unsettledDecisions: record.auditPayload.unsettledDecisions,
      checklist: record.auditPayload.checklist,
      questions: record.auditPayload.questions,
      activeClarityLink:
        latestLink && !isExpired
          ? {
              token: latestLink.token,
              url: buildClarityUrl(latestLink.token),
              status: latestLink.status,
              expiresAt: latestLink.expiresAt,
              submittedAt: latestLink.submittedAt,
              questionCount: latestLink.scopedQuestions.questions.length
            }
          : null,
      provenanceLogs: this.provenance.get(record.id) ?? [],
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
  }
}
