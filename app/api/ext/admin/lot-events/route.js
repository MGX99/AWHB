import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../_util/auth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const EXT_EVENTS_KEY = 'awad:ext:events';
const LEGACY_EVENTS_KEY = 'awad:events';

function decodeItem(x){
  if(x == null) return null;
  if(typeof x === 'object') return x;
  if(typeof x !== 'string') return null;
  try{ return JSON.parse(x); }catch{ return null; }
}

function matchesLot(it, lot){
  if(!it) return false;
  const l = String(lot || '').trim();
  if(!l) return false;
  // Fast checks
  const direct = [it.lotId, it.lot, it.target, it.id].map(v=>String(v??'')).join(' ');
  if(direct.includes(l)) return true;
  // Deep check (best-effort)
  try{
    const blob = JSON.stringify(it);
    return blob.includes(l);
  }catch{
    return false;
  }
}

export async function GET(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const { searchParams } = new URL(req.url);
    const lotId = String(searchParams.get('lotId') || '').trim();
    if(!lotId) return NextResponse.json({ error:'Missing lotId' }, { status:400 });
    const limit = Math.max(1, Math.min(5000, Number(searchParams.get('limit') || 2000)));

    // Pull more than limit because we will filter.
    const scan = Math.min(8000, Math.max(limit * 4, 2000));
    const items = await kv.lrange(EXT_EVENTS_KEY, 0, scan - 1);
    let parsed = (items || []).map(decodeItem).filter(Boolean);
    if(!parsed.length){
      const legacy = await kv.lrange(LEGACY_EVENTS_KEY, 0, scan - 1);
      parsed = (legacy || []).map(decodeItem).filter(Boolean);
    }
    const filtered = parsed.filter(it => matchesLot(it, lotId)).slice(0, limit);
    return NextResponse.json({ ok:true, lotId, items: filtered }, { headers: { 'Cache-Control': 'no-store' } });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers: { 'Cache-Control': 'no-store' } });
  }
}
