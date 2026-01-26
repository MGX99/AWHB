import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const FORCE_LOGOUT_KEY = (email)=> `awad:ext:forceLogout:${String(email||'').toLowerCase()}`;
const SESSION_VER_KEY = (email)=> `awad:ext:sessionVersion:${String(email||'').toLowerCase()}`;

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

// POST { email }
// Increments sessionVersion. Any token with an older sessionVersion becomes invalid.
export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const body = await req.json().catch(()=> ({}));
    const email = String(body?.email || '').trim().toLowerCase();
    if(!email) return NextResponse.json({ error:'Missing email' }, { status:400 });

    const cur = Number(await kv.get(SESSION_VER_KEY(email)).catch(()=>1) || 1);
    const next = (cur || 1) + 1;
    await kv.set(SESSION_VER_KEY(email), next);
    await kv.set(FORCE_LOGOUT_KEY(email), Date.now());

    await logEvent({ type:'force_logout', actor:'admin', target: email, details: { sessionVersion: next } });

    return NextResponse.json({ ok:true, email, sessionVersion: next });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500 });
  }
}
