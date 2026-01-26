'use client';

import { useMemo, useState } from 'react';
import { upload } from '@vercel/blob/client';
import AdminShell from '../../ui/AdminShell';

function toBase64(u8) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(s);
}

async function sha512Base64(file) {
  const ab = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-512', ab);
  return toBase64(new Uint8Array(digest));
}

async function uploadViaClientSdk(pathname, file, clientPayload){
  const res = await upload(pathname, file, {
    access: 'public',
    // This is our token-exchange route (server-side) that calls handleUpload().
    handleUploadUrl: '/api/updates/win/upload',
    clientPayload,
    // EXE installers are typically large; multipart makes uploads resilient + parallel.
    multipart: true,
  });
  return res?.url;
}

export default function PublishUpdatePage(){
  const [version, setVersion] = useState('');
  const [exe, setExe] = useState(null);
  const [blockmap, setBlockmap] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [last, setLast] = useState(null);
  const [debug, setDebug] = useState(null);

  const canPublish = useMemo(() => {
    return version.trim() && exe && blockmap && !busy;
  }, [version, exe, blockmap, busy]);

  async function publish(){
    setBusy(true);
    setMsg('');
    setLast(null);
    setDebug(null);
    try{
      const v = version.trim();
      const exeName = exe?.name || `Awad Car Checker Setup ${v}.exe`;
      const blockmapName = blockmap?.name || `${exeName}.blockmap`;

      // 1) Compute sha512 + size in browser (no server payload)
      setMsg('Hashing EXE…');
      const sha512 = await sha512Base64(exe);
      const size = exe.size;

      // 2) Upload EXE + blockmap directly to Blob (client uploads)
      setMsg('Uploading EXE to Blob…');
      const exeUrl = await uploadViaClientSdk(exeName, exe, JSON.stringify({ kind: 'exe', version: v }));
      if(!exeUrl) throw new Error('EXE upload failed (no URL returned).');

      setMsg('Uploading blockmap to Blob…');
      const blockmapUrl = await uploadViaClientSdk(blockmapName, blockmap, JSON.stringify({ kind: 'blockmap', version: v }));
      if(!blockmapUrl) throw new Error('Blockmap upload failed (no URL returned).');

      // 3) Publish latest.yml (small JSON payload)
      setMsg('Publishing latest.yml…');
      const res = await fetch('/api/updates/win/publish', {
        method:'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ version: v, exeName, exeUrl, blockmapUrl, sha512, size })
      });
      const text = await res.text();
      let j = null;
      try{ j = JSON.parse(text); }catch{ /* non-json response */ }

      setDebug({ status: res.status, ok: res.ok, body: text?.slice(0, 4000) });

      if(!res.ok || !j?.ok){
        const looksLikeHtml = typeof text === 'string' && /<html|<!doctype/i.test(text);
        if(looksLikeHtml) throw new Error('Not authenticated (redirected to HTML). Please login as admin, then retry.');
        throw new Error(j?.error || `Publish failed (HTTP ${res.status}).`);
      }

      setLast(j.data);
      setMsg('Published successfully.');
    }catch(e){
      setMsg(String(e?.message || e));
    }finally{
      setBusy(false);
    }
  }

  return (
    <AdminShell
      title="Publish Update"
      subtitle="Upload EXE + .blockmap → Blob → auto-generate latest.yml"
    >
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 16 }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>Publish Update</h1>
      <p style={{ opacity: .8, marginBottom: 18 }}>
        This page uploads large files directly to Vercel Blob (no 413). Then it publishes <code>updates/win/latest.yml</code> automatically.
      </p>

      <div className="card" style={{ padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,.08)', background: 'rgba(0,0,0,.35)' }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display:'grid', gap: 6 }}>
            <span style={{ fontWeight: 600 }}>Version (SemVer)</span>
            <input
              value={version}
              onChange={(e)=>setVersion(e.target.value)}
              placeholder="1.0.2"
              style={{ padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,.14)', background:'rgba(0,0,0,.35)', color:'#fff' }}
            />
          </label>

          <label style={{ display:'grid', gap: 6 }}>
            <span style={{ fontWeight: 600 }}>Setup EXE</span>
            <input type="file" accept=".exe" onChange={(e)=>setExe(e.target.files?.[0] || null)} />
          </label>

          <label style={{ display:'grid', gap: 6 }}>
            <span style={{ fontWeight: 600 }}>Blockmap</span>
            <input type="file" accept=".blockmap" onChange={(e)=>setBlockmap(e.target.files?.[0] || null)} />
          </label>

          <button
            onClick={publish}
            disabled={!canPublish}
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,.18)',
              background: canPublish ? 'rgba(0,120,255,.35)' : 'rgba(255,255,255,.08)',
              color: '#fff',
              cursor: canPublish ? 'pointer' : 'not-allowed',
              fontWeight: 700
            }}
          >
            {busy ? 'Publishing…' : 'Publish'}
          </button>

          {msg ? (
            <div style={{ padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,.12)', background:'rgba(0,0,0,.25)' }}>
              {msg}
            </div>
          ) : null}

          {last ? (
            <div style={{ padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,.12)', background:'rgba(0,0,0,.25)' }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Latest published</div>
              <div style={{ display:'grid', gap: 6, fontSize: 14, opacity: .9 }}>
                <div><b>Version:</b> {last.version}</div>
                <div><b>EXE URL:</b> <a href={last.exe.url} target="_blank" rel="noreferrer">{last.exe.url}</a></div>
                <div><b>Blockmap URL:</b> <a href={last.blockmap.url} target="_blank" rel="noreferrer">{last.blockmap.url}</a></div>
                <div><b>Latest.yml:</b> <a href="/api/updates/win/latest.yml" target="_blank" rel="noreferrer">/api/updates/win/latest.yml</a></div>
              </div>
            </div>
          ) : null}

          {debug ? (
            <details style={{ padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,.08)', background:'rgba(0,0,0,.18)' }}>
              <summary style={{ cursor:'pointer', fontWeight: 700 }}>Debug (server response)</summary>
              <div style={{ fontSize: 12, opacity: .9, marginTop: 10 }}>
                <div><b>HTTP:</b> {debug.status} {debug.ok ? '(ok)' : '(error)'}</div>
                <pre style={{ whiteSpace:'pre-wrap', wordBreak:'break-word', marginTop: 10, padding: 10, borderRadius: 10, background:'rgba(0,0,0,.35)', border:'1px solid rgba(255,255,255,.08)' }}>{debug.body}</pre>
              </div>
            </details>
          ) : null}
        </div>
      </div>

      <div style={{ marginTop: 18, opacity: .75, fontSize: 13 }}>
        The Electron app should use the provider base URL: <code>/api/updates/win</code>.
      </div>
    </div>
    </AdminShell>
  );
}
