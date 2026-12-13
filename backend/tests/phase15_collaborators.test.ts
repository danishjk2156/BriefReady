import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createStubRunner(): StreamingTextRunner {
  return {
    async generateText() {
      return '{}';
    },
    async *streamText() {
      yield '{}';
    }
  };
}

describe('Phase 15: Collaborators List, Idempotent Join & Owner-Only Removal', () => {
  it('lists owner first + editors with accurate canManage flags, supports idempotent join, enforces owner-only delete, and revokes access on removal', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });

    // Guest-only project returns isGuestProject: true
    const guestAgent = request.agent(app);
    const guestProj = await guestAgent.post('/api/projects').send({ title: 'Guest Only' });
    expect(guestProj.status).toBe(201);
    const guestCollabs = await guestAgent.get(`/api/projects/${guestProj.body.id}/collaborators`);
    expect(guestCollabs.status).toBe(200);
    expect(guestCollabs.body).toEqual({
      collaborators: [],
      canManage: false,
      isGuestProject: true
    });

    // Owner registers and creates a project
    const ownerRes = await request(app).post('/api/auth/register').send({
      name: 'Danish',
      email: 'danish-owner@briefready.test',
      password: 'password123'
    });
    expect(ownerRes.status).toBe(201);
    const ownerAuth = ownerRes.headers['x-briefready-auth'] as string;
    const ownerId = ownerRes.body.user.id as string;

    const createRes = await request(app)
      .post('/api/projects')
      .set('X-BriefReady-Auth', ownerAuth)
      .send({ title: 'Team Scope' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;

    const invRes = await request(app)
      .post(`/api/projects/${projectId}/collaborators/invite`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(invRes.status).toBe(201);
    const token = invRes.body.token as string;

    // Editor registers and joins
    const editorRes = await request(app).post('/api/auth/register').send({
      name: 'Mubashir',
      email: 'mubashir-editor@briefready.test',
      password: 'password123'
    });
    expect(editorRes.status).toBe(201);
    const editorAuth = editorRes.headers['x-briefready-auth'] as string;
    const editorId = editorRes.body.user.id as string;

    const join1 = await request(app)
      .post(`/api/projects/join/${token}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(join1.status).toBe(200);
    expect(join1.body.projectId).toBe(projectId);

    // Duplicate join is idempotent (200, no duplicate rows)
    const join2 = await request(app)
      .post(`/api/projects/join/${token}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(join2.status).toBe(200);
    expect(join2.body.projectId).toBe(projectId);

    // Owner sees [Owner, Editor] with canManage: true
    const ownerList = await request(app)
      .get(`/api/projects/${projectId}/collaborators`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body.canManage).toBe(true);
    expect(ownerList.body.isGuestProject).toBe(false);
    expect(ownerList.body.collaborators).toHaveLength(2);
    expect(ownerList.body.collaborators[0]).toMatchObject({
      userId: ownerId,
      name: 'Danish',
      role: 'owner'
    });
    expect(ownerList.body.collaborators[1]).toMatchObject({
      userId: editorId,
      name: 'Mubashir',
      role: 'editor'
    });

    // Editor sees same list with canManage: false
    const editorList = await request(app)
      .get(`/api/projects/${projectId}/collaborators`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(editorList.status).toBe(200);
    expect(editorList.body.canManage).toBe(false);
    expect(editorList.body.collaborators).toHaveLength(2);

    // Non-owner editor gets 403 trying to remove anyone
    const editorDeleteAttempt = await request(app)
      .delete(`/api/projects/${projectId}/collaborators/${ownerId}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(editorDeleteAttempt.status).toBe(403);

    // Owner cannot remove themselves
    const selfDeleteAttempt = await request(app)
      .delete(`/api/projects/${projectId}/collaborators/${ownerId}`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(selfDeleteAttempt.status).toBe(400);

    // Owner removes editor -> 204 and editor immediately gets 403 on read & patch
    const removeRes = await request(app)
      .delete(`/api/projects/${projectId}/collaborators/${editorId}`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(removeRes.status).toBe(204);

    const blockedRead = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(blockedRead.status).toBe(403);

    const blockedPatch = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', editorAuth)
      .send({ title: 'Should Fail' });
    expect(blockedPatch.status).toBe(403);
  });
});
