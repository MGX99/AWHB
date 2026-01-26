"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../ui/icons";

const PAGE_SIZE = 100;

function toText(v){
  if(v==null) return "";
  return typeof v === "string" ? v : String(v);
}

function toneForSite(site){
  const s = toText(site).toLowerCase();
  if(s.includes("copart")) return "blue";
  if(s.includes("iaai")) return "purple";
  return "neutral";
}

function fmtWhen(ts){
  try{
    const d = new Date(ts);
    if(Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
  }catch{ return ""; }
}

function makeRowKey(it){
  const lot = toText(it.lotNumber || it.lot || it.lotId).trim();
  const ts = it.sentAt || it.ts || it.when || it.time;
  // Stable key so "done" state survives sorting/paging.
  return `${lot}::${ts || ""}`;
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

export default function ReviewPanel({ items = [], storageKey = "review" }){
  const [open, setOpen] = usePersistedBool(`panelOpen:${storageKey}`, true);
  const [doneOpen, setDoneOpen] = usePersistedBool(`panelOpen:${storageKey}:done`, false);

  const [page, setPage] = useState(1);
  const [donePage, setDonePage] = useState(1);
  const [q, setQ] = useState('');
  const [done, setDone] = useState(() => new Set());

  // Persist done-set locally per user/profile.
  useEffect(()=>{
    try{
      const raw = localStorage.getItem(`reviewDone:${storageKey}`);
      if(!raw) return;
      const arr = JSON.parse(raw);
      if(Array.isArray(arr)) setDone(new Set(arr.map(toText)));
    }catch{}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(()=>{
    try{ localStorage.setItem(`reviewDone:${storageKey}`, JSON.stringify(Array.from(done))); }catch{}
  }, [done, storageKey]);

  const rows = useMemo(() => {
    return (items || [])
      .map((it)=>({
        ...it,
        _site: toText(it.site || it.auction || "").trim(),
        _lot: toText(it.lotNumber || it.lot || "").trim(),
        _title: toText(it.title || it.vehicle || it.car || '').trim(),
        _ts: it.sentAt || it.ts || it.when || it.time,
        _note: toText(it.note || "").trim(),
        _url: it.url || "",
      }))
      .sort((a,b)=> new Date(b._ts).getTime() - new Date(a._ts).getTime());
  }, [items]);

  const filtered = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    if(!qq) return rows;
    return rows.filter(it=>{
      const hay = `${it._site} ${it._lot} ${it._title} ${it._note} ${it._url}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [rows, q]);

  const pendingRows = useMemo(() => filtered.filter(it => !done.has(makeRowKey(it))), [filtered, done]);
  const doneRows = useMemo(() => filtered.filter(it => done.has(makeRowKey(it))), [filtered, done]);

  const totalPages = Math.max(1, Math.ceil(pendingRows.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = pendingRows.slice(start, start + PAGE_SIZE);

  const doneTotalPages = Math.max(1, Math.ceil(doneRows.length / PAGE_SIZE));
  const doneSafePage = Math.min(Math.max(donePage, 1), doneTotalPages);
  const doneStart = (doneSafePage - 1) * PAGE_SIZE;
  const donePageRows = doneRows.slice(doneStart, doneStart + PAGE_SIZE);

  useEffect(()=>{
    if(page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safePage]);
  useEffect(()=>{
    if(donePage !== doneSafePage) setDonePage(doneSafePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneSafePage]);
  useEffect(()=>{ setPage(1); setDonePage(1); }, [q]);

  function markDone(it){
    const k = makeRowKey(it);
    setDone(prev => {
      const next = new Set(prev);
      next.add(k);
      return next;
    });
  }

  function undoDone(it){
    const k = makeRowKey(it);
    setDone(prev => {
      const next = new Set(prev);
      next.delete(k);
      return next;
    });
  }

  return (
    <div className="panel">
      <div className="panelHead">
        <div>
          <h2>Review Queue (Sent from Extension)</h2>
          <p className="muted small">{pendingRows.length} pending • {doneRows.length} done</p>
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
              <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search queue (lot, note, site)…" aria-label="Search review queue" />
            </div>
          </div>

          {pendingRows.length === 0 ? (
            <p className="muted">No pending review items.</p>
          ) : (
            <div className="activityRows">
              {pageRows.map(it => {
                const siteTone = toneForSite(it._site);
                const title = it._title ? it._title : (it._lot ? `Lot ${it._lot}` : 'Lot');
                return (
                  <div className="activityRow" key={makeRowKey(it)}>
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
                        <span className="tag tag-cyan">queue</span>
                        {it._note ? <span className="tag tag-neutral" title={it._note}>note</span> : null}
                        {it._note ? <span className="muted small" style={{overflowWrap:'anywhere'}}>{it._note}</span> : null}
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
                      <button className="btn btn-ghost" type="button" onClick={()=>markDone(it)} title="Mark done">Done</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pendingRows.length > PAGE_SIZE && (
            <div className="pager">
              <button className="btn small" onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={safePage<=1}>Prev</button>
              <div className="muted small">Page {safePage} / {totalPages} • Showing {start+1}–{Math.min(start+PAGE_SIZE, pendingRows.length)} of {pendingRows.length}</div>
              <button className="btn small" onClick={()=>setPage(p=>Math.min(totalPages,p+1))} disabled={safePage>=totalPages}>Next</button>
            </div>
          )}
        </>
      )}

      <div className="panel" style={{ marginTop: 14 }}>
        <div className="panelHead">
          <div>
            <h2>Reviewed (Done)</h2>
            <p className="muted small">{doneRows.length} items</p>
          </div>
          <div className="panelActions">
            <button className="btn small" onClick={()=>setDoneOpen(o=>!o)}>{doneOpen ? "Hide" : "Show"}</button>
          </div>
        </div>

        {doneOpen && (
          <>
            {doneRows.length === 0 ? (
              <p className="muted">No reviewed items yet.</p>
            ) : (
              <div className="activityRows">
                {donePageRows.map(it => {
                  const siteTone = toneForSite(it._site);
                  const title = it._title ? it._title : (it._lot ? `Lot ${it._lot}` : 'Lot');
                  return (
                    <div className="activityRow" key={`done:${makeRowKey(it)}`}>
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
                          <span className="tag tag-purple">done</span>
                          {it._note ? <span className="muted small" style={{overflowWrap:'anywhere'}}>{it._note}</span> : null}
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
                        <button className="btn btn-ghost" type="button" onClick={()=>undoDone(it)} title="Undo">Undo</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {doneRows.length > PAGE_SIZE && (
              <div className="pager">
                <button className="btn small" onClick={()=>setDonePage(p=>Math.max(1,p-1))} disabled={doneSafePage<=1}>Prev</button>
                <div className="muted small">Page {doneSafePage} / {doneTotalPages} • Showing {doneStart+1}–{Math.min(doneStart+PAGE_SIZE, doneRows.length)} of {doneRows.length}</div>
                <button className="btn small" onClick={()=>setDonePage(p=>Math.min(doneTotalPages,p+1))} disabled={doneSafePage>=doneTotalPages}>Next</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
