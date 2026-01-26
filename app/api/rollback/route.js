import { kv } from '@vercel/kv';

export const runtime = 'nodejs';

const LATEST_KEY = 'awad:latest';
const VERSIONS_KEY = (kind) => `awad:versions:${kind}`;

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

function json(body, status=200){
  return new Response(JSON.stringify(body), {
    status,
    headers:{'Content-Type':'application/json','Cache-Control':'no-store'}
  });
}

export async function POST(req){
  try{
    if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);
    const body = await req.json().catch(()=>({}));
    const kind = String(body?.kind || '').trim();
    const versionId = String(body?.versionId || '').trim();
    if(kind !== 'cars' && kind !== 'locations') return json({ error:'Invalid kind' }, 400);
    if(!versionId) return json({ error:'Missing versionId' }, 400);

    const versions = (await kv.get(VERSIONS_KEY(kind))) || [];
    const v = (Array.isArray(versions) ? versions : []).find(x=>x?.id === versionId);
    if(!v?.url) return json({ error:'Version not found' }, 404);

    const prev = (await kv.get(LATEST_KEY)) || {};
    const ts = Date.now();
    const next = {
      carsUrl: prev.carsUrl || '',
      locationsUrl: prev.locationsUrl || '',
      updatedAt: ts,
      publishedAt: prev.publishedAt || ts
    };
    if(kind === 'cars') next.carsUrl = v.url;
    if(kind === 'locations') next.locationsUrl = v.url;
    await kv.set(LATEST_KEY, next);

    await logEvent({
      type: kind === 'cars' ? 'rollback_cars_excel' : 'rollback_locations_excel',
      actor: 'admin',
      target: kind,
      details: { versionId, storedName: v.storedName || '', toUrl: v.url }
    });

    return json({ ok:true, latest: next, version: v });
  }catch(e){
    return json({ error:String(e?.message||e) }, 500);
  }
}
