import { AppError } from '../../src/middleware/errorHandler.js';
import {
  auditPayloadSchema,
  type AuditPayload,
  type BriefDetail,
  type PatchBriefRequest,
  type ProvenanceEntry
} from '../../src/schemas/audit.schema.js';
import {
  type BriefRecordWithOwner,
  type BriefRepository,
  type CreateBriefRecordInput
} from '../../src/services/brief.repository.js';

interface StoredBrief {
  id: string;
  sessionId: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: 'en' | 'ta' | 'hi';
  auditPayload: AuditPayload;
  createdAt: string;
  updatedAt: string;
}

export class InMemoryBriefRepository implements BriefRepository {
  public briefs = new Map<string, StoredBrief>();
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
  }

  private assemble(record: StoredBrief): BriefDetail {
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
      activeClarityLink: null,
      provenanceLogs: this.provenance.get(record.id) ?? [],
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
  }
}
