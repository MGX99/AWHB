"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../ui/icons";

const PAGE_SIZE = 100;

function toText(v){
  if(v==null) return "";
  return typeof v === "string" ? v : String(v);
}


function badgeClass(site){
  const s = toText(site).toLowerCase();
  if(s.includes("copart")) return "blue";
  if(s.includes("iaai")) return "purple";
  return "neutral";
}

function toneForSite(site){
  return badgeClass(site);
}

function fmtWhen(ts){
  try{
    const d = new Date(ts);
    if(Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
  }catch{ return ""; }
}

function makeRowKey(it, idx){
  const lot = toText(it.lotNumber || it.lot || it.lotId).trim();
  const ts = it.checkedAt || it.ts || it.when || it.time;
  return `${lot}::${ts || ""}::${idx}`;
}

function usePersistedBool(key, initial=true){
  const [v, setV] = useState(initial);
  useEffect(()=>{
    try{
      const raw = localStorage.getItem(key);
      if(raw === "0") setV(false);
      if(raw === "1") setV(true);
    }catch{}
  }, [key]);
  useEffect(()=>{
    try{ localStorage.setItem(key, v ? "1" : "0"); }catch{}
  }, [key, v]);
  return [v, setV];
}

export default function LotsPanel({ items = [], storageKey = "lots" }){
  const [open, setOpen] = usePersistedBool(`panelOpen:${storageKey}`, true);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    return (items || [])
      .map((it)=>({
        ...it,
        _site: toText(it.site || it.auction || "").trim(),
        _lot: toText(it.lotNumber || it.lot || "").trim(),
        _title: toText(it.title || it.vehicle || it.car || '').trim(),
        _ts: it.checkedAt || it.ts || it.when || it.time,
        _url: it.url || "",
      }))
      .sort((a,b)=> new Date(b._ts).getTime() - new Date(a._ts).getTime());
  }, [items]);

  const filtered = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    if(!qq) return rows;
    return rows.filter(it=>{
      const hay = `${it._site} ${it._lot} ${it._title} ${it._url}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [rows, q]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(start, start + PAGE_SIZE);

  useEffect(()=>{
    if(page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safePage]);


  return (
    <div className="panel">
      <div className="panelHead">
        <div>
          <h2>Recent Checked (Lots)</h2>
          <p className="muted small">{filtered.length} items</p>
        </div>
        <div className="panelActions">
          <button className="btn small" onClick={()=>setOpen(o=>!o)}>{open ? "Hide" : "Show"}</button>
        </div>
      </div>

      {open && (
        <>
          <div className="panelTools">
            <div className="activitySearch" role="search">
              <Icon name="search" className="ico" />
              <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search lots (lot ID, title, site)…" aria-label="Search lots" />
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="muted">No checked items yet.</p>
          ) : (
            <div className="activityRows">
              {pageRows.map((it, idx) => {
                const key = makeRowKey(it, idx + start);
                const siteTone = toneForSite(it._site);
                const title = it._title ? it._title : (it._lot ? `Lot ${it._lot}` : 'Lot');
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
                        <span className="tag tag-neutral">checked</span>
                        {it._url ? <span className="tag tag-neutral">link</span> : null}
                      </div>
                    </div>

                    <div className="activityRight">
                      <div className="activityTime mono">{fmtWhen(it._ts) || '—'}</div>
                      {it._url ? (
                        <a className="activityKebab" href={it._url} target="_blank" rel="noreferrer" title="Open">
                          ▶
                        </a>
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
