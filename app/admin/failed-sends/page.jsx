'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminShell from '../../ui/AdminShell';
import { Icon } from '../../ui/icons';
import { usePolling } from '../../ui/usePolling';
import Link from 'next/link';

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

function parseTs(v){
  if(v == null) return Date.now();
  if(typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v*1000 : v;
  if(typeof v === 'string'){
    const s = v.trim();
    if(/^[0-9]+$/.test(s)){
      const n = Number(s);
      if(Number.isFinite(n)) return n < 1e12 ? n*1000 : n;
    }
    const p = Date.parse(s);
    if(Number.isFinite(p)) return p;
  }
  const d = new Date(v);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : Date.now();
}

function fmtWhen(ms){
  try{
    const d = new Date(ms);
    return d.toLocaleString();
  }catch{ return String(ms); }
}

function safeStr(v, fallback='—'){
  const s = String(v ?? '').trim();
  return s ? s : fallback;
}

function guessLot(it){
  return safeStr(it?.details?.lotId || it?.details?.lot || it?.details?.id || it?.target || it?.lotId || '', '');
}

function isFailedSend(it){
  const type = String(it?.type || '').toLowerCase();
  const det = it?.details || {};
  const detStr = JSON.stringify(det || {}).toLowerCase();

  // Primary: explicit failure/error events
  if(type.includes('fail') || type.includes('error')){
    if(type.includes('send') || detStr.includes('send')) return true;
    // If it has lot context, it's likely relevant
    if(guessLot(it)) return true;
  }
  // Secondary: known "send" actions with failure markers in details
  if(type.includes('send') && (detStr.includes('session_expired') || detStr.includes('unauthorized') || detStr.includes('401') || detStr.includes('403') || detStr.includes('failed') || detStr.includes('error'))){
    return true;
  }
  return false;
}

export default function FailedSendsPage(){
  const [items, setItems] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [live, setLive] = usePersistedBool('ui:failed:live', true);
  const [q, setQ] = useState('');

  async function load(){
    setLoading(true);
    setErr('');
    try{
      const r = await fetch('/api/ext/admin/events?limit=1000', { cache:'no-store', credentials:'same-origin' });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || `Failed (${r.status})`);
      const arr = Array.isArray(j?.items) ? j.items : [];
      setItems(arr);
    }catch(e){
      setItems([]);
      setErr(String(e?.message || e));
    }finally{
      setLoading(false);
    }
  }

  useEffect(()=>{ load(); }, []);
  usePolling(load, { enabled: live && !loading, interval: 15000, immediate: false });

  const rows = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    const base = (Array.isArray(items) ? items : [])
      .map((it, idx)=>{
        const at = parseTs(it?.at ?? it?.time ?? it?._at ?? it?.createdAt);
        const actor = safeStr(it?.actor || it?.email, 'Unknown');
        const type = safeStr(it?.type, 'event');
        const lotId = guessLot(it);
        const reason = safeStr(it?.details?.reason || it?.details?.error || it?.details?.message || it?.details?.status || '', '');
        return { ...it, _id: String(it?.id || it?._id || `${at}-${idx}`), _at: at, _actor: actor, _type: type, _lotId: lotId, _reason: reason };
      })
      .filter(isFailedSend)
      .sort((a,b)=> (b._at||0) - (a._at||0));

    if(!qq) return base;
    return base.filter(it => {
      const hay = `${it._actor} ${it._type} ${it._lotId} ${it._reason} ${JSON.stringify(it?.details||{})}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [items, q]);

  return (
    <AdminShell
      title="Failed sends"
      subtitle={loading ? 'Loading…' : `${rows.length} items`}
      actions={
        <div className="activityControls" style={{ margin: 0 }}>
          <button className="btn btn-ghost" type="button" onClick={load} disabled={loading}>Refresh</button>
          <button className={`btn ${live ? 'blue' : 'btn-ghost'}`} type="button" onClick={() => setLive(v => !v)} title="Auto refresh">
            Live: {live ? 'ON' : 'OFF'}
          </button>
        </div>
      }
    >
      <div className="failedWrap">
        <div className="failedSearch" role="search">
          <Icon name="search" className="ico" />
          <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search (user, lot ID, reason…)" aria-label="Search failed sends" />
        </div>

        {err ? <div className="errorBox">{err}</div> : null}

        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 190 }}>Time</th>
                <th>User</th>
                <th style={{ width: 160 }}>Action</th>
                <th style={{ width: 140 }}>Lot</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(it => (
                <tr key={it._id}>
                  <td className="mono muted">{fmtWhen(it._at)}</td>
                  <td>
                    <Link className="link" href={`/admin/extension-users/${encodeURIComponent(it._actor)}`}>{it._actor}</Link>
                  </td>
                  <td className="mono">{it._type}</td>
                  <td className="mono">
                    {it._lotId ? <Link className="link" href={`/admin/lot-search?lot=${encodeURIComponent(it._lotId)}`}>{it._lotId}</Link> : '—'}
                  </td>
                  <td className="muted">{it._reason || safeStr(it?.details?.code || it?.details?.statusText || '', '—')}</td>
                </tr>
              ))}
              {!loading && rows.length === 0 ? (
                <tr><td colSpan={5} className="muted" style={{ padding: 16 }}>No failed sends found.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
