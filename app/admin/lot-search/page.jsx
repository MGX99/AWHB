'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminShell from '../../ui/AdminShell';
import { Icon } from '../../ui/icons';

function parseTs(v){
  if(v == null) return Date.now();
  if(typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if(typeof v === 'string'){
    const s = v.trim();
    if(!s) return Date.now();
    if(/^[0-9]+$/.test(s)){
      const n = Number(s);
      if(Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
    }
    const p = Date.parse(s);
    if(Number.isFinite(p)) return p;
  }
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d.getTime() : Date.now();
}

function fmtWhen(ms){
  try{ return new Date(ms).toLocaleString(); }catch{ return '—'; }
}

function classify(type){
  const t = String(type || '').toLowerCase();
  if(t.includes('bid')) return 'bid';
  if(t.includes('review') || t.includes('queue')) return 'review';
  if(t.includes('check')) return 'check';
  if(t.includes('lot')) return 'check';
  return 'other';
}

function Pill({ tone='neutral', children }){
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export default function LotSearchPage(){
  const [lotId, setLotId] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [items, setItems] = useState([]);

  async function runSearch(id){
    const clean = String(id || '').trim();
    if(!clean) return;
    setBusy(true);
    setErr('');
    try{
      const r = await fetch(`/api/ext/admin/lot-events?lotId=${encodeURIComponent(clean)}&limit=2000`, { cache:'no-store', credentials:'same-origin' });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || `Failed (${r.status})`);
      setItems(Array.isArray(j?.items) ? j.items : []);
    }catch(e){
      setItems([]);
      setErr(String(e?.message || e));
    }finally{
      setBusy(false);
    }
  }

  function submit(){
    const clean = lotId.trim();
    setSubmitted(clean);
    runSearch(clean);
  }

  useEffect(()=>{
    // Allow deep-link: /admin/lot-search?lot=123
    try{
      const u = new URL(window.location.href);
      const q = u.searchParams.get('lot');
      if(q){
        setLotId(q);
        setSubmitted(q);
        runSearch(q);
      }
    }catch{}
  }, []);

  const enriched = useMemo(()=>{
    return (Array.isArray(items) ? items : []).map((it, idx)=>{
      const at = parseTs(it?.at ?? it?.time ?? it?._at ?? it?.createdAt ?? it?.receivedAt);
      const actor = String(it?.actor || it?.email || 'Unknown').trim() || 'Unknown';
      const type = String(it?.type || 'event');
      const action = classify(type);
      return { ...it, _id: String(it?.id || it?._id || `${at}-${idx}`), _at: at, _actor: actor, _type: type, _action: action };
    }).sort((a,b)=> (b._at||0) - (a._at||0));
  }, [items]);

  const summary = useMemo(()=>{
    const byActor = new Map();
    let checks=0, reviews=0, bids=0;
    for(const it of enriched){
      if(!byActor.has(it._actor)) byActor.set(it._actor, { actor: it._actor, checks:0, reviews:0, bids:0, other:0, lastAt:0, items:[] });
      const a = byActor.get(it._actor);
      a.items.push(it);
      a.lastAt = Math.max(a.lastAt, it._at||0);
      if(it._action === 'check'){ a.checks++; checks++; }
      else if(it._action === 'review'){ a.reviews++; reviews++; }
      else if(it._action === 'bid'){ a.bids++; bids++; }
      else { a.other++; }
    }
    const actors = Array.from(byActor.values()).sort((x,y)=> (y.lastAt||0) - (x.lastAt||0));
    return { actors, checks, reviews, bids, users: actors.length, total: enriched.length };
  }, [enriched]);

  return (
    <AdminShell title="Lot search" subtitle={submitted ? `Lot ${submitted} • ${summary.users} users • ${summary.total} events` : ''}>
      <div className="lotSearchWrap">
        <div className="lotSearchHero">
          <img className="lotSearchLogoRect" src="/awad-logo.png" alt="HelPer 002F Anwar Wahran" />
          <div className="lotSearchCenter">
            <div className="lotSearchBar lotSearchBarCenter">
              <div className="activitySearch" role="search">
                <Icon name="search" className="ico" />
                <input
                  value={lotId}
                  onChange={(e)=>setLotId(e.target.value)}
                  onKeyDown={(e)=>{ if(e.key === 'Enter') submit(); }}
                  placeholder="Enter lot number (e.g., 96077825)"
                  aria-label="Lot number"
                />
              </div>
              <button className="btn" onClick={submit} disabled={busy || !lotId.trim()}>{busy ? 'Searching…' : 'Search'}</button>
            </div>
          </div>
        </div>

        {err ? <div className="callout error">{err}</div> : null}

        {submitted && !busy ? (
          <div className="lotSearchSummary">
            <Pill tone="cyan">Checks: {summary.checks}</Pill>
            <Pill tone="purple">Review: {summary.reviews}</Pill>
            <Pill tone="blue">Bids: {summary.bids}</Pill>
            <Pill tone="neutral">Users: {summary.users}</Pill>
          </div>
        ) : null}

        {submitted && !busy && summary.total === 0 ? (
          <div className="emptyState">
            <div className="emptyTitle">No activity found for this lot.</div>
            <div className="muted">Make sure your extension is logging actions (check / review / bid) to Activity.</div>
          </div>
        ) : null}

        {summary.actors.map(a => (
          <div key={a.actor} className="card lotActorCard">
            <div className="lotActorTop">
              <div className="lotActorTitle">
                <div className="lotActorName">{a.actor}</div>
                <div className="muted lotActorMeta">Last: {fmtWhen(a.lastAt)}</div>
              </div>
              <div className="lotActorPills">
                {a.checks ? <Pill tone="cyan">check {a.checks}</Pill> : null}
                {a.reviews ? <Pill tone="purple">review {a.reviews}</Pill> : null}
                {a.bids ? <Pill tone="blue">bid {a.bids}</Pill> : null}
                {a.other ? <Pill tone="neutral">other {a.other}</Pill> : null}
              </div>
            </div>

            <div className="lotActorList">
              {a.items.slice(0, 30).map(it => (
                <div key={it._id} className="lotEventRow">
                  <div className="lotEventWhen mono">{fmtWhen(it._at)}</div>
                  <div className="lotEventType">{it._type}</div>
                </div>
              ))}
              {a.items.length > 30 ? <div className="muted" style={{ marginTop: 8 }}>Showing latest 30 events…</div> : null}
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
