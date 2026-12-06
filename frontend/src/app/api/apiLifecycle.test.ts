import { describe, expect, it } from 'vitest';
import { POST as auditPost } from './briefs/audit/route';
import { DELETE as briefDelete, GET as briefGet, PATCH as briefPatch } from './briefs/[id]/route';
import { POST as followUpsPost } from './briefs/[id]/followups/route';
import { POST as clarityLinkPost } from './briefs/[id]/clarity-link/route';
import { POST as claritySubmitPost } from './clarity/[token]/submit/route';
import { POST as lockPost } from './briefs/[id]/lock/route';
import { POST as scopeCheckPost } from './briefs/[id]/scope-check/route';
import { GET as scopeChecksGet } from './briefs/[id]/scope-checks/route';

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('End-to-end API lifecycle (bakery prompt -> draft -> follow-up -> clarity -> lock 409 -> scope-check)', () => {
  it('enforces freelancer-draft separation, adaptive follow-ups, 409 lock, append-only history, and ScopeGuard persistence', async () => {
    // 1. Audit
    const auditRes = await auditPost(
      jsonReq('http://localhost:3000/api/briefs/audit', 'POST', {
        rawMessage: 'Build a modern bakery website ASAP.',
        sourceLanguage: 'auto',
        outputLanguage: 'en',
        inputMethod: 'paste',
      })
    );
    expect(auditRes.status).toBe(201);
    const brief = await auditRes.json();
    const design = brief.items.find((i: { category: string }) => i.category === 'DESIGN');
    expect(design).toBeDefined();

    try {
      // 2. Freelancer Draft Answer (never marked Client-Confirmed)
      const patchRes = await briefPatch(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}`, 'PATCH', {
          itemEdit: { itemId: design.id, value: 'Minimal and clean', asAssumption: true },
        }),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(patchRes.status).toBe(200);
      const patched = await patchRes.json();
      const updatedDesign = patched.items.find((i: { id: string }) => i.id === design.id);
      expect(updatedDesign.confirmationState).toBe('FREELANCER_ASSUMPTION');
      expect(updatedDesign.tier).toBe('UNCLEAR');
      expect(updatedDesign.provenance.source).toBe('Freelancer Draft');

      // 3. Adaptive Follow-Up
      const fuRes = await followUpsPost(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/followups`, 'POST', {
          itemId: design.id,
          answer: 'Minimal and clean',
        }),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(fuRes.status).toBe(200);
      const fu = await fuRes.json();
      expect(fu.addedCount).toBeGreaterThanOrEqual(1);

      // 4. Clarity Link -> Client Confirmation
      const linkRes = await clarityLinkPost(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/clarity-link`, 'POST'),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(linkRes.status).toBe(201);
      const link = await linkRes.json();
      expect(link.createdAt).toBeTruthy();

      const submitRes = await claritySubmitPost(
        jsonReq(`http://localhost:3000/api/clarity/${link.token}/submit`, 'POST', {
          answers: [{ itemId: design.id, value: 'Minimal and clean editorial', isCustom: true }],
        }),
        { params: Promise.resolve({ token: link.token }) }
      );
      expect(submitRes.status).toBe(200);

      // 5. Lock Baseline & Verify 409 Enforcement
      const lockRes = await lockPost(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/lock`, 'POST'),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(lockRes.status).toBe(200);

      const blockedPatch = await briefPatch(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}`, 'PATCH', { title: 'Blocked edit' }),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(blockedPatch.status).toBe(409);

      const blockedLink = await clarityLinkPost(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/clarity-link`, 'POST'),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(blockedLink.status).toBe(409);

      // 6. ScopeGuard Check & Persistence
      const guardRes = await scopeCheckPost(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/scope-check`, 'POST', {
          newMessage: 'Also add an online pastry subscription portal with Stripe billing.',
        }),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(guardRes.status).toBe(200);

      const checksRes = await scopeChecksGet(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}/scope-checks`, 'GET'),
        { params: Promise.resolve({ id: brief.id }) }
      );
      expect(checksRes.status).toBe(200);
      const checksData = await checksRes.json();
      expect(checksData.scopeChecks.length).toBe(1);

      // 7. Verify Append-Only History Events
      const getRes = await briefGet(
        jsonReq(`http://localhost:3000/api/briefs/${brief.id}`, 'GET'),
        { params: Promise.resolve({ id: brief.id }) }
      );
      const finalBrief = await getRes.json();
      expect(finalBrief.events.length).toBeGreaterThanOrEqual(5);
      expect(finalBrief.events.some((e: { kind: string }) => e.kind === 'ASSUMPTION')).toBe(true);
      expect(finalBrief.events.some((e: { kind: string }) => e.kind === 'CLIENT_ANSWER')).toBe(true);
      expect(finalBrief.events.some((e: { kind: string }) => e.kind === 'LOCK')).toBe(true);
      expect(finalBrief.events.some((e: { kind: string }) => e.kind === 'SCOPE_CHECK')).toBe(true);
    } finally {
      await briefDelete(jsonReq(`http://localhost:3000/api/briefs/${brief.id}`, 'DELETE'), {
        params: Promise.resolve({ id: brief.id }),
      });
    }
  });
});
