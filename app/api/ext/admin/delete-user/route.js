import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

export const runtime = 'nodejs';

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const USERS_SET = 'awad:ext:users';

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const { email } = await req.json().catch(()=>({}));
    const em = String(email||'').trim().toLowerCase();
    if(!em) return NextResponse.json({ error:'Missing email' }, { status:400 });

    await kv.del(USER_KEY(em));
    await kv.srem(USERS_SET, em);

    await logEvent({
      type: 'delete_user',
      actor: 'admin',
      target: em,
      details: { by: 'admin' }
    });

    return NextResponse.json({ ok:true, email: em });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500 });
  }
}
