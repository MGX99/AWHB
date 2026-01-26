import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { corsOptions, withCors } from '../_util/cors.js';
import crypto from 'crypto';

export const runtime = 'nodejs';

export async function OPTIONS(req){
  return corsOptions(req);
}

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const LAST_SEEN_KEY = (email) => `awad:ext:lastSeen:${String(email||'').toLowerCase()}`;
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

export async function GET(req){
  try{
    const auth = req.headers.get('authorization') || '';
    const m = auth.match(/^Bearer\s+(.+)$/i);
    const token = m ? m[1] : '';
    const secret = process.env.EXT_JWT_SECRET;
    if(!secret) return withCors(req, NextResponse.json({ error:'Server misconfigured: EXT_JWT_SECRET missing' }, { status:500 }));

    const payload = verifyHS256(token, secret);
    const email = payload?.email ? String(payload.email).toLowerCase() : '';
    if(!email) return withCors(req, NextResponse.json({ error:'Unauthorized' }, { status:401 }));

    // Remote session revocation check
    try{
      const curSv = Number(await kv.get(SESSION_VER_KEY(email)) || 1);
      const tokSv = Number(payload?.sv || 1);
      if(curSv !== tokSv){
        return withCors(req, NextResponse.json({ error:'SESSION_EXPIRED' }, { status:401 }));
      }
    }catch(e){}

    const user = await kv.get(USER_KEY(email));
    if(!user) return withCors(req, NextResponse.json({ error:'User not found' }, { status:404 }));
    if(user.active === false) return withCors(req, NextResponse.json({ error:'Account disabled' }, { status:403 }));

    const lastSeen = Number(await kv.get(LAST_SEEN_KEY(email)) || 0);

    return withCors(req, NextResponse.json({
      ok:true,
      profile: {
        email: user.email,
        name: user.name || user.email,
        active: user.active !== false,
        createdAt: user.createdAt || null,
        lastSeen: lastSeen || null
      }
    }));
  }catch(e){
    return withCors(req, NextResponse.json({ error:String(e?.message||e) }, { status:500 }));
  }
}
