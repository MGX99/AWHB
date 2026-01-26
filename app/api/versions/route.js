import { kv } from '@vercel/kv';

export const runtime = 'nodejs';
const VERSIONS_KEY = (kind) => `awad:versions:${kind}`;

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}
function json(body, status=200){
  return new Response(JSON.stringify(body), { status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'} });
}

async function readVersions(kind){
  const key = VERSIONS_KEY(kind);
  // Prefer LIST (lrange) because we store versions via LPUSH
  try{
    const raw = await kv.lrange(key, 0, 50);
    if(Array.isArray(raw) && raw.length){
      return raw.map(x=>{
        try{ return typeof x === 'string' ? JSON.parse(x) : x; }catch{ return x; }
      });
    }
  }catch(e){}
  // Fallback: if stored as JSON array value
  const val = await kv.get(key);
  if(Array.isArray(val)) return val;
  return [];
}

export async function GET(req){
  if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);
  const { searchParams } = new URL(req.url);
  const kind = String(searchParams.get('kind') || '').trim();
  if(kind && kind !== 'cars' && kind !== 'locations') return json({ error:'Invalid kind' }, 400);

  if(kind){
    const items = await readVersions(kind);
    return json({ ok:true, kind, items });
  }
  const [cars, locations] = await Promise.all([readVersions('cars'), readVersions('locations')]);
  return json({ ok:true, items: { cars, locations } });
}
