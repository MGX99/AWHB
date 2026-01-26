'use client';

import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import AdminShell from './ui/AdminShell';
import { usePolling } from './ui/usePolling';

function usePersistedBool(key, initial=true){
  const [v, setV] = useState(initial);
  useEffect(()=>{
    try{
      const raw = localStorage.getItem(key);
      if(raw === '0') setV(false);
      if(raw === '1') setV(true);
    }catch{}
  }, [key]);
  useEffect(()=>{
    try{ localStorage.setItem(key, v ? '1' : '0'); }catch{}
  }, [key, v]);
  return [v, setV];
}

function fmtBytes(n){
  const v = Number(n||0);
  if(!v) return '0 B';
  const u = ['B','KB','MB','GB'];
  let i=0; let x=v;
  while(x>=1024 && i<u.length-1){ x/=1024; i++; }
  return `${x.toFixed(i===0?0:1)} ${u[i]}`;
}
function fmtTime(ms){
  if(!ms) return '—';
  const d = new Date(ms);
  return isNaN(d.getTime()) ? String(ms) : d.toLocaleString();
}
function nameFromUrl(u){
  if(!u) return '';
  try{
    const s = String(u);
    const p = s.split('/').pop() || s;
    return p.split('?')[0];
  }catch{
    return String(u||'');
  }
}

const REQUIRED = {
  cars: ['MAKE','MODEL','YEAR'],
  locations: ['STATE','CITY']
};

function normalizeHeader(h){
  return String(h||'').trim().toUpperCase().replace(/\s+/g,'_');
}

async function buildPreview(kind, file){
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type:'array' });
  const first = wb.SheetNames?.[0];
  if(!first) throw new Error('No sheets found');
  const ws = wb.Sheets[first];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, blankrows: false });
  const headerRow = Array.isArray(rows?.[0]) ? rows[0] : [];
  const headers = headerRow.map(normalizeHeader).filter(Boolean);
  const req = REQUIRED[kind] || [];
  const missing = req.filter(x => !headers.includes(x));
  const sample = (rows || []).slice(1, 6).map(r => Array.isArray(r) ? r.slice(0, Math.min(8, r.length)) : []);
  return {
    sheet: first,
    rows: Math.max(0, (rows?.length || 0) - 1),
    cols: headers.length,
    headers: headers.slice(0, 40),
    missing,
    sample
  };
}

function Pill({ children, tone='neutral' }){
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export default function Home(){
  const [latest, setLatest] = useState(null);
const [versions, setVersions] = useState({ cars:[], locations:[] });

  const [users, setUsers] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadingKind, setUploadingKind] = useState(null);
  const drafts = null; // drafts removed (no-draft mode)
  const [live, setLive] = usePersistedBool('ui:dashboard:live', true);

  const [carsFile, setCarsFile] = useState(null);
  const [locFile, setLocFile] = useState(null);

  const [carsPrev, setCarsPrev] = useState(null);
  const [locPrev, setLocPrev] = useState(null);

  const [carsForce, setCarsForce] = useState(false);
  const [locForce, setLocForce] = useState(false);

  const [userQuery, setUserQuery] = useState('');
  const [userPage, setUserPage] = useState(1);

  async function load(){
    try{
      const r1 = await fetch('/api/latest', { cache:'no-store', credentials:'same-origin' });
      const j1 = await r1.json().catch(()=>({}));
      setLatest(j1?.ok ? j1 : (j1 || null));
    }catch{
      setLatest(null);
    }
try{
      const rV = await fetch('/api/versions', { cache:'no-store', credentials:'same-origin' });
      const jV = await rV.json().catch(()=>({}));
      setVersions(jV?.items || { cars:[], locations:[] });
    }catch{
      setVersions({ cars:[], locations:[] });
    }

    try{
      const r3 = await fetch('/api/ext/admin/list-users', { cache:'no-store', credentials:'same-origin' });
      const j3 = await r3.json().catch(()=>({}));
      // API returns { ok:true, users:[...] }
      setUsers(Array.isArray(j3?.users) ? j3.users : []);
    }catch{
      setUsers([]);
    }
  }

  useEffect(()=>{ load(); }, []);

  // Live polling (no page refresh needed)
  usePolling(load, { enabled: live && !busy, interval: 20000, immediate: false });

  async function uploadAndPublish(kind, file, preview){
    setUploadingKind(kind);
    if(!file) return;
    setBusy(true);
    setMsg('');
    try{
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      if(preview) fd.append('preview', JSON.stringify(preview));
      const r = await fetch('/api/upload', { method:'POST', body: fd, credentials:'same-origin' });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || `Upload failed (${r.status})`);

      // Publish immediately after upload
      const pr = await fetch('/api/publish', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ kind })
      });
      const pj = await pr.json().catch(()=>({}));
      if(!pr.ok) throw new Error(pj?.error || `Publish failed (${pr.status})`);

      setMsg('Uploaded successfully.');
      await load();
    }catch(e){
      setMsg(String(e?.message || e));
    }finally{
      setBusy(false);
      setUploadingKind(null);
    }
  }

  async function publish(kind){
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/publish', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ kind })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || `Publish failed (${r.status})`);
      setMsg('Published successfully.');
      await load();
    }catch(e){
      setMsg(String(e?.message || e));
    }finally{
      setBusy(false);
      setUploadingKind(null);
    }
  }

  async function rollback(kind, versionId){
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/rollback', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ kind, versionId })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || `Rollback failed (${r.status})`);
      setMsg('Rolled back successfully.');
      await load();
    }catch(e){
      setMsg(String(e?.message || e));
    }finally{
      setBusy(false);
      setUploadingKind(null);
    }
  }

  const filteredUsers = useMemo(()=>{
    const q = userQuery.trim().toLowerCase();
    const arr = Array.isArray(users) ? users : [];
    if(!q) return arr;
    return arr.filter(u=>{
      const em = String(u?.email||'').toLowerCase();
      const nm = String(u?.name||'').toLowerCase();
      return em.includes(q) || nm.includes(q);
    });
  }, [users, userQuery]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const pageUsers = filteredUsers.slice((userPage-1)*pageSize, userPage*pageSize);

  useEffect(()=>{ setUserPage(1); }, [userQuery]);

  return (
    <AdminShell title="Dashboard" subtitle="">
      <div className="dashTopBar">
        <div className="dashTopLeft">
          <button className="btn btn-ghost" type="button" onClick={load} disabled={busy}>Refresh</button>
          <button
            className={`btn ${live ? 'blue' : 'btn-ghost'}`}
            type="button"
            onClick={() => setLive(v => !v)}
            title="Auto refresh every 20 seconds"
          >
            Live: {live ? 'ON' : 'OFF'}
          </button>
        </div>
        
      </div>
      {busy && ( <div className="top-upload-bar"><div className="track"><div className="bar" /></div></div> )}
      <div className="dash">
        <div className="dashNewGrid">
          {/* LEFT WORKSPACE */}
          <section className="dashNewStack">

            <div className="dashNewUploads dashUploadGrid">
              {/* CARS */}
              <section className="dashNewCard card dashUploadCard">
                <div className="dashNewCardHead">
                  <h2>Upload Cars Excel</h2>
                  
                </div>

                
                <div className="simpleUpload">
                  <label className={"simpleUploadBtn cars " + (busy && uploadingKind==='cars' ? "disabled" : "")}>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      disabled={busy}
                      onChange={async (e)=>{
                        const f = e.target.files?.[0] || null;
                        if(!f) return;
                        await uploadAndPublish('cars', f, null);
                      }}
                    />
                    <span className="left">
                      <span className="title">Cars</span>
</span>
                    <span className="right">
                      {(busy && uploadingKind==='cars') ? (<><span className="simpleSpinner" /> Uploading…</>) : (<>Select file</>)}
                    </span>
                  </label>
                </div>
              </section>

              {/* LOCATIONS */}
              <section className="dashNewCard card dashUploadCard">
                <div className="dashNewCardHead">
                  <h2>Upload Locations Excel</h2>
                  
                </div>

                
                <div className="simpleUpload">
                  <label className={"simpleUploadBtn locations " + (busy && uploadingKind==='locations' ? "disabled" : "")}>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      disabled={busy}
                      onChange={async (e)=>{
                        const f = e.target.files?.[0] || null;
                        if(!f) return;
                        await uploadAndPublish('locations', f, null);
                      }}
                    />
                    <span className="left">
                      <span className="title">Locations</span>
</span>
                    <span className="right">
                      {(busy && uploadingKind==='locations') ? (<><span className="simpleSpinner" /> Uploading…</>) : (<>Select file</>)}
                    </span>
                  </label>
                </div>
              </section>

              {/* LATEST PUBLISHED */}
              <section className="dashNewCard card dashNewLatest dashSpan2">
                <div className="dashNewCardHead">
                  <h2>Latest published</h2>
                  
                </div>

                <div className="latestRow">
                  <div className="latestItem">
                    <div className="label">Cars</div>
                    <div className="value mono">{latest?.carsUrl ? nameFromUrl(latest.carsUrl) : '—'}</div>
                    <div className="actions">
                      {latest?.carsUrl ? (
                        <>
                          <button className="btn btn-ghost" onClick={async()=>{ await navigator.clipboard.writeText(latest.carsUrl); setMsg('Copied.'); setTimeout(()=>setMsg(''), 1200); }}>Copy</button>
                          <a className="btn btn-ghost" href={latest.carsUrl} target="_blank" rel="noreferrer">Open</a>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="latestItem">
                    <div className="label">Locations</div>
                    <div className="value mono">{latest?.locationsUrl ? nameFromUrl(latest.locationsUrl) : '—'}</div>
                    <div className="actions">
                      {latest?.locationsUrl ? (
                        <>
                          <button className="btn btn-ghost" onClick={async()=>{ await navigator.clipboard.writeText(latest.locationsUrl); setMsg('Copied.'); setTimeout(()=>setMsg(''), 1200); }}>Copy</button>
                          <a className="btn btn-ghost" href={latest.locationsUrl} target="_blank" rel="noreferrer">Open</a>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="muted small">Updated: {fmtTime(latest?.updatedAt)}</div>
                </div>
              </section>

              {/* VERSIONS */}
              <section className="dashNewCard card dashSpan2">
                <div className="dashNewCardHead">
                  <h2>Versions & rollback</h2>
                  
                </div>

                <div className="versionsGrid">
                  {['cars','locations'].map(kind=>(
                    <div key={kind} className="versionCol">
                      <div className="versionTitle">{kind === 'cars' ? 'Cars versions' : 'Locations versions'}</div>
                      {(versions?.[kind] || []).slice(0, 8).map(v=>(
                        <div key={v.id} className="versionRow">
                          <div className="versionMain">
                            <div className="mono">{v.originalName || v.storedName || v.id}</div>
                            <div className="muted small">{fmtTime(v.publishedAt)} • {fmtBytes(v.size)}</div>
                          </div>
                          <button className="btn btn-ghost" disabled={busy} onClick={()=>rollback(kind, v.id)}>Rollback</button>
                        </div>
                      ))}
                      {(!(versions?.[kind]||[]).length) ? <div className="muted small">No versions yet.</div> : null}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </section>

          {/* RIGHT: USERS */}
          <section className="card dashNewCard dashNewUsers dashSticky">
            <div className="dashNewCardHead">
              <h2>App users status</h2>
              
            </div>

            <div className="dashNewUsersTools">
              <input
                className="dashNewUsersSearch"
                placeholder="Search user / email"
                value={userQuery}
                onChange={(e)=>setUserQuery(e.target.value)}
              />
              <div className="dashNewUsersPager">
                <button className="btn btn-ghost" disabled={userPage<=1} onClick={()=>setUserPage(p=>Math.max(1,p-1))}>Prev</button>
                <div className="muted small">Page {userPage} / {totalPages}</div>
                <button className="btn btn-ghost" disabled={userPage>=totalPages} onClick={()=>setUserPage(p=>Math.min(totalPages,p+1))}>Next</button>
              </div>
            </div>

            <div className="dashNewTableWrap">
              <table className="dashNewTable">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Status</th>
                    <th>Cars</th>
                    <th>Lots</th>
                  </tr>
                </thead>
                <tbody>
                  {pageUsers.map(u=>(
                    <tr key={u.email}>
                      <td>
                        <a className="userLink" href={`/admin/extension-users/${encodeURIComponent(u.email)}`}>
                          {u.name || u.email}
                        </a>
                        <div className="muted small">{u.email}</div>
                      </td>
                      <td>
                        <span className={`badge ${u.status === 'ONLINE' ? 'ok' : 'off'}`}>{u.status}</span>
                      </td>
                      <td className="mono">{u.carsLen ?? 0}</td>
                      <td className="mono">{u.lotsLen ?? 0}</td>
                    </tr>
                  ))}
                  {(!pageUsers.length) ? (
                    <tr><td colSpan={4} className="muted">No users.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {msg ? <div className="toast">{msg}</div> : null}
      </div>
    </AdminShell>
  );
}