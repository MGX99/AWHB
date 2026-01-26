import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { requireExtUser, isAdmin } from '../_util/auth.js';
import { corsOptions, withCors } from '../_util/cors.js';
import { audit } from '../../../../lib/audit.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req){
  return corsOptions(req);
}

const BIDS_LIST_KEY = (email) => `awad:ext:bids:${String(email || '').toLowerCase()}`;

function decodeItem(x){
  if(x == null) return null;
  if(typeof x === 'object') return x;
  if(typeof x !== 'string') return null;
  try{ return JSON.parse(x); }catch{ return null; }
}

function toNum(x){
  if(x === null || x === undefined) return null;
  const s = String(x).replace(/[^0-9.]/g, '');
  if(!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function asText(x){
  if(x === null || x === undefined) return '';
  return String(x);
}

// POST: Extension logs a bid event (Current + Max) on "Bid now".
export async function POST(req){
  try{
    const auth = await requireExtUser(req);
    if(auth.error) return withCors(req, auth.error);
    const email = auth.email;

    const body = await req.json().catch(()=> ({}));

    const item = {
      ts: Date.now(),
      email,
      site: asText(body.site || body.auction || ''),
      lotId: asText(body.lotId || body.lotNumber || body.lot || body.lot_id || ''),
      title: asText(body.title || ''),
      url: asText(body.url || ''),
      currentBid: toNum(body.currentBid),
      maxBid: toNum(body.maxBid),
    };

    const hasTarget = !!(item.lotId || item.url);
    const hasValue = item.currentBid !== null || item.maxBid !== null;
    if(!hasTarget || !hasValue){
      return withCors(req, NextResponse.json({ error:'Invalid bid payload' }, { status:400 }));
    }

    // Newest first
    await kv.lpush(BIDS_LIST_KEY(email), JSON.stringify(item));
    await kv.ltrim(BIDS_LIST_KEY(email), 0, 199);

    // Activity log (best-effort)
    await audit({
      type: 'bid_sent',
      actor: email,
      target: item.lotId || item.url || '',
      details: {
        site: item.site || '',
        lotId: item.lotId || '',
        title: item.title || '',
        currentBid: item.currentBid,
        maxBid: item.maxBid,
        url: item.url || '',
      }
    });

    return withCors(req, NextResponse.json({ ok:true, stored:true }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message || e) }, { status:500 }));
  }
}

// GET:
// - Admin: /api/ext/bids?email=user@example.com
// - Extension user: /api/ext/bids (Bearer token) -> own list
export async function GET(req){
  try{
    const { searchParams } = new URL(req.url);
    const qEmail = String(searchParams.get('email') || '').trim().toLowerCase();

    let email = '';
    if(qEmail){
      if(!isAdmin(req)) return withCors(req, NextResponse.json({ error:'Forbidden' }, { status:403 }));
      email = qEmail;
    }else{
      const auth = await requireExtUser(req);
      if(auth.error) return withCors(req, auth.error);
      email = auth.email;
    }

    const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit') || 100)));
    const items = await kv.lrange(BIDS_LIST_KEY(email), 0, limit - 1);
    const parsed = (items || []).map(decodeItem).filter(Boolean);
    return withCors(req, NextResponse.json({ ok:true, email, items: parsed }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message || e) }, { status:500 }));
  }
}
