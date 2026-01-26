import { kv } from '@vercel/kv';

const KEY = 'awad:secure:control:global';

export async function GET() {
  const data = (await kv.get(KEY)) || {};
  return Response.json({
    ok: true,
    forceLogoutNonce: data.forceLogoutNonce || null,
    updatedAt: data.updatedAt || null
  }, { headers: { 'Cache-Control': 'no-store' }});
}
