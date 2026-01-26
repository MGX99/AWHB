import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';
import { isAdmin } from '../../../ext/_util/auth';

const KEY = 'awad:settings:discounts';

function sanitizeSettings(input){
  const def = {
    version: 2,
    bidCap: 4000,
    discounts: {
      flood: { enabled: true, applyOn: 'TOTAL' },
      manual: { enabled: true, applyOn: 'TOTAL' },
    },
    drivetrain: { enabled: true, applyOn: 'TOTAL' }
  };
  const s = (input && typeof input === 'object') ? input : {};

  // Bid cap: when user types >= bidCap in Copart bid fields, force it to 0.
  // Keep it numeric and sane.
  let bidCap = Number(s.bidCap);
  if (!Number.isFinite(bidCap)) bidCap = def.bidCap;
  bidCap = Math.max(0, Math.min(1000000, Math.round(bidCap)));

  const out = {
    ...def,
    version: Number(s.version || def.version) || def.version,
    bidCap,
    discounts: {
      flood: {
        enabled: s?.discounts?.flood?.enabled !== false,
        applyOn: (s?.discounts?.flood?.applyOn === 'ENGINE') ? 'ENGINE' : 'TOTAL'
      },
      manual: {
        enabled: s?.discounts?.manual?.enabled !== false,
        applyOn: (s?.discounts?.manual?.applyOn === 'ENGINE') ? 'ENGINE' : 'TOTAL'
      }
    },
    drivetrain: {
      enabled: s?.drivetrain?.enabled !== false,
      applyOn: (s?.drivetrain?.applyOn === 'ENGINE') ? 'ENGINE' : 'TOTAL'
    }
  };
  return out;
}

export async function GET(req){
  if (!isAdmin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const raw = await kv.get(KEY);
  const settings = sanitizeSettings(raw);
  return NextResponse.json({ ok: true, settings });
}

export async function POST(req){
  if (!isAdmin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const settings = sanitizeSettings(body?.settings);
  await kv.set(KEY, settings);
  return NextResponse.json({ ok: true, settings });
}
