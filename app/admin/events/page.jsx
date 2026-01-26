'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminShell from '../../ui/AdminShell';
import { Icon } from '../../ui/icons';
import { usePolling } from '../../ui/usePolling';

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

function startOfDay(d){
  const x = new Date(d);
  // Guard against invalid dates (prevents RangeError on toISOString)
  if(Number.isNaN(x.getTime())) return startOfDay(Date.now());
  x.setHours(0,0,0,0);
  return x;
}

function parseTs(v){
  // Accept: unix ms, unix sec, ISO string, or anything Date can parse.
  if(v == null) return Date.now();

  // Numbers: could be seconds or milliseconds
  if(typeof v === 'number' && Number.isFinite(v)){
    return v < 1e12 ? v * 1000 : v;
  }

  // Numeric strings
  if(typeof v === 'string'){
    const s = v.trim();
    if(!s) return Date.now();
    if(/^[0-9]+$/.test(s)){
      const n = Number(s);
      if(Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
    }
    const parsed = Date.parse(s);
    if(Number.isFinite(parsed)) return parsed;
  }

  // Fallback: try Date constructor
  const d = new Date(v);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : Date.now();
}

function dayLabel(ms){
  const d = new Date(ms);
  const now = new Date();
  const today0 = startOfDay(now).getTime();
  const d0 = startOfDay(d).getTime();
  const diffDays = Math.round((today0 - d0) / 86400000);
  if(diffDays === 0) return 'Today';
  if(diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString([], { weekday:'short', year:'numeric', month:'short', day:'numeric' });
}

function fmtHM(ms){
  try{
    const d = new Date(ms);
    return d.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  }catch{ return ''; }
}

function safeStr(v, fallback='—'){
  const s = String(v ?? '').trim();
  return s ? s : fallback;
}

function normalizeType(type){
  return String(type || 'event').replace(/_/g,' ').trim();
}

function toneForType(type){
  const t = String(type || '').toLowerCase();
  if(t.includes('error') || t.includes('fail')) return 'red';
  if(t.includes('upload') || t.includes('publish') || t.includes('rollback')) return 'purple';
  if(t.includes('send') || t.includes('queue') || t.includes('lot')) return 'cyan';
  if(t.includes('login') || t.includes('auth')) return 'blue';
  return 'neutral';
}

function iconForTone(tone){
  if(tone === 'purple') return 'upload';
  if(tone === 'cyan') return 'activity';
  if(tone === 'blue') return 'users';
  return 'activity';
}

function categoryForType(type){
  const t = String(type || '').toLowerCase();
  if(t.includes('error') || t.includes('fail')) return 'Errors';
  if(t.includes('login') || t.includes('auth')) return 'Logins';
  if(t.includes('upload')) return 'Uploads';
  if(t.includes('publish')) return 'Publish';
  if(t.includes('rollback')) return 'Rollback';
  if(t.includes('send') || t.includes('queue') || t.includes('lot')) return 'Extension';
  return 'Other';
}

function prettyAction(type){
  const t = String(type || '').toLowerCase();
  if(t.includes('login')) return 'logged in';
  if(t.includes('logout')) return 'logged out';
  if(t.includes('upload')) return 'uploaded a list';
  if(t.includes('publish')) return 'published data';
  if(t.includes('rollback')) return 'rolled back data';
  if(t.includes('send')) return 'sent a vehicle';
  if(t.includes('queue')) return 'added to queue';
  if(t.includes('error') || t.includes('fail')) return 'triggered an error';
  return 'did an action';
}

function Tag({ children, tone='neutral' }){
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

function KV({ k, v, mono=false }){
  return (
    <>
      <div className="kvKey">{k}</div>
      <div className={`kvVal ${mono ? 'mono' : ''}`}>{v}</div>
    </>
  );
}

export default function EventsPage(){
  const [items, setItems] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [nextStart, setNextStart] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState(null);
  const [live, setLive] = usePersistedBool('ui:activity:live', true);

  // UX filters (simple for normal users)
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [actorFilter, setActorFilter] = useState('All');
  const [expandedKey, setExpandedKey] = useState('');

  async function load(){
    setLoading(true);
    setErr('');
    try{
      const r = await fetch('/api/ext/admin/events?limit=500', { cache:'no-store', credentials:'same-origin' });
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

  // Live polling (no page refresh needed)
  usePolling(load, { enabled: live && !loading, interval: 15000, immediate: false });

  const enriched = useMemo(()=>{
    const arr = Array.isArray(items) ? items : [];
    return arr.map((it, idx)=>{
      const at = parseTs(it?.at ?? it?.time ?? it?._at ?? it?.createdAt ?? it?.receivedAt);
      const type = normalizeType(it?.type || 'event');
      const tone = toneForType(type);
      const actor = safeStr(it?.actor || it?.email, 'Unknown user');
      const target = safeStr(it?.target || it?.url || it?.lotId || it?.version || '', '');
      const cat = categoryForType(type);
      return { ...it, _id: String(it?.id || it?._id || `${at}-${idx}`), _at: at, _type: type, _tone: tone, _actor: actor, _target: target, _cat: cat };
    }).sort((a,b)=> (b._at||0) - (a._at||0));
  }, [items]);

  const actors = useMemo(()=>{
    const set = new Set();
    for(const it of enriched) set.add(it._actor);
    return Array.from(set).sort((a,b)=> a.localeCompare(b));
  }, [enriched]);

  const types = useMemo(()=>{
    const set = new Set();
    for(const it of enriched) set.add(it._cat);
    const order = ['All', 'Extension', 'Uploads', 'Publish', 'Rollback', 'Logins', 'Errors', 'Other'];
    const arr = Array.from(set);
    arr.sort((a,b)=> (order.indexOf(a) - order.indexOf(b)));
    return ['All', ...arr.filter(x => x !== 'All')];
  }, [enriched]);

  const filtered = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    return enriched.filter(it=>{
      if(typeFilter !== 'All' && it._cat !== typeFilter) return false;
      if(actorFilter !== 'All' && it._actor !== actorFilter) return false;
      if(!qq) return true;
      const hay = `${it._type} ${it._actor} ${it._target} ${JSON.stringify(it || {})}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [enriched, q, typeFilter, actorFilter]);

  const groups = useMemo(()=>{
    const by = new Map();
    for(const it of filtered){
      const key = startOfDay(it._at).toISOString();
      if(!by.has(key)) by.set(key, []);
      by.get(key).push(it);
    }
    const keys = Array.from(by.keys()).sort((a,b)=> (a < b ? 1 : -1));
    return keys.map(k => {
      const list = by.get(k).sort((a,b)=> (b._at||0) - (a._at||0));
      return { key:k, label: dayLabel(list[0]?._at || Date.now()), list };
    });
  }, [filtered]);

  const stats = useMemo(()=>{
    const base = { total: enriched.length, shown: filtered.length, errors:0, uploads:0, logins:0, ext:0 };
    for(const it of enriched){
      if(it._cat === 'Errors') base.errors++;
      if(it._cat === 'Uploads') base.uploads++;
      if(it._cat === 'Logins') base.logins++;
      if(it._cat === 'Extension') base.ext++;
    }
    return base;
  }, [enriched, filtered]);

  function toggleExpanded(id){
    setExpandedKey(prev => (prev === id ? '' : id));
  }

  return (
    <AdminShell title="Activity" subtitle={loading ? 'Loading…' : `${stats.shown} shown • ${stats.total} total`}>
      <div className="activityWrap">

        <div className="activityControls">
          <div className="activityControlsLeft">
            <div className="activitySearch" role="search">
              <Icon name="search" className="ico" />
              <input
                value={q}
                onChange={(e)=>setQ(e.target.value)}
                placeholder="Search (user, action, lot ID, version…) "
                aria-label="Search activity"
              />
            </div>

            <div className="activityFilters">
              <select value={typeFilter} onChange={(e)=>setTypeFilter(e.target.value)} aria-label="Filter by category">
                {types.map(t => <option key={t} value={t}>{t}</option>)}
              </select>

              <select value={actorFilter} onChange={(e)=>setActorFilter(e.target.value)} aria-label="Filter by user">
                <option value="All">All users</option>
                {actors.map(a => <option key={a} value={a}>{a}</option>)}
              </select>

              <button className="btn btn-ghost" onClick={load} disabled={loading}>Refresh</button>
              <button
                className={`btn ${live ? 'blue' : 'btn-ghost'}`}
                type="button"
                onClick={() => setLive(v => !v)}
                title="Auto refresh every 15 seconds"
              >
                Live: {live ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div className="activityStats" aria-label="Activity summary">
            <div className="statPill cyan"><span className="dot" />Extension: <span className="mono">{stats.ext}</span></div>
            <div className="statPill purple"><span className="dot" />Uploads: <span className="mono">{stats.uploads}</span></div>
            <div className="statPill blue"><span className="dot" />Logins: <span className="mono">{stats.logins}</span></div>
            <div className="statPill red"><span className="dot" />Errors: <span className="mono">{stats.errors}</span></div>
          </div>
        </div>

        {err ? (
          <div className="warnLine"><Tag tone="red">Error</Tag> {err}</div>
        ) : null}

        {(!loading && !filtered.length) ? (
          <div className="muted">No activity matches your filters.</div>
        ) : null}

        <div className="activityList">
          {groups.map(g => (
            <section key={g.key} className="activityGroup">
              <div className="activityGroupHead">
                <div className="activityGroupTitle">{g.label}</div>
                <div className="activityGroupTotal mono">{String(g.list.length).padStart(2,'0')}</div>
              </div>

              <div className="activityRows">
                {g.list.map((it) => {
                  const time = fmtHM(it._at);
                  const tone = it._tone;
                  const action = prettyAction(it._type);
                  const hasTarget = Boolean(it._target);
                  const active = expandedKey === it._id;

                  return (
                    <div
                      key={it._id}
                      className={`activityRow ${active ? 'active' : ''}`}
                      onClick={()=>{ setSelected(it); setExpandedKey(it._id); }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e)=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); toggleExpanded(it._id); } }}
                      aria-expanded={active}
                      title="Click to view details"
                    >
                      <div className="activityMain">
                        <div className="activityMainLine">
                          <div className={`activityIcon ${tone}`}>
                            <Icon name={iconForTone(tone)} className="" />
                          </div>

                          <div className="activityTextBlock">
                            <div className="activitySentence">
                              <span className="who">{it._actor}</span>
                              <span className="what">{action}</span>
                              {hasTarget ? <span className="activityDot">•</span> : null}
                              {hasTarget ? <span className="where">{it._target}</span> : null}
                            </div>

                            <div className="activityMeta">
                              <Tag tone={tone}>{it._cat}</Tag>
                              <span className="muted">{it._type}</span>
                            </div>
                          </div>
                        </div>

                        {active ? (
                          <div className="activityDetails" onClick={(e)=>e.stopPropagation()}>
                            <div className="kvGrid">
                              <KV k="Time" v={new Date(it._at).toLocaleString()} />
                              <KV k="User" v={it._actor} />
                              <KV k="Category" v={it._cat} />
                              <KV k="Type" v={it._type} />
                              {it._target ? <KV k="Target" v={it._target} /> : null}
                              {it?.site ? <KV k="Site" v={safeStr(it.site)} /> : null}
                              {it?.lotId ? <KV k="Lot ID" v={safeStr(it.lotId)} mono /> : null}
                              {it?.url ? <KV k="URL" v={safeStr(it.url)} /> : null}
                              {it?.version ? <KV k="Version" v={safeStr(it.version)} mono /> : null}
                              {it?.message ? <KV k="Message" v={safeStr(it.message)} /> : null}
                              <KV k="Raw" v={JSON.stringify(it, null, 2)} mono />
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div className="activityRight">
                        <div className="activityTime mono">{time}</div>
                        <div className="activityChevron" aria-hidden="true">{active ? '▾' : '▸'}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="activityFooter">
          {nextStart != null ? (
            <button className="btn" disabled={loadingMore} onClick={()=>load(false)}>
              {loadingMore ? 'Loading...' : 'Load more'}
            </button>
          ) : (
            <div className="muted">No more results.</div>
          )}
        </div>
      </div>

      {selected ? (
        <div className="drawerOverlay" onClick={()=>setSelected(null)}>
          <div className="drawer" onClick={(e)=>e.stopPropagation()}>
            <div className="drawerHead">
              <div className="drawerTitle">Event details</div>
              <button className="btn" onClick={()=>setSelected(null)}>Close</button>
            </div>
            <div className="drawerMeta">
              <div><span className="muted">Type:</span> <span className="mono">{selected._type}</span></div>
              <div><span className="muted">Actor:</span> <span className="mono">{selected._actor}</span></div>
              {selected._target ? <div><span className="muted">Target:</span> <span className="mono">{selected._target}</span></div> : null}
              <div><span className="muted">Time:</span> <span className="mono">{fmtFull(selected._at)}</span></div>
            </div>
            <pre className="drawerJson">{JSON.stringify(selected._raw ?? selected, null, 2)}</pre>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
