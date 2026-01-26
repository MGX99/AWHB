import { NextResponse } from 'next/server';
import * as blob from '@vercel/blob';

// GET /api/updates/win/latest.yml
// Returns a redirect to the public Blob URL for updates/win/latest.yml
export async function GET() {
  try {
    let info = null;

    // Preferred: head() by pathname
    try {
      if (typeof blob.head === 'function') {
        info = await blob.head('updates/win/latest.yml');
      }
    } catch (_) {
      info = null;
    }

    // Fallback: list() and pick exact match
    if (!info) {
      if (typeof blob.list !== 'function') {
        return NextResponse.json({ ok: false, error: 'Blob list/head not available in this @vercel/blob version.' }, { status: 500 });
      }
      const r = await blob.list({ prefix: 'updates/win/latest.yml', limit: 5 });
      const found = (r?.blobs || []).find((b) => b.pathname === 'updates/win/latest.yml') || (r?.blobs || [])[0];
      info = found || null;
    }

    const url = info?.url;
    if (!url) {
      return NextResponse.json({ ok: false, error: 'No latest.yml published yet.' }, { status: 404 });
    }

    return NextResponse.redirect(url, { status: 302 });
  } catch (e) {
    const msg = String(e?.message || e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
