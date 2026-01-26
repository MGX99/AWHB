import { kv } from '@vercel/kv';

export const runtime = 'nodejs';
const KEY = 'awad:latest';

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...corsHeaders()
    }
  });
}

export async function GET() {
  const data = (await kv.get(KEY)) || null;

  // Nothing published yet
  if (!data) {
    return json({ carsUrl: '', locationsUrl: '', updatedAt: 0 });
  }

  // Cache-bust the returned URLs so the extension always downloads the newest file
  const v = data.updatedAt ? String(data.updatedAt) : String(Date.now());
  const addV = (u) => {
    if (!u) return u;
    try {
      const hasQ = u.includes('?');
      return u + (hasQ ? '&' : '?') + 'v=' + encodeURIComponent(v);
    } catch (_) {
      return u;
    }
  };

  return json({
    ...data,
    carsUrl: addV(data.carsUrl),
    locationsUrl: addV(data.locationsUrl)
  });
}

export async function POST(req) {
  if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);
  const body = await req.json().catch(() => ({}));

  const carsUrl = String(body.carsUrl || '').trim();
  const locationsUrl = String(body.locationsUrl || '').trim();

  const value = { carsUrl, locationsUrl, updatedAt: Date.now() };
  await kv.set(KEY, value);

  return json({ ok: true, ...value });
}

export async function OPTIONS() {
  return new Response(null, { headers: corsHeaders() });
}
