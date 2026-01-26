import { kv } from '@vercel/kv';

export const runtime = 'nodejs';

const LATEST_KEY = 'awad:latest';
const DRAFT_KEY = 'awad:draft';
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
    if(kind !== 'cars' && kind !== 'locations') return json({ error:'Invalid kind' }, 400);

    const drafts = (await kv.get(DRAFT_KEY)) || {};
    const draft = drafts?.[kind];
    if(!draft?.url) return json({ error:'No draft to publish' }, 400);

    const prev = (await kv.get(LATEST_KEY)) || {};
    const publishedAt = Date.now();
    const next = {
      carsUrl: prev.carsUrl || '',
      locationsUrl: prev.locationsUrl || '',
      updatedAt: publishedAt,
      publishedAt
    };
    if(kind === 'cars') next.carsUrl = draft.url;
    if(kind === 'locations') next.locationsUrl = draft.url;
    await kv.set(LATEST_KEY, next);

    const version = {
      id: `${kind}-${publishedAt}`,
      kind,
      url: draft.url,
      storedName: draft.storedName || '',
      originalName: draft.originalName || '',
      size: Number(draft.size || 0),
      uploadedAt: Number(draft.uploadedAt || publishedAt),
      publishedAt,
      preview: draft.preview || null
    };

    const prevVersions = (await kv.get(VERSIONS_KEY(kind))) || [];
    const nextVersions = [version, ...(Array.isArray(prevVersions) ? prevVersions : [])].slice(0, 30);
    await kv.set(VERSIONS_KEY(kind), nextVersions);

    // clear draft for that kind
    const nextDrafts = { ...(typeof drafts==='object' && drafts ? drafts : {}) };
    delete nextDrafts[kind];
    await kv.set(DRAFT_KEY, nextDrafts);

    await logEvent({
      type: kind === 'cars' ? 'publish_cars_excel' : 'publish_locations_excel',
      actor: 'admin',
      target: kind,
      details: { versionId: version.id, storedName: version.storedName, size: version.size }
    });

    return json({ ok:true, latest: next, version });
  }catch(e){
    return json({ error:String(e?.message||e) }, 500);
  }
}
