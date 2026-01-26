import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import crypto from 'crypto';

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

export const runtime = 'nodejs';

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;

function base64url(buf){
  return Buffer.from(buf).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}

function hashPassword(password, salt){
  const key = crypto.scryptSync(password, salt, 32);
  return base64url(key);
}

function genTempPassword(){
  return base64url(crypto.randomBytes(9));
}

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const { email } = await req.json().catch(()=>({}));
    const em = String(email||'').trim().toLowerCase();
    if(!em) return NextResponse.json({ error:'Missing email' }, { status:400 });

    const u = await kv.get(USER_KEY(em));
    if(!u?.email) return NextResponse.json({ error:'User not found' }, { status:404 });

    const newPassword = genTempPassword();
    const salt = base64url(crypto.randomBytes(16));
    const passwordHash = hashPassword(newPassword, salt);

    const updated = { ...u, salt, passwordHash, passwordResetAt: Date.now() };
    await kv.set(USER_KEY(em), updated);

    await logEvent({
      type: 'reset_password',
      actor: 'admin',
      target: em,
      details: { by: 'admin' }
    });

    return NextResponse.json({ ok:true, email: em, newPassword });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500 });
  }
}
