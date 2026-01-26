import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';

function isLikelySemver(v) {
  // Accepts: 1.2.3 / 1.2.3-beta.1 / 1.2.3+meta
  return /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(String(v || '').trim());
}

function isHttpUrl(u){
  try{
    const x = new URL(String(u));
    return x.protocol === 'http:' || x.protocol === 'https:';
  }catch{
    return false;
  }
}

export async function POST(req) {
  try {
    // IMPORTANT:
    // We do NOT accept the EXE payload here (it triggers Vercel's 413 / FUNCTION_PAYLOAD_TOO_LARGE).
    // The browser uploads EXE and .blockmap directly to Blob using a signed upload URL.
    // This endpoint only generates and publishes updates/win/latest.yml (small payload).
    const body = await req.json().catch(()=> ({}));

    const version = String(body?.version || '').trim();
    const exeUrl = String(body?.exeUrl || '').trim();
    const blockmapUrl = String(body?.blockmapUrl || '').trim();
    const sha512 = String(body?.sha512 || '').trim();
    const size = Number(body?.size || 0);
    const exeName = String(body?.exeName || '').trim();

    if (!version) {
      return NextResponse.json({ ok: false, error: 'Missing version.' }, { status: 400 });
    }
    if (!isLikelySemver(version)) {
      return NextResponse.json({ ok: false, error: 'Invalid version. Use SemVer like 1.0.2' }, { status: 400 });
    }
    if (!exeUrl || !isHttpUrl(exeUrl)) {
      return NextResponse.json({ ok: false, error: 'Missing or invalid exeUrl.' }, { status: 400 });
    }
    if (!blockmapUrl || !isHttpUrl(blockmapUrl)) {
      return NextResponse.json({ ok: false, error: 'Missing or invalid blockmapUrl.' }, { status: 400 });
    }
    if (!sha512) {
      return NextResponse.json({ ok: false, error: 'Missing sha512 (base64).' }, { status: 400 });
    }
    if (!Number.isFinite(size) || size <= 0) {
      return NextResponse.json({ ok: false, error: 'Missing size.' }, { status: 400 });
    }
    if (!exeName || !/\.exe$/i.test(exeName)) {
      return NextResponse.json({ ok: false, error: 'Missing exeName (must end with .exe).' }, { status: 400 });
    }

    const releaseDate = new Date().toISOString();

    // Minimal electron-builder compatible latest.yml for generic provider (NSIS)
    // Note: blockmap is uploaded for differential updates; electron-updater will fetch "<exeUrl>.blockmap".
    const latestYml = [
      `version: ${version}`,
      `files:`,
      `  - url: ${exeUrl}`,
      `    sha512: ${sha512}`,
      `    size: ${size}`,
      `path: ${exeUrl}`,
      `sha512: ${sha512}`,
      `releaseDate: ${releaseDate}`,
      ``
    ].join('\n');

    const latestPut = await put('updates/win/latest.yml', latestYml, {
      access: 'public',
      contentType: 'text/yaml; charset=utf-8'
    });

    return NextResponse.json({
      ok: true,
      data: {
        version,
        exe: { name: exeName, url: exeUrl, sha512, size },
        blockmap: { url: blockmapUrl },
        latestYml: { path: 'updates/win/latest.yml', url: latestPut.url, releaseDate }
      }
    });
  } catch (e) {
    const msg = String(e?.message || e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
