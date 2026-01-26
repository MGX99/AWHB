import { put } from '@vercel/blob';
import { kv } from '@vercel/kv';

export const runtime = 'nodejs';

const LATEST_KEY = 'awad:latest';
const HISTORY_KEY = 'awad:uploads:history';

const MAX_BYTES = 60 * 1024 * 1024; // 60MB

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
    headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store' }
  });
}

export async function POST(req) {
  try{
    if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);

    const form = await req.formData();
    const file = form.get('file');
    const kind = String(form.get('kind') || '').trim(); // 'cars' | 'locations'
    const previewRaw = form.get('preview'); // optional JSON string from client

    if (!file || !kind) return json({ error: 'Missing file/kind' }, 400);
    if(kind !== 'cars' && kind !== 'locations') return json({ error:'Invalid kind' }, 400);

    const name = file.name || 'upload.xlsx';
    const size = Number(file.size || 0);
    if(size <= 0) return json({ error:'Empty file' }, 400);
    if(size > MAX_BYTES) return json({ error:`File too large (max ${MAX_BYTES} bytes)` }, 400);

    const lower = String(name).toLowerCase();
    if(!(lower.endsWith('.xlsx') || lower.endsWith('.xls'))) return json({ error:'Only .xlsx/.xls supported' }, 400);

    const ts = Date.now();
    const safeBase = lower.replace(/[^a-z0-9.\-_]+/g, '-').replace(/-+/g, '-').slice(0, 80);
    const objectName = `${kind}-${ts}-${safeBase}`;

    const blob = await put(objectName, file, {
      access: 'public',
      addRandomSuffix: false
    });

    let preview = null;
    try{
      if(previewRaw){
        preview = JSON.parse(String(previewRaw));
      }
    }catch(e){ preview = null; }

    const uploadedAt = ts;

    // Direct publish (no drafts)
    const publishedAt = Date.now();

    // Update latest
    const prevLatest = (await kv.get(LATEST_KEY)) || {};
    const nextLatest = {
      ...(typeof prevLatest === 'object' && prevLatest ? prevLatest : {}),
      [`${kind}Url`]: blob.url,
      updatedAt: publishedAt
    };
    await kv.set(LATEST_KEY, nextLatest);

    // Versions list (for rollback UI)
    const VERSIONS_KEY = (k) => `awad:versions:${k}`;
    const versionItem = {
      kind,
      originalName: name,
      storedName: objectName,
      url: blob.url,
      size,
      uploadedAt,
      publishedAt
    };
    try{
      await kv.lpush(VERSIONS_KEY(kind), JSON.stringify(versionItem));
      await kv.ltrim(VERSIONS_KEY(kind), 0, 20);
    }catch(e){
      // Fallback if key was previously stored as JSON array
      try{
        const prevArr = (await kv.get(VERSIONS_KEY(kind))) || [];
        const nextArr = [versionItem, ...(Array.isArray(prevArr)?prevArr:[])].slice(0, 20);
        await kv.set(VERSIONS_KEY(kind), nextArr);
      }catch(_){}
    }

    // Upload history (debug) as LIST to avoid WRONGTYPE
    try{
      await kv.lpush(HISTORY_KEY, JSON.stringify({
        kind,
        originalName: name,
        storedName: objectName,
        url: blob.url,
        size,
        uploadedAt,
        publishedAt
      }));
      await kv.ltrim(HISTORY_KEY, 0, 50);
    }catch(e){}

    await logEvent({
      type: kind === 'cars' ? 'publish_cars_excel' : 'publish_locations_excel',
      actor: 'admin',
      target: kind,
      details: { originalName: name, storedName: objectName, size }
    });

    return json({ ok:true, latest: nextLatest, item: versionItem }, 200);
  }catch(err){
    const msg = err?.message ? String(err.message) : String(err);
    return json({ error: `Upload failed: ${msg}` }, 500);
  }
}
