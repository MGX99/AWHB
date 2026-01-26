import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../_util/auth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const LAST_SEEN_KEY = (email) => `awad:ext:lastSeen:${String(email || '').toLowerCase()}`;

export async function GET(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const { searchParams } = new URL(req.url);
    const email = String(searchParams.get('email') || '').toLowerCase();
    if(!email) return NextResponse.json({ error:'Missing email' }, { status:400 });

    const user = await kv.get(USER_KEY(email));
    if(!user?.email) return NextResponse.json({ error:'User not found' }, { status:404 });

    const now = Date.now();
    const lastSeen = await kv.get(LAST_SEEN_KEY(email));
    const lastSeenNum = typeof lastSeen === 'number' ? lastSeen : (lastSeen ? Number(lastSeen) : null);
    const online = !!(lastSeenNum && (now - lastSeenNum) <= 5*60*1000);

    return NextResponse.json({ ok:true, user: {
      email: user.email,
      name: user.name || user.email,
      createdAt: user.createdAt || null,
      active: user.active !== false,
      lastSeen: lastSeenNum,
      status: online ? 'ONLINE' : 'OFFLINE'
    }}, { headers: { 'Cache-Control': 'no-store' } });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers: { 'Cache-Control': 'no-store' } });
  }
}
