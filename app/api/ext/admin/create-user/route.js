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
const USERS_SET = 'awad:ext:users';

function base64url(buf){
  return Buffer.from(buf).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}

function hashPassword(password, salt){
  const key = crypto.scryptSync(password, salt, 32);
  return base64url(key);
}

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const { name, email, password } = await req.json();
    const em = String(email||'').trim().toLowerCase();
    const nm = String(name||'').trim();
    const pw = String(password||'').trim();
    if(!em || !pw) return NextResponse.json({ error:'Missing email/password' }, { status:400 });

    const exists = await kv.get(USER_KEY(em));
    if(exists) return NextResponse.json({ error:'User already exists' }, { status:409 });

    const salt = base64url(crypto.randomBytes(16));
    const passwordHash = hashPassword(pw, salt);

    const value = { email: em, name: nm || em, salt, passwordHash, createdAt: Date.now(), active: true };
    await kv.set(USER_KEY(em), value);
    await kv.sadd(USERS_SET, em);

    await logEvent({
      type: 'create_user',
      actor: 'admin',
      target: em,
      details: { name: value.name }
    });

    return NextResponse.json({ ok:true, email: em });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500 });
  }
}
