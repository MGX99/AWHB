import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { kv } from '@vercel/kv';

const SESSION_VER_KEY = (email)=> `awad:ext:sessionVersion:${String(email||'').toLowerCase()}`;

function b64urlToBuf(s){
  s = s.replace(/-/g,'+').replace(/_/g,'/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}

function verifyHS256(token, secret){
  const parts = String(token||'').split('.');
  if(parts.length !== 3) return null;
  const [h,p,sig] = parts;
  const data = `${h}.${p}`;
  const expected = crypto.createHmac('sha256', secret).update(data).digest();
  const actual = b64urlToBuf(sig);
  if(expected.length !== actual.length) return null;
  if(!crypto.timingSafeEqual(expected, actual)) return null;
  let payload;
  try{ payload = JSON.parse(b64urlToBuf(p).toString('utf8')); }catch{ return null; }
  const now = Math.floor(Date.now()/1000);
  if(payload?.exp && now > payload.exp) return null;
  return payload;
}

/**
 * Verify Bearer token from request and return { email, payload }.
 * On failure returns NextResponse (already).
 */
export async function requireExtUser(req){
  const auth = req.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  const token = m ? m[1] : '';
  const secret = process.env.EXT_JWT_SECRET;
  if(!secret) return { error: NextResponse.json({ error:'Server misconfigured: EXT_JWT_SECRET missing' }, { status:500 }) };

  const payload = verifyHS256(token, secret);
  const email = payload?.email ? String(payload.email).toLowerCase() : '';
  if(!email) return { error: NextResponse.json({ error:'Unauthorized' }, { status:401 }) };

  // Remote session revocation (admin can revoke a user's token without changing password)
  // Compare token sessionVersion (sv) with current sessionVersion in KV.
  try{
    const curSv = Number(await kv.get(SESSION_VER_KEY(email)) || 1);
    const tokSv = Number(payload?.sv || 1);
    if(curSv !== tokSv){
      return { error: NextResponse.json({ error:'SESSION_EXPIRED' }, { status:401 }) };
    }
  }catch(e){}

  return { email, payload };
}

export function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export function jsonOk(data){
  return NextResponse.json({ ok:true, ...data });
}
