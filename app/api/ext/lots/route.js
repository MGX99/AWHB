import { kv } from '@vercel/kv';
import { audit } from '../../../../lib/audit.js';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireExtUser } from '../_util/auth.js';
import { corsOptions, withCors } from '../_util/cors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req){
  return corsOptions(req);
}

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const LOTS_LIST_KEY = (email) => `awad:ext:lots:${String(email || '').toLowerCase()}`;

// Keep last N checked lots per user
const MAX_LOTS = 2000;

function safeIso(ts){
  if(!ts) return new Date().toISOString();
  const d = new Date(ts);
  if(Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

function normalizeLot(lot){
  if(lot === null || lot === undefined) return '';
  return String(lot).trim();
}

export async function POST(req){
  try{
    const auth = await requireExtUser(req);
    if(auth.error) return withCors(req, auth.error);
    const email = auth.email;

    const user = await kv.get(USER_KEY(email));
    if(!user) return withCors(req, NextResponse.json({ error:'User not found' }, { status:404 }));
    if(user.active === false) return withCors(req, NextResponse.json({ error:'Account disabled' }, { status:403 }));

    const body = await req.json().catch(()=> ({}));
    const url = String(body.url || '').trim();
    const site = String(body.site || body.auction || '').trim().toLowerCase(); // "copart"/"iaai"
    const lotNumber = normalizeLot(body.lotNumber || body.lot || body.lot_id);
    const checkedAt = safeIso(body.checkedAt || body.ts || body.timestamp);

    if(!url) return withCors(req, NextResponse.json({ error:'Missing url' }, { status:400 }));

    const item = {
      id: crypto.randomUUID(),
      email,
      site: site || null,
      lotNumber: lotNumber || null,
      url,
      checkedAt,
      receivedAt: new Date().toISOString(),
    };

    // Push to list and trim
    await kv.lpush(LOTS_LIST_KEY(email), JSON.stringify(item));
    await kv.ltrim(LOTS_LIST_KEY(email), 0, MAX_LOTS - 1);

    
    // Audit log (Activity)
    await audit({
      type: 'check_lot',
      actor: email,
      target: item.lotNumber || item.url || '',
      details: { site: item.site || '', lotNumber: item.lotNumber || '', url: item.url }
    });
return withCors(req, NextResponse.json({ ok:true, item }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message||e) }, { status:500 }));
  }
}

export async function GET(req){
  try{
    const auth = await requireExtUser(req);
    if(auth.error) return withCors(req, auth.error);
    const email = auth.email;

    const { searchParams } = new URL(req.url);
    const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit') || 50)));
    const items = await kv.lrange(LOTS_LIST_KEY(email), 0, limit - 1);
    const parsed = (items || []).map(x=>{
      try{ return JSON.parse(x); }catch{ return null; }
    }).filter(Boolean);

    return withCors(req, NextResponse.json({ ok:true, items: parsed }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message||e) }, { status:500 }));
  }
}
