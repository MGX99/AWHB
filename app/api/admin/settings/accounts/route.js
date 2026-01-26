import crypto from 'crypto';
import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../../ext/_util/auth';

const KEY = 'awad:settings:accounts';

function getSecret(){
  const s = process.env.ACCOUNTS_SECRET || process.env.EXT_JWT_SECRET;
  return s && String(s).length >= 16 ? String(s) : null;
}

function deriveKey(secret){
  // stable 32-byte key
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptJson(secret, obj){
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const pt = Buffer.from(JSON.stringify(obj || {}), 'utf8');
  const ct = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from('v1:'), iv, tag, ct]).toString('base64');
}

function decryptJson(secret, b64){
  try{
    const buf = Buffer.from(String(b64 || ''), 'base64');
    const prefix = buf.subarray(0, 3).toString('utf8');
    if (prefix !== 'v1:') return null;
    const iv = buf.subarray(3, 15);
    const tag = buf.subarray(15, 31);
    const ct = buf.subarray(31);
    const key = deriveKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
    return JSON.parse(pt.toString('utf8'));
  }catch(e){
    return null;
  }
}

function sanitizeUser(s){
  const out = {
    username: String(s?.username || '').trim(),
    // password is stored encrypted (optional)
    encPassword: typeof s?.encPassword === 'string' ? s.encPassword : '',
  };
  return out;
}

function safeResponse(raw){
  const copart = sanitizeUser(raw?.copart);
  const iaai = sanitizeUser(raw?.iaai);
  return {
    copart: { username: copart.username, hasPassword: !!copart.encPassword },
    iaai: { username: iaai.username, hasPassword: !!iaai.encPassword },
  };
}

export async function GET(req){
  if (!isAdmin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const raw = (await kv.get(KEY)) || {};
  return NextResponse.json({ ok: true, settings: safeResponse(raw) });
}

export async function POST(req){
  if (!isAdmin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const secret = getSecret();
  if (!secret) return NextResponse.json({ error: 'Server misconfigured: ACCOUNTS_SECRET missing' }, { status: 500 });

  const body = await req.json().catch(() => ({}));
  const prev = (await kv.get(KEY)) || {};

  const next = {
    copart: sanitizeUser(prev?.copart),
    iaai: sanitizeUser(prev?.iaai),
  };

  const upCopartUser = String(body?.copart?.username || '').trim();
  const upCopartPass = String(body?.copart?.password || '');
  const upIaaiUser = String(body?.iaai?.username || '').trim();
  const upIaaiPass = String(body?.iaai?.password || '');

  if (upCopartUser !== '') next.copart.username = upCopartUser;
  if (upIaaiUser !== '') next.iaai.username = upIaaiUser;

  // password rules:
  // - if password is empty string: keep existing
  // - if password is non-empty: overwrite
  // - if password is exactly '__CLEAR__': clear
  if (upCopartPass === '__CLEAR__') next.copart.encPassword = '';
  else if (upCopartPass) next.copart.encPassword = encryptJson(secret, { p: upCopartPass });

  if (upIaaiPass === '__CLEAR__') next.iaai.encPassword = '';
  else if (upIaaiPass) next.iaai.encPassword = encryptJson(secret, { p: upIaaiPass });

  await kv.set(KEY, next);
  return NextResponse.json({ ok: true, settings: safeResponse(next) });
}
