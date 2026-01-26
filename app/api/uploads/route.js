import { kv } from '@vercel/kv';
import { POST as uploadPOST } from '../upload/route.js';

export const runtime = 'nodejs';

const HISTORY_KEY = 'awad:uploads:history';
const LIMIT = 20;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

export async function GET() {
  try {
    const raw = await kv.get(HISTORY_KEY);
    const items = Array.isArray(raw) ? raw.slice(0, LIMIT) : [];
    return json({ items });
  } catch (e) {
    // Do not hard-fail UI; return empty with error message for debugging.
    return json({ items: [], error: String(e?.message || e) }, 200);
  }
}


export async function POST(req){
  // Alias: support legacy/new clients posting to /api/uploads
  return uploadPOST(req);
}
