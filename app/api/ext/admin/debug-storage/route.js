import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../_util/auth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LOTS_LIST_KEY = (email) => `awad:ext:lots:${String(email || '').toLowerCase()}`;
const REVIEW_LIST_KEY = (email) => `awad:ext:review:${String(email || '').toLowerCase()}`;

export async function GET(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403, headers:{'Cache-Control':'no-store'} });
    const { searchParams } = new URL(req.url);
    const email = String(searchParams.get('email') || '').toLowerCase();
    if(!email) return NextResponse.json({ error:'Missing email' }, { status:400, headers:{'Cache-Control':'no-store'} });

    const lotsKey = LOTS_LIST_KEY(email);
    const reviewKey = REVIEW_LIST_KEY(email);
    const [lotsLen, reviewLen] = await Promise.all([
      kv.llen(lotsKey),
      kv.llen(reviewKey),
    ]);

    return NextResponse.json({ ok:true, email, lotsKey, lotsLen, reviewKey, reviewLen }, { headers:{'Cache-Control':'no-store'} });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers:{'Cache-Control':'no-store'} });
  }
}
