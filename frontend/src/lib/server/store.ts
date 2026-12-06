import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { BriefDetail } from '../../types/brief';

interface StoreData {
  briefs: Record<string, BriefDetail>;
  tokenToBriefId: Record<string, string>;
}

const STORE_FILE = path.join(process.cwd(), '.briefready-store.json');

declare global {
  var __briefReadyStore: StoreData | undefined;
}

function loadStore(): StoreData {
  if (globalThis.__briefReadyStore) {
    return globalThis.__briefReadyStore;
  }

  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoreData;
      if (parsed && typeof parsed === 'object' && parsed.briefs && parsed.tokenToBriefId) {
        globalThis.__briefReadyStore = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to clean memory store
  }

  const initial: StoreData = { briefs: {}, tokenToBriefId: {} };
  globalThis.__briefReadyStore = initial;
  return initial;
}

function persistStore(store: StoreData): void {
  globalThis.__briefReadyStore = store;
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

export function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function saveBrief(brief: BriefDetail): BriefDetail {
  const store = loadStore();
  store.briefs[brief.id] = brief;
  if (brief.activeClarityLink?.token) {
    store.tokenToBriefId[brief.activeClarityLink.token] = brief.id;
  }
  persistStore(store);
  return brief;
}

export function getBriefById(id: string): BriefDetail | null {
  const store = loadStore();
  return store.briefs[id] ?? null;
}

export function getBriefByToken(token: string): BriefDetail | null {
  const store = loadStore();
  const briefId = store.tokenToBriefId[token];
  if (!briefId) return null;
  return store.briefs[briefId] ?? null;
}

export function deleteBriefById(id: string): boolean {
  const store = loadStore();
  const existing = store.briefs[id];
  if (!existing) return false;

  if (existing.activeClarityLink?.token) {
    delete store.tokenToBriefId[existing.activeClarityLink.token];
  }
  delete store.briefs[id];
  persistStore(store);
  return true;
}

export function registerClarityToken(token: string, briefId: string): void {
  const store = loadStore();
  store.tokenToBriefId[token] = briefId;
  persistStore(store);
}

export function listRecentBriefs(): BriefDetail[] {
  const store = loadStore();
  return Object.values(store.briefs).slice(-10).reverse();
}
