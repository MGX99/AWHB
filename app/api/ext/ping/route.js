import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { corsOptions, withCors } from '../_util/cors.js';
import crypto from 'crypto';

function b64urlDecode(str){
  str = str.replace(/-/g,'+').replace(/_/g,'/');
  const pad = str.length % 4; if(pad) str += '='.repeat(4-pad);
  return Buffer.from(str,'base64').toString('utf8');
}
function b64urlEncode(buf){
  return Buffer.from(buf).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function verifyToken(token){
  try{
    const parts = String(token||'').split('.');
    if(parts.length !== 3) return null;
    const [h,p,sig] = parts;
    const secret = process.env.EXT_JWT_SECRET || '';
    if(!secret) return null;
    const data = `${h}.${p}`;
    const mac = crypto.createHmac('sha256', secret).update(data).digest();
    const expected = b64urlEncode(mac);
    if(expected !== sig) return null;
    const payload = JSON.parse(b64urlDecode(p));
    if(payload?.exp && Date.now() > payload.exp*1000) return null;
    return payload;
  }catch(e){ return null; }
}

const LAST_SEEN_KEY = (email)=> `awad:ext:lastSeen:${String(email||'').toLowerCase()}`;
const FORCE_LOGOUT_KEY = (email)=> `awad:ext:forceLogout:${String(email||'').toLowerCase()}`;
const SESSION_VER_KEY = (email)=> `awad:ext:sessionVersion:${String(email||'').toLowerCase()}`;

export async function POST(req){
  try{
    const auth = req.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const payload = verifyToken(token);
    const userEmail = payload?.email;
    if(!userEmail) return withCors(req, NextResponse.json({ok:false, error:'unauthorized'}, {status:401}));


    // Force logout flag (set by admin)
    try{
      const forced = await kv.get(FORCE_LOGOUT_KEY(userEmail));
      if(forced){
        return withCors(req, NextResponse.json({ ok:false, error:'FORCED_LOGOUT' }, { status:403 }));
      }
    }catch(e){}

    // Remote session revocation check
    try{
      const curSv = Number(await kv.get(SESSION_VER_KEY(userEmail)) || 1);
      const tokSv = Number(payload?.sv || 1);
      if(curSv !== tokSv){
        return withCors(req, NextResponse.json({ ok:false, error:'SESSION_EXPIRED' }, { status:401 }));
      }
    }catch(e){}

    const now = Date.now();
    await kv.set(LAST_SEEN_KEY(userEmail), now);
    return withCors(req, NextResponse.json({ok:true, lastSeen: now}));
  }catch(e){
    return withCors(req, NextResponse.json({ok:false, error:String(e?.message||e)}, {status:500}));
  }
}

// Allow simple CORS preflight if needed
export async function OPTIONS(){
  return new NextResponse(null, {status:204, headers:{
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type'
  }});
}
