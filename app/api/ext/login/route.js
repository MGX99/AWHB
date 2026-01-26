import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { corsOptions, withCors } from '../_util/cors.js';
import crypto from 'crypto';

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

export const runtime = 'nodejs';

export async function OPTIONS(req){
  return corsOptions(req);
}

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const FORCE_LOGOUT_KEY = (email) => `awad:ext:forceLogout:${String(email || '').toLowerCase()}`;
const SESSION_VER_KEY = (email) => `awad:ext:sessionVersion:${String(email || '').toLowerCase()}`;
const LAST_LOGIN_KEY = (email) => `awad:ext:lastLoginAt:${String(email || '').toLowerCase()}`;

function base64url(buf){
  return Buffer.from(buf).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function signHS256(payload, secret){
  const header = { alg:'HS256', typ:'JWT' };
  const h = base64url(JSON.stringify(header));
  const p = base64url(JSON.stringify(payload));
  const data = `${h}.${p}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest();
  return `${data}.${base64url(sig)}`;
}

function hashPassword(password, salt){
  const key = crypto.scryptSync(password, salt, 32);
  return base64url(key);
}

export async function POST(req){
  try{
    const { email, password } = await req.json();
    if(!email || !password) return withCors(req, NextResponse.json({ error:'Missing email/password' }, { status:400 }));

    const em = String(email).trim().toLowerCase();
    const user = await kv.get(USER_KEY(em));
    if(!user?.email || !user?.passwordHash || !user?.salt) return withCors(req, NextResponse.json({ error:'Invalid credentials' }, { status:401 }));
    if(user.active === false) return withCors(req, NextResponse.json({ error:'User disabled' }, { status:403 }));

    const cand = hashPassword(String(password), String(user.salt));
    if(cand !== user.passwordHash) return withCors(req, NextResponse.json({ error:'Invalid credentials' }, { status:401 }));

    const secret = process.env.EXT_JWT_SECRET;
    if(!secret) return withCors(req, NextResponse.json({ error:'Server misconfigured: EXT_JWT_SECRET missing' }, { status:500 }));

    const now = Math.floor(Date.now()/1000);

    // Session Versioning: token must match current sessionVersion in KV.
    let sv = 1;
    try { sv = Number(await kv.get(SESSION_VER_KEY(em)) || 1) || 1; } catch(e) { sv = 1; }
    const token = signHS256({ email:String(user.email), sv, iat:now, exp: now + 60*60*24*30, t:'ext' }, secret);

    // Record last successful login time (used to clear forced-logout badge in admin UI)
    // Do not block login if KV write fails.
    try { await kv.set(LAST_LOGIN_KEY(em), now); } catch(e) {}

    // Clear forced logout flag (user successfully re-authenticated)
    try{ await kv.del(FORCE_LOGOUT_KEY(em)); }catch(e){}

    // audit success login (do not block)
    await logEvent({ type: 'user_login', actor: em, target: 'extension', details: { ok: true } });

    // Mark last successful login time for UI (used to clear FORCED LOGOUT badge automatically).
    try{ await kv.set(LAST_LOGIN_KEY(em), now); }catch(e){}

    return withCors(req, NextResponse.json({ ok:true, token }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message||e) }, { status:500 }));
  }
}
