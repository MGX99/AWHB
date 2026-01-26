'use client';

import { useEffect, useState } from 'react';
import AdminShell from '../../ui/AdminShell';

export default function SecureBrowserAdmin() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function refresh() {
    setMsg('');
    const r = await fetch('/api/secure-browser/control', { cache: 'no-store' });
    const j = await r.json();
    setStatus(j);
  }

  useEffect(() => { refresh(); }, []);

  async function doPost(payload) {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/secure-browser/control-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      setMsg(j.ok ? 'Saved.' : 'Failed.');
      await refresh();
    } catch (e) {
      setMsg('Failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell title="Secure Browser" subtitle="Global session controls">
    <div style={{ padding: 18, maxWidth: 720 }}>
      <p style={{ opacity: 0.75, marginTop: 6 }}>
        Logout is disabled inside the app. Use <b>Force Logout</b> here to sign out all Secure Browser sessions (global).
      </p>

      <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
        <div style={{ fontSize: 12, opacity: 0.75 }}>Current status</div>
        <div style={{ marginTop: 6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13 }}>
          forceLogoutNonce: {status?.forceLogoutNonce ?? '—'}<br/>
          updatedAt: {status?.updatedAt ?? '—'}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        <button
          disabled={busy}
          onClick={() => doPost({ forceLogout: true })}
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,0,0,0.18)',
            color: 'white',
            cursor: busy ? 'not-allowed' : 'pointer'
          }}
        >
          Force Logout (Global)
        </button>

        <button
          disabled={busy}
          onClick={() => doPost({ clear: true })}
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: 'white',
            cursor: busy ? 'not-allowed' : 'pointer'
          }}
        >
          Clear Flag
        </button>

        <button
          disabled={busy}
          onClick={refresh}
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: 'white',
            cursor: busy ? 'not-allowed' : 'pointer'
          }}
        >
          Refresh
        </button>
      </div>

      {msg ? <p style={{ marginTop: 10, opacity: 0.85 }}>{msg}</p> : null}

      <p style={{ marginTop: 16, opacity: 0.7, fontSize: 13 }}>
        Path: <span style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>/admin/secure-browser</span>
      </p>
    </div>
    </AdminShell>
  );
}
