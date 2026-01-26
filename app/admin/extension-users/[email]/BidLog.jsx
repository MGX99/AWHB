"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../ui/icons";

const PAGE_SIZE = 100;

function toNum(v){
  if(v==null) return null;
  if(typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[^0-9.\-]/g, "").trim();
  if(!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function fmtMoney(v){
  const n = toNum(v);
  if(n==null) return "—";
  try{ return n.toLocaleString(undefined, { maximumFractionDigits: 0 }); }catch{ return String(n); }
}

function toText(v){
  if(v==null) return "";
  return typeof v === "string" ? v : String(v);
}

function isTestLot(lotId){
  return /^TEST-/i.test(toText(lotId).trim());
}

function fmtWhen(ts){
  try{
    const d = new Date(ts);
    if(Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
  }catch{ return ""; }
}

function relWhen(ts){
  try{
    const d = new Date(ts);
    const ms = Date.now() - d.getTime();
    if(!Number.isFinite(ms)) return "";
    const sec = Math.round(ms/1000);
    if(sec < 60) return `${sec}s ago`;
    const min = Math.round(sec/60);
    if(min < 60) return `${min} minute${min===1?"":"s"} ago`;
    const hr = Math.round(min/60);
    if(hr < 24) return `${hr} hour${hr===1?"":"s"} ago`;
    const day = Math.round(hr/24);
    return `${day} day${day===1?"":"s"} ago`;
  }catch{ return ""; }
}

function toneForSite(site){
  const s = toText(site).toLowerCase();
  if(s.includes("copart")) return "blue";
  if(s.includes("iaai")) return "purple";
  return "neutral";
}

export default function BidLog({ items = [], storageKey = "bids" }){
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(true);
  const [q, setQ] = useState('');

  // Persist collapse state per user
  useEffect(()=>{
    try{
      const raw = localStorage.getItem(`panelOpen:${storageKey}`);
      if(raw === "0") setOpen(false);
      if(raw === "1") setOpen(true);
    }catch{}
  }, [storageKey]);
  useEffect(()=>{
    try{ localStorage.setItem(`panelOpen:${storageKey}`, open ? "1" : "0"); }catch{}
  }, [storageKey, open]);

  const rows = useMemo(() => {
    const norm = (Array.isArray(items) ? items : []).map((it) => {
      const _site = toText(it.site || it.auction || it._site || "").trim();
      const _lot  = toText(it.lotId || it.lotNumber || it.lot || it._lot || "").trim();
      const _ts   = it.ts || it.time || it.when || it._ts;
      const _title = toText(it.title || it.car || it.vehicle || it._title || "").trim();

      let curr = toNum(it.currentBid ?? it.currBid ?? it.curr ?? it.current ?? it.bidCurrent ?? it._curr);
      let max  = toNum(it.maxBid ?? it.maximumBid ?? it.max ?? it.bidMax ?? it._max);
      if(curr != null && max != null && curr > max){
        const tmp = curr; curr = max; max = tmp;
      }

      return { ...it, _site, _lot, _ts, _title, _curr: curr, _max: max };
    });

    const sorted = norm
      .filter(Boolean)
      .sort((a,b)=> new Date(b._ts).getTime() - new Date(a._ts).getTime());

    const sTab = tab;
    if(sTab === "copart") return sorted.filter(r => r._site.toLowerCase().includes("copart"));
    if(sTab === "iaai") return sorted.filter(r => r._site.toLowerCase().includes("iaai"));
    if(sTab === "test") return sorted.filter(r => isTestLot(r._lot));
    return sorted;
  }, [items, tab]);

  const filtered = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    if(!qq) return rows;
    return rows.filter(it => {
      const hay = `${it._site} ${it._lot} ${it._title} ${it.url || ''} ${it._curr ?? ''} ${it._max ?? ''}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [rows, q]);

  // Reset pagination when filters change
  useEffect(()=>{ setPage(1); }, [tab, q]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(start, start + PAGE_SIZE);

  useEffect(()=>{
    if(page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safePage]);

  const keyFor = (it, idx) => {
    const lot = toText(it._lot).trim();
    const ts = it._ts || "";
    return `${lot}::${ts}::${idx}`;
  };

  return (
    <div className="bidLog">
      <div className="panelHead">
        <div>
          <h2>Bid Log</h2>
          <p className="muted small">{filtered.length} items</p>
        </div>
        <div className="panelActions">
          <button className="btn small" onClick={()=>setOpen(o=>!o)}>{open ? "Hide" : "Show"}</button>
        </div>
      </div>

      {open && (
        <>
          <div className="bidLogTop">
            <div className="tabs">
              <button className={tab==="all"?"tab active":"tab"} onClick={()=>setTab("all")}>All</button>
              <button className={tab==="copart"?"tab active":"tab"} onClick={()=>setTab("copart")}>Copart</button>
              <button className={tab==="iaai"?"tab active":"tab"} onClick={()=>setTab("iaai")}>IAAI</button>
              <button className={tab==="test"?"tab active":"tab"} onClick={()=>setTab("test")}>Test</button>
            </div>

            <div className="activitySearch" role="search">
              <Icon name="search" className="ico" />
              <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search bids (lot, car, amount)…" aria-label="Search bids" />
            </div>
          </div>

          {pageRows.length === 0 ? (
            <p className="muted">No bids yet.</p>
          ) : (
            <div className="activityRows">
              {pageRows.map((it, idx) => {
                const key = keyFor(it, idx + start);
                const siteTone = toneForSite(it._site);
                const title = it._title ? it._title : (it._lot ? `Lot ${it._lot}` : 'Bid');
                const test = isTestLot(it._lot);
                return (
                  <div className="activityRow" key={key}>
                    <div className="userIcon">
                      <Icon name="activity" className="ico" />
                    </div>

                    <div className="activityMain">
                      <div className="activityTitle">
                        <div className="activityText" title={title}>{title}</div>
                        {it._lot ? (<><span className="activityDot">•</span><div className="activityTarget" title={it._lot}>{it._lot}</div></>) : null}
                      </div>

                      <div className="activityMeta">
                        <span className={`tag tag-${siteTone}`}>{it._site || '—'}</span>
                        {test ? <span className="tag tag-red">TEST</span> : null}
                        <span className="tag tag-cyan">curr <span className="mono">{fmtMoney(it._curr)}</span></span>
                        <span className="tag tag-purple">max <span className="mono">{fmtMoney(it._max)}</span></span>
                        <span className="muted small">{relWhen(it._ts)}</span>
                      </div>
                    </div>

                    <div className="activityRight">
                      <div className="activityTime mono">{fmtWhen(it._ts) || '—'}</div>
                      {it.url ? (
                        <a className="activityKebab" href={it.url} target="_blank" rel="noreferrer" title="Open">▶</a>
                      ) : (
                        <div className="activityKebab" title="No link">—</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filtered.length > PAGE_SIZE && (
            <div className="pager">
              <button className="btn small" onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={safePage<=1}>Prev</button>
              <div className="muted small">Page {safePage} / {totalPages} • Showing {start+1}–{Math.min(start+PAGE_SIZE, filtered.length)} of {filtered.length}</div>
              <button className="btn small" onClick={()=>setPage(p=>Math.min(totalPages,p+1))} disabled={safePage>=totalPages}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
