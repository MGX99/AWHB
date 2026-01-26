import { kv } from '@vercel/kv';

const KEY = 'awad:secure:control:global';

// Protected by middleware cookie awad_admin_auth=1 (not in public exemptions)
export async function POST(req) {
  const body = await req.json().catch(() => ({}));

  // Actions:
  // - { forceLogout: true } => generates new nonce
  // - { clear: true } => clears nonce
  const now = Date.now();

  const cur = (await kv.get(KEY)) || {};
  let forceLogoutNonce = cur.forceLogoutNonce || null;

  if (body.clear) {
    forceLogoutNonce = null;
  } else if (body.forceLogout) {
    forceLogoutNonce = String(now);
  }

  const next = { forceLogoutNonce, updatedAt: new Date(now).toISOString() };
  await kv.set(KEY, next);

  return Response.json({ ok: true, ...next }, { headers: { 'Cache-Control': 'no-store' }});
}
