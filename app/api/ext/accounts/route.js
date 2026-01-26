import crypto from 'crypto';
import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { requireExtUser } from '../_util/auth';

const KEY = 'awad:settings:accounts';

function getSecret(){
  const s = process.env.ACCOUNTS_SECRET || process.env.EXT_JWT_SECRET;
  return s && String(s).length >= 16 ? String(s) : null;
}

function deriveKey(secret){
  return crypto.createHash('sha256').update(secret).digest();
}

function decryptPassword(secret, enc){
  try{
    const buf = Buffer.from(String(enc || ''), 'base64');
    const prefix = buf.subarray(0, 3).toString('utf8');
    if (prefix !== 'v1:') return '';
    const iv = buf.subarray(3, 15);
    const tag = buf.subarray(15, 31);
    const ct = buf.subarray(31);
    const key = deriveKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
    const obj = JSON.parse(pt.toString('utf8'));
    return String(obj?.p || '');
  }catch(e){
    return '';
  }
}

export async function GET(req){
  const auth = await requireExtUser(req);
  if (auth?.error) return auth.error;

  const secret = getSecret();
  if (!secret) return NextResponse.json({ error: 'Server misconfigured: ACCOUNTS_SECRET missing' }, { status: 500 });

  const raw = (await kv.get(KEY)) || {};
  const copart = raw?.copart || {};
  const iaai = raw?.iaai || {};

  return NextResponse.json({
    ok: true,
    copart: {
      username: String(copart?.username || ''),
      password: decryptPassword(secret, copart?.encPassword || '')
    },
    iaai: {
      username: String(iaai?.username || ''),
      password: decryptPassword(secret, iaai?.encPassword || '')
    }
  });
}
