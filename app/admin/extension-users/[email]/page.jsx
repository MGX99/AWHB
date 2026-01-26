'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePolling } from '../../../ui/usePolling';

import AdminShell from '../../../ui/AdminShell';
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

function fmtTime(ms){
  if(!ms) return '—';
  const d = new Date(ms);
  return isNaN(d.getTime()) ? String(ms) : d.toLocaleString();
}

function toMs(v){
  if(!v) return 0;
  if(typeof v === 'number') return v;
  // ISO string or other
  const d = new Date(v);
  const t = d.getTime();
  return isNaN(t) ? 0 : t;
}

function pickTs(x){
  return (
    toMs(x?.checkedAt) ||
    toMs(x?.receivedAt) ||
    toMs(x?.sentAt) ||
    toMs(x?.createdAt) ||
    toMs(x?.time) ||
    toMs(x?.ts) ||
    toMs(x?.at) ||
    toMs(x?.updatedAt) ||
    toMs(x?.lastSeen) ||
    toMs(x?.last_seen) ||
    0
  );
}

function parseFromUrl(url){
  try{
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const slug = parts[parts.length-1] || '';
    return slug;
  }catch{
    const m = String(url||'').split('?')[0].split('/').filter(Boolean);
    return m[m.length-1] || '';
  }
}

function extractLocationFromUrl(url){
  if(!url) return '';
  const slug = parseFromUrl(url);
  const tokens = slug.split('-').filter(Boolean);
  const y = tokens.find(t => /^(19\d{2}|20\d{2})$/.test(t));
  if(!y) return '';
  const yi = tokens.indexOf(y);
  // Heuristic: location tends to be the last 1-3 tokens after the core make/model
  // Example: clean-title-2010-toyota-rav4-ct-hartford -> CT HARTFORD
  const tail = tokens.slice(Math.max(tokens.length - 3, yi + 2));
  const loc = tail.join(' ').replace(/\s+/g,' ').trim();
  // Avoid obviously-non-location tails
  if(!loc) return '';
  if(/^(clean|salvage|title|run|drive|enhanced)/i.test(loc)) return '';
  return loc;
}

function vehicleSummary(x){
  const url = x?.url || '';
  const title = String(x?.title || x?.vehicle || x?.name || '').trim();
  const engine = String(x?.engine || x?.data?.engine || x?.vehicleData?.engine || '').trim();
  const loc = String(x?.location || x?.yard || x?.data?.location || x?.data?.yard || '').trim();

  let year = '';
  let name = '';

  // 1) From title: "2016 BMW 528 XI"
  const m1 = title.match(/\b(19\d{2}|20\d{2})\b/);
  if(m1){
    year = m1[1];
    name = title.replace(m1[0], '').replace(/\s+/g,' ').trim();
  }

  // 2) From URL slug if title missing/weak
  if(!name && url){
    const slug = parseFromUrl(url);
    const tokens = slug.split('-').filter(Boolean);
    const y = tokens.find(t => /^(19\d{2}|20\d{2})$/.test(t));
    if(y){
      year = year || y;
      const yi = tokens.indexOf(y);
      // remove trailing location-like tokens (state/city)
      const core = tokens.slice(yi+1, Math.min(tokens.length, yi+6));
      name = core.join(' ').replace(/\s+/g,' ').trim();
    }else{
      name = slug.replace(/-/g,' ').trim();
    }
  }

  // 3) Fallback name
  if(!name) name = x?.lotNumber ? `Lot ${x.lotNumber}` : '—';

  const location = (loc || extractLocationFromUrl(url)).replace(/-/g,' ').trim();
  return { year, name, engine, url, location };
}

function rangeCutoff(range){
  const now = Date.now();
  if(range === '24h') return now - 24*60*60*1000;
  if(range === '7d') return now - 7*24*60*60*1000;
  if(range === '30d') return now - 30*24*60*60*1000;
  if(range === '365d') return now - 365*24*60*60*1000;
  return 0; // all
}

function withinRange(x, range){
  const cut = rangeCutoff(range);
  if(!cut) return true;
  const t = pickTs(x);
  // If we can't infer a timestamp, do not hide the row (prevents "empty" tables).
  if(!t) return true;
  return t >= cut;
}

function Section({ title, badge, open, onToggle, children, right }){
  return (
    <div className="card sectionCard">
      <div className="secHead">
        <button className="secToggle" onClick={onToggle} aria-expanded={open}>
          <span className="secChevron">{open ? '▾' : '▸'}</span>
          <span>{title}</span>
          {badge ? <span className="pill soft">{badge}</span> : null}
        </button>
        <div className="secRight">{right}</div>
      </div>
      {open ? <div className="secBody">{children}</div> : null}
    </div>
  );
}

export default function UserDetails({ params }){
  const email = decodeURIComponent(params?.email || '');
  const [user, setUser] = useState(null);
  const [lots, setLots] = useState([]);
  const [review, setReview] = useState([]);
  const [bids, setBids] = useState([]);
  // Default: last 24 hours
  const [range, setRange] = useState('24h');
  const [live, setLive] = usePersistedBool('ui:userDetails:live', true);

  // Pagination (server-side): avoid hard 100-item cap
  const PAGE_SIZE = 500;
  const [lotsMeta, setLotsMeta] = useState({ total: 0, nextOffset: 0, hasMore: false, loading: false });
  const [reviewMeta, setReviewMeta] = useState({ total: 0, nextOffset: 0, hasMore: false, loading: false });
  const [bidsMeta, setBidsMeta] = useState({ total: 0, nextOffset: 0, hasMore: false, loading: false });

  const [openLots, setOpenLots] = useState(true);
  const [openReview, setOpenReview] = useState(false);
  const [openBids, setOpenBids] = useState(false);

  const loadChunk = async (kind, offset, append) => {
    const base = '/api/ext/admin/' + kind + '?email=' + encodeURIComponent(email) + '&limit=' + PAGE_SIZE + '&offset=' + Math.max(0, offset || 0);
    const data = await fetch(base).then(r => r.json()).catch(() => null);
    return data;
  };

  const loadLotsMore = async (reset=false) => {
    setLotsMeta(m => ({ ...m, loading: true }));
    const off = reset ? 0 : (lotsMeta.nextOffset || 0);
    const data = await loadChunk('list-lots', off);
    const items = data?.items || [];
    setLots(prev => reset ? items : [...prev, ...items]);
    setLotsMeta({ total: data?.total || 0, nextOffset: data?.nextOffset || (off + items.length), hasMore: !!data?.hasMore, loading: false });
  };

  const loadReviewMore = async (reset=false) => {
    setReviewMeta(m => ({ ...m, loading: true }));
    const off = reset ? 0 : (reviewMeta.nextOffset || 0);
    const data = await loadChunk('list-review', off);
    const items = data?.items || [];
    setReview(prev => reset ? items : [...prev, ...items]);
    setReviewMeta({ total: data?.total || 0, nextOffset: data?.nextOffset || (off + items.length), hasMore: !!data?.hasMore, loading: false });
  };

  const loadBidsMore = async (reset=false) => {
    setBidsMeta(m => ({ ...m, loading: true }));
    const off = reset ? 0 : (bidsMeta.nextOffset || 0);
    const data = await loadChunk('list-bids', off);
    const items = data?.items || [];
    setBids(prev => reset ? items : [...prev, ...items]);
    setBidsMeta({ total: data?.total || 0, nextOffset: data?.nextOffset || (off + items.length), hasMore: !!data?.hasMore, loading: false });
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      const u = await fetch('/api/ext/admin/get-user?email=' + encodeURIComponent(email)).then(r => r.json()).catch(() => null);
      if(!mounted) return;
      setUser(u?.user || null);

      // Reset lists and load first page for each
      setLots([]); setReview([]); setBids([]);
      setLotsMeta({ total:0, nextOffset:0, hasMore:false, loading:false });
      setReviewMeta({ total:0, nextOffset:0, hasMore:false, loading:false });
      setBidsMeta({ total:0, nextOffset:0, hasMore:false, loading:false });
      await Promise.all([loadLotsMore(true), loadReviewMore(true), loadBidsMore(true)]);
    })();
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  // Live polling: refresh the user + the currently open section(s)
  usePolling(async () => {
    try{
      const u = await fetch('/api/ext/admin/get-user?email=' + encodeURIComponent(email), { cache:'no-store', credentials:'same-origin' })
        .then(r => r.json())
        .catch(() => null);
      setUser(u?.user || null);
      // Refresh only what the admin is currently viewing (keeps it lightweight)
      if(openLots) await loadLotsMore(true);
      if(openReview) await loadReviewMore(true);
      if(openBids) await loadBidsMore(true);
    }catch{
      // ignore
    }
  }, { enabled: live, interval: 15000, immediate: false });

  const refreshNow = async () => {
    try{
      const u = await fetch('/api/ext/admin/get-user?email=' + encodeURIComponent(email), { cache:'no-store', credentials:'same-origin' })
        .then(r => r.json())
        .catch(() => null);
      setUser(u?.user || null);
      if(openLots) await loadLotsMore(true);
      if(openReview) await loadReviewMore(true);
      if(openBids) await loadBidsMore(true);
    }catch{
      // ignore
    }
  };

  const lotsF = useMemo(() => (lots||[]).filter(x=>withinRange(x, range)), [lots, range]);
  const reviewF = useMemo(() => (review||[]).filter(x=>withinRange(x, range)), [review, range]);
  const bidsF = useMemo(() => (bids||[]).filter(x=>withinRange(x, range)), [bids, range]);


  const lotsTotal = lotsMeta?.total || 0;
  const lotsHasMore = !!lotsMeta?.hasMore;
  const lotsLoading = !!lotsMeta?.loading;
  const reviewTotal = reviewMeta?.total || 0;
  const reviewHasMore = !!reviewMeta?.hasMore;
  const reviewLoading = !!reviewMeta?.loading;
  const bidsTotal = bidsMeta?.total || 0;
  const bidsHasMore = !!bidsMeta?.hasMore;
  const bidsLoading = !!bidsMeta?.loading;

  const RangeBar = (
    <div className="rangeBar">
      {[
        ['24h','Last 24h'],
        ['7d','Last week'],
        ['30d','Last month'],
        ['365d','Last year'],
        ['all','All'],
      ].map(([k, label]) => (
        <button
          key={k}
          className={'pill btnPill ' + (range===k ? 'active':'')}
          onClick={() => setRange(k)}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <AdminShell title="User details" subtitle={email}>
      <div className="page">
      <div className="pageHead">
        <div className="pageTitleBlock">
          <img className="pageLogo" src="/awad-logo.png" alt="HelPer 002F Anwar Wahran" />
          <div>
            <div className="h1">Account</div>
            <div className="muted small">{email}</div>
          </div>
        </div>
        <div className="row pageActions">
          {RangeBar}
          <button className="btn btn-ghost" type="button" onClick={refreshNow}>Refresh</button>
          <button
            className={`btn ${live ? 'blue' : 'btn-ghost'}`}
            type="button"
            onClick={() => setLive(v => !v)}
            title="Auto refresh every 15 seconds"
          >
            Live: {live ? 'ON' : 'OFF'}
          </button>
          <Link className="btn ghost" href="/admin/extension-users">Back</Link>
        </div>
      </div>

      <div className="grid cols3">
        <div className="card mini">
          <div className="k">Name</div>
          <div className="v">{user?.name || '—'}</div>
          <div className="muted small">{user?.email || email}</div>
        </div>
        <div className="card mini">
          <div className="k">Status</div>
          <div className="v">{user?.online ? 'ONLINE' : 'OFFLINE'}</div>
          <div className="muted small">Last seen: {fmtTime(toMs(user?.lastSeen || user?.last_seen))}</div>
        </div>
        <div className="card mini">
          <div className="k">Created</div>
          <div className="v">{fmtTime(toMs(user?.createdAt || user?.created_at))}</div>
          <div className="muted small">Active: {user?.active ? 'Yes' : 'No'}</div>
        </div>
      </div>

      <div className="stack">
        <Section
          title="Recent checked (Lots)"
          badge={lotsF.length ? String(lotsF.length) : ''}
          open={openLots}
          onToggle={() => setOpenLots(v=>!v)}
        >
          <div className="tableWrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th style={{width:170}}>Time</th>
                  <th>Vehicle</th>
                  <th style={{width:90}}>Site</th>
                </tr>
              </thead>
              <tbody>
                {lotsF.map((x, i) => {
                  const t = pickTs(x);
                  const v = vehicleSummary(x);
                  return (
                    <tr key={i}>
                      <td className="mono small" data-label="Time">{fmtTime(t)}</td>
                      <td data-label="Vehicle">
                        <div className="vehLine">
                          {v.year ? <span className="vehYear">{v.year}</span> : null}
                          {v.url ? (
                            <a className="vehName" href={v.url} target="_blank" rel="noreferrer">{v.name}</a>
                          ) : (
                            <span className="vehName">{v.name}</span>
                          )}
                          {v.engine ? <span className="vehEngine">{v.engine}</span> : null}
                        </div>
                        <div className="vehMeta">
                          {x?.lotNumber ? <span className="muted small">Lot: <span className="mono">{x.lotNumber}</span></span> : null}
                          {v.location ? <span className="locPill">Location: {v.location}</span> : null}
                        </div>
                      </td>
                      <td className="small" data-label="Site">{x?.site || x?.auction || 'copart'}</td>
                    </tr>
                  );
                })}
                {(!lotsF.length) ? <tr><td colSpan={3} className="muted">No lots in this range.</td></tr> : null}
              </tbody>
            </table>

            {(lotsHasMore || lotsLoading) ? (
              <div className="moreBar">
                <button
                  className="btn small"
                  onClick={loadLotsMore}
                  disabled={lotsLoading || !lotsHasMore}
                >
                  {lotsLoading ? 'Loading…' : `Load more (${Math.max(0, lotsTotal - lots.length)} left)`}
                </button>
                {lotsTotal ? <span className="muted small">Showing {lots.length} / {lotsTotal}</span> : null}
              </div>
            ) : (
              lotsTotal ? <div className="moreBar"><span className="muted small">Showing {lots.length} / {lotsTotal}</span></div> : null
            )}
          </div>
        </Section>

        <Section
          title="Review queue"
          badge={reviewF.length ? String(reviewF.length) : ''}
          open={openReview}
          onToggle={() => setOpenReview(v=>!v)}
        >
          <div className="tableWrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th style={{width:170}}>Time</th>
                  <th>Vehicle / Note</th>
                  <th style={{width:90}}>Site</th>
                </tr>
              </thead>
              <tbody>
                {reviewF.map((x, i) => {
                  const t = pickTs(x);
                  const v = vehicleSummary(x);
                  const note = String(x?.note || x?.message || '').trim();
                  return (
                    <tr key={i}>
                      <td className="mono small" data-label="Time">{fmtTime(t)}</td>
                      <td data-label="Vehicle / Note">
                        <div className="vehLine">
                          {v.year ? <span className="vehYear">{v.year}</span> : null}
                          {v.url ? (
                            <a className="vehName" href={v.url} target="_blank" rel="noreferrer">{v.name}</a>
                          ) : (
                            <span className="vehName">{v.name}</span>
                          )}
                          {v.engine ? <span className="vehEngine">{v.engine}</span> : null}
                        </div>
                        {note ? <div className="noteBig">{note}</div> : null}
                        <div className="vehMeta">
                          {x?.lotNumber ? <span className="muted small">Lot: <span className="mono">{x.lotNumber}</span></span> : null}
                          {v.location ? <span className="locPill">Location: {v.location}</span> : null}
                        </div>
                      </td>
                      <td className="small" data-label="Site">{x?.site || x?.auction || 'copart'}</td>
                    </tr>
                  );
                })}
                {(!reviewF.length) ? <tr><td colSpan={3} className="muted">No review items in this range.</td></tr> : null}
              </tbody>
            </table>

            {(reviewHasMore || reviewLoading) ? (
              <div className="moreBar">
                <button
                  className="btn small"
                  onClick={loadReviewMore}
                  disabled={reviewLoading || !reviewHasMore}
                >
                  {reviewLoading ? 'Loading…' : `Load more (${Math.max(0, reviewTotal - review.length)} left)`}
                </button>
                {reviewTotal ? <span className="muted small">Showing {review.length} / {reviewTotal}</span> : null}
              </div>
            ) : (
              reviewTotal ? <div className="moreBar"><span className="muted small">Showing {review.length} / {reviewTotal}</span></div> : null
            )}
          </div>
        </Section>

        <Section
          title="Bids"
          badge={bidsF.length ? String(bidsF.length) : ''}
          open={openBids}
          onToggle={() => setOpenBids(v=>!v)}
        >
          <div className="tableWrap">
            <table className="table compact">
              <thead>
                <tr>
                  <th style={{width:170}}>Time</th>
                  <th>Vehicle</th>
                  <th style={{width:200}}>Values</th>
                </tr>
              </thead>
              <tbody>
                {bidsF.map((x, i) => {
                  const t = pickTs(x);
                  const v = vehicleSummary(x);
                  return (
                    <tr key={i}>
                      <td className="mono small" data-label="Time">{fmtTime(t)}</td>
                      <td data-label="Vehicle">
                        <div className="vehLine">
                          {v.year ? <span className="vehYear">{v.year}</span> : null}
                          {v.url ? (
                            <a className="vehName" href={v.url} target="_blank" rel="noreferrer">{v.name}</a>
                          ) : (
                            <span className="vehName">{v.name}</span>
                          )}
                          {v.engine ? <span className="vehEngine">{v.engine}</span> : null}
                        </div>
                        {x?.lotNumber ? <div className="muted small">Lot: {x.lotNumber}</div> : null}
                      </td>
                      <td className="mono small" data-label="Values">cur: {x?.currentBid ?? '—'} • max: {x?.maxBid ?? '—'}</td>
                    </tr>
                  );
                })}
                {(!bidsF.length) ? <tr><td colSpan={3} className="muted">No bids in this range.</td></tr> : null}
              </tbody>
            </table>

            {(bidsHasMore || bidsLoading) ? (
              <div className="moreBar">
                <button
                  className="btn small"
                  onClick={loadBidsMore}
                  disabled={bidsLoading || !bidsHasMore}
                >
                  {bidsLoading ? 'Loading…' : `Load more (${Math.max(0, bidsTotal - bids.length)} left)`}
                </button>
                {bidsTotal ? <span className="muted small">Showing {bids.length} / {bidsTotal}</span> : null}
              </div>
            ) : (
              bidsTotal ? <div className="moreBar"><span className="muted small">Showing {bids.length} / {bidsTotal}</span></div> : null
            )}
          </div>
        </Section>
      </div>
    </div>
    </AdminShell>
  );
}