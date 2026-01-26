import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';

const KEY = 'awad:settings:discounts';

function sanitizeSettings(input){
  const def = {
    version: 2,
    bidCap: 4000,
    discounts: {
      flood: { enabled: true, applyOn: 'TOTAL' },
      manual: { enabled: true, applyOn: 'TOTAL' }
    },
    drivetrain: {
      enabled: true,
      applyOn: 'TOTAL'
    }
  };
  const s = (input && typeof input === 'object') ? input : {};

  // Bid cap: when user types >= bidCap in Copart bid fields, force it to 0.
  let bidCap = Number(s.bidCap);
  if (!Number.isFinite(bidCap)) bidCap = def.bidCap;
  bidCap = Math.max(0, Math.min(1000000, Math.round(bidCap)));

  return {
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
}

export async function GET(){
  const raw = await kv.get(KEY);
  const settings = sanitizeSettings(raw);
  // Public read-only endpoint for clients (Secure Browser / Extension)
  return NextResponse.json({ ok: true, settings }, { headers: { 'cache-control': 'no-store' } });
}
