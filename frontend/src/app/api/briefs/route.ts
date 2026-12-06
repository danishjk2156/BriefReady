import { NextResponse } from 'next/server';
import { listRecentBriefs } from '@/lib/server/store';

export async function GET() {
  const briefs = listRecentBriefs();
  return NextResponse.json({ briefs });
}
