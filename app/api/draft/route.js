import { kv } from '@vercel/kv';

export const runtime = 'nodejs';
function json(body, status=200){
  return new Response(JSON.stringify(body), { status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'} });
}
function isAdmin(req){ return req.cookies.get('awad_admin_auth')?.value === '1'; }

export async function GET(req){
  if(!isAdmin(req)) return json({ error:'Forbidden' }, 403);
  return json({ ok:true, drafts:{} });
}
