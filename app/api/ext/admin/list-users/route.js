import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const USERS_SET = 'awad:ext:users';
const LAST_SEEN_KEY = (email) => `awad:ext:lastSeen:${String(email || '').toLowerCase()}`;
const LOTS_LIST_KEY = (email) => `awad:ext:lots:${String(email || '').toLowerCase()}`;
const REVIEW_LIST_KEY = (email) => `awad:ext:review:${String(email || '').toLowerCase()}`;
const SESSION_VER_KEY = (email)=> `awad:ext:sessionVersion:${String(email || '').toLowerCase()}`;
const LAST_LOGIN_KEY = (email)=> `awad:ext:lastLoginAt:${String(email || '').toLowerCase()}`;

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export async function GET(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const emails = await kv.smembers(USERS_SET);
    const now = Date.now();

    const users = await Promise.all((emails || []).map(async (em)=>{
      const [u, lastSeen, sessionVersion, lastLoginAt, lotsLen, reviewLen] = await Promise.all([
        kv.get(USER_KEY(em)),
        kv.get(LAST_SEEN_KEY(em)),
        kv.get(SESSION_VER_KEY(em)).catch(()=>1),
        kv.get(LAST_LOGIN_KEY(em)).catch(()=>0),
        kv.llen(LOTS_LIST_KEY(em)).catch(()=>0),
        kv.llen(REVIEW_LIST_KEY(em)).catch(()=>0),
      ]);

      const lastSeenNum = typeof lastSeen === 'number' ? lastSeen : (lastSeen ? Number(lastSeen) : null);
      const online = !!(lastSeenNum && (now - lastSeenNum) <= 5*60*1000);

      const lotsCount = Number(lotsLen || 0);
      const reviewCount = Number(reviewLen || 0);

      return (u?.email) ? { 
        email: u.email,
        name: u.name || u.email, 
        createdAt: u.createdAt || null, 
        active: u.active !== false,
        lastSeen: lastSeenNum,
        status: online ? 'ONLINE' : 'OFFLINE',
        // Requested mapping:
        // - CARS column shows number of checks (lots list)
        // - LOTS column shows number of sent reviews
        carsLen: lotsCount,
        lotsLen: reviewCount,
        sessionVersion: Number(sessionVersion || 1),
        lastLoginAt: Number(lastLoginAt || 0)
      } : null;
    }));

    const list = users.filter(Boolean);
    list.sort((a,b)=>String(a.email).localeCompare(String(b.email)));

    return NextResponse.json(
      { ok:true, users:list },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500, headers: { 'Cache-Control': 'no-store' } });
  }
}
