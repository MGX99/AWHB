import { kv } from '@vercel/kv';

export const runtime = 'nodejs';
const EXT_EVENTS_KEY = 'awad:ext:events';
const LEGACY_EVENTS_KEY = 'awad:events';

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}
function json(body, status=200){
  return new Response(JSON.stringify(body), { status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'} });
}

export async function GET(req){
  try{
    if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);
    const { searchParams } = new URL(req.url);
    const limit = Math.max(1, Math.min(500, Number(searchParams.get('limit') || 200)));
    const items = await kv.lrange(EXT_EVENTS_KEY, 0, limit - 1);
    let parsed = (items || []).map(x=>{ try{ return JSON.parse(x); }catch{ return null; } }).filter(Boolean);

    if(!parsed.length){
      const legacy = await kv.lrange(LEGACY_EVENTS_KEY, 0, limit - 1);
      parsed = (legacy || []).map(x=>{ try{ return JSON.parse(x); }catch{ return null; } }).filter(Boolean);
    }
    const errors = parsed.filter(x=>{
      const t = String(x?.type || '').toLowerCase();
      return t.startsWith('error') || t.includes('fail') || t.includes('exception');
    });
    // aggregate counts by type
    const agg = {};
    for(const e of errors){
      const t = String(e.type || 'error');
      agg[t] = (agg[t]||0) + 1;
    }
    const top = Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0, 20).map(([type,count])=>({type,count}));
    return json({ ok:true, items: errors, top });
  }catch(e){
    return json({ error:String(e?.message||e) }, 500);
  }
}
