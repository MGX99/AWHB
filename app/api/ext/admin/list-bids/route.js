import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../_util/auth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const BIDS_LIST_KEY = (email) => `awad:ext:bids:${String(email || '').toLowerCase()}`;

function decodeItem(x) {
  if (x == null) return null;
  if (typeof x === 'object') return x;
  if (typeof x !== 'string') return null;
  try {
    return JSON.parse(x);
  } catch {
    return null;
  }
}

export async function GET(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }

    const { searchParams } = new URL(req.url);
    const email = String(searchParams.get('email') || '').toLowerCase();
    if (!email) {
      return NextResponse.json({ error: 'Missing email' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }

    // Pagination: lrange is inclusive. We store newest-first (LPUSH), so offset=0 returns the newest.
    const limit = Math.max(1, Math.min(1000, Number(searchParams.get('limit') || 200)));
    const offset = Math.max(0, Number(searchParams.get('offset') || 0));

    const start = offset;
    const end = offset + limit - 1;

    const [items, total] = await Promise.all([
      kv.lrange(BIDS_LIST_KEY(email), start, end),
      kv.llen(BIDS_LIST_KEY(email))
    ]);

    const parsed = (items || []).map(decodeItem).filter(Boolean);
    const nextOffset = offset + parsed.length;
    const hasMore = nextOffset < Number(total || 0);

    return NextResponse.json(
      { ok: true, items: parsed, total: Number(total || 0), nextOffset, hasMore },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
