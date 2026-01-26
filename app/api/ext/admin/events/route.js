import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../_util/auth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const EXT_EVENTS_KEY = 'awad:ext:events';
const LEGACY_EVENTS_KEY = 'awad:events';

function decodeItem(x){
  // @vercel/kv may return strings or already-decoded JSON.
  if(x == null) return null;
  if(typeof x === 'object') return x;
  if(typeof x !== 'string') return null;
  try{ return JSON.parse(x); }catch{ return null; }
}

export async function GET(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const { searchParams } = new URL(req.url);
    const limit = Math.max(1, Math.min(500, Number(searchParams.get('limit') || 200)));
    const start = Math.max(0, Number(searchParams.get('start') || 0));
    const items = await kv.lrange(EXT_EVENTS_KEY, start, start + limit - 1);
    let parsed = (items || []).map(decodeItem).filter(Boolean);

    // Backward compatibility: if new key is empty, fall back to legacy key.
    if(!parsed.length){
      const legacy = await kv.lrange(LEGACY_EVENTS_KEY, start, start + limit - 1);
      parsed = (legacy || []).map(decodeItem).filter(Boolean);
    }

    const nextStart = parsed.length >= limit ? (start + limit) : null;

    return NextResponse.json({ ok:true, items: parsed, nextStart }, { headers: { 'Cache-Control': 'no-store' } });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers: { 'Cache-Control': 'no-store' } });
  }
}


export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const body = await req.json().catch(()=>({}));
    const item = {
      type: String(body?.type || 'test_event'),
      actor: String(body?.actor || 'admin'),
      target: String(body?.target || ''),
      details: body?.details ?? null,
      at: Date.now(),
    };
    await kv.lpush(EXT_EVENTS_KEY, JSON.stringify(item));
    await kv.ltrim(EXT_EVENTS_KEY, 0, 1999);
    await kv.lpush(LEGACY_EVENTS_KEY, JSON.stringify(item));
    await kv.ltrim(LEGACY_EVENTS_KEY, 0, 1999);
    return NextResponse.json({ ok:true, item }, { headers: { 'Cache-Control': 'no-store' } });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers: { 'Cache-Control': 'no-store' } });
  }
}
