'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '../../ui/icons';
import { usePolling } from '../../ui/usePolling';
import AdminShell from '../../ui/AdminShell';

function safeStr(v, fallback='—'){
  const s = String(v ?? '').trim();
  return s ? s : fallback;
}

function fmtWhen(ts){
  try{
    const d = new Date(ts);
    if(Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString();
  }catch{
    return '—';
  }
}

function usePersistedBool(key, initial=false){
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

function StatPill({ tone='neutral', label, value }){
  return (
    <div className={`statPill ${tone}`}>
      <span className="dot" />{label}: <span className="mono">{value}</span>
    </div>
  );
}

export default function ExtensionUsers(){
  // Create user
  const [createOpen, setCreateOpen] = usePersistedBool('ui:users:createOpen', false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');

  // UX + data
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedEmails, setSelectedEmails] = useState({});
  const selectedList = useMemo(()=> Object.keys(selectedEmails).filter(k=>selectedEmails[k]), [selectedEmails]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // All | ONLINE | OFFLINE
  const [activeFilter, setActiveFilter] = useState('All'); // All | ACTIVE | DISABLED
  const [live, setLive] = usePersistedBool('ui:users:live', true);
  const [reveal, setReveal] = useState({}); // { [email]: tempPassword }
  const [edit, setEdit] = useState(null); // { currentEmail, name, email, active }

  async function load(){
    try{
      const r = await fetch('/api/ext/admin/list-users', { cache:'no-store', credentials:'same-origin' });
      const j = await r.json().catch(()=>({}));
      if(r.ok) setUsers(Array.isArray(j?.users) ? j.users : []);
    }catch{
      setUsers([]);
    }
  }

  useEffect(()=>{ load(); }, []);

  // Live polling (no page refresh needed)
  usePolling(load, { enabled: live && !busy, interval: 15000, immediate: false });

  async function createUser(e){
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/ext/admin/create-user', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ name, email, password: pass })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || 'Failed');
      setName('');
      setEmail('');
      setPass('');
      setMsg('User created.');
      await load();
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  async function resetPassword(em){
    if(!confirm(`Reset password for ${em}?`)) return;
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/ext/admin/reset-password', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ email: em })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || 'Failed');
      setReveal(prev => ({ ...prev, [em]: j.newPassword }));
      setMsg('Temporary password generated (shown in the row).');
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  async function deleteUser(em){
    if(!confirm(`Delete user ${em}? This cannot be undone.`)) return;
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/ext/admin/delete-user', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ email: em })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || 'Failed');
      setReveal(prev => {
        const copy = { ...prev };
        delete copy[em];
        return copy;
      });
      setMsg('User deleted.');
      await load();
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  async function forceLogout(em){
    if(!confirm(`Force logout for ${em}? The user will be required to log in again.`)) return;
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/ext/admin/force-logout', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body: JSON.stringify({ email: em })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || 'Failed');
      setMsg('Force logout sent. The user will be logged out on next ping / action (within ~30 seconds).');
      await load();
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  // Selection helpers
  function toggleSelect(em){
    const key = String(em || '').toLowerCase();
    if(!key) return;
    setSelectedEmails(prev => ({ ...prev, [key]: !prev[key] }));
  }

  function clearSelection(){
    setSelectedEmails({});
  }

  async function bulkForceLogout(){
    if(!selectedList.length) return;
    if(!confirm(`Force logout for ${selectedList.length} user(s)?`)) return;
    setBusy(true);
    setMsg('');
    try{
      // Run sequentially to avoid rate limits
      for(const em of selectedList){
        await fetch('/api/ext/admin/force-logout', {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          credentials:'same-origin',
          body: JSON.stringify({ email: em })
        });
      }
      setMsg(`Force logout sent for ${selectedList.length} user(s).`);
      clearSelection();
      await load();
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  async function bulkSetActive(active){
    if(!selectedList.length) return;
    if(!confirm(`${active ? 'Enable' : 'Disable'} ${selectedList.length} user(s)?`)) return;
    setBusy(true);
    setMsg('');
    try{
      for(const em of selectedList){
        await fetch('/api/ext/admin/update-user', {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          credentials:'same-origin',
          body: JSON.stringify({ email: em, active: !!active })
        });
      }
      setMsg(`${active ? 'Enabled' : 'Disabled'} ${selectedList.length} user(s).`);
      clearSelection();
      await load();
    }catch(err){
      setMsg(String(err?.message || err));
    }finally{
      setBusy(false);
    }
  }

  const enriched = useMemo(()=>{
    return (Array.isArray(users) ? users : []).map((u, idx)=>{
      const em = safeStr(u?.email, '');
      const nm = safeStr(u?.name, em || 'User');
      const online = String(u?.status || '').toUpperCase() === 'ONLINE';
      const active = !!u?.active;
      const createdAt = u?.createdAt || u?.created || u?.created_at;
      const sessionVersion = Number(u?.sessionVersion || 1);
      return {
        ...u,
        _key: em || String(idx),
        _email: em,
        _name: nm,
        _online: online,
        _active: active,
        _createdAt: createdAt,
        _sessionVersion: sessionVersion,
        _cars: Number(u?.carsLen ?? 0),
        _lots: Number(u?.lotsLen ?? 0),
      };
    }).sort((a,b)=> a._name.localeCompare(b._name));
  }, [users]);

  const stats = useMemo(()=>{
    const s = { total: enriched.length, online:0, offline:0, active:0, disabled:0 };
    for(const u of enriched){
      if(u._online) s.online++; else s.offline++;
      if(u._active) s.active++; else s.disabled++;
    }
    return s;
  }, [enriched]);

  const filtered = useMemo(()=>{
    const qq = q.trim().toLowerCase();
    return enriched.filter(u=>{
      if(statusFilter !== 'All'){
        if(statusFilter === 'ONLINE' && !u._online) return false;
        if(statusFilter === 'OFFLINE' && u._online) return false;
      }
      if(activeFilter !== 'All'){
        if(activeFilter === 'ACTIVE' && !u._active) return false;
        if(activeFilter === 'DISABLED' && u._active) return false;
      }
      if(!qq) return true;
      const hay = `${u._name} ${u._email}`.toLowerCase();
      return hay.includes(qq);
    });
  }, [enriched, q, statusFilter, activeFilter]);

  return (
    <AdminShell title="App users" subtitle={`${filtered.length} shown • ${enriched.length} total`}>
    <main className="adminPage">
      <div className="activityWrap">
        <div className="activityControls">
          <div className="activityControlsLeft">
            <div className="activitySearch" role="search">
              <Icon name="search" className="ico" />
              <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search users (name or email)…" aria-label="Search users" />
            </div>

            <div className="activityFilters">
              <select value={statusFilter} onChange={(e)=>setStatusFilter(e.target.value)} aria-label="Filter by online status">
                <option value="All">All</option>
                <option value="ONLINE">Online</option>
                <option value="OFFLINE">Offline</option>
              </select>

              <select value={activeFilter} onChange={(e)=>setActiveFilter(e.target.value)} aria-label="Filter by active status">
                <option value="All">All users</option>
                <option value="ACTIVE">Active only</option>
                <option value="DISABLED">Disabled only</option>
              </select>

              <button className="btn btn-ghost" onClick={load} disabled={busy}>Refresh</button>
              <button
                className={`btn ${live ? 'blue' : 'btn-ghost'}`}
                type="button"
                onClick={() => setLive(v => !v)}
                title="Auto refresh every 15 seconds"
              >
                Live: {live ? 'ON' : 'OFF'}
              </button>
              <button className="btn" onClick={()=>setCreateOpen(v=>!v)} type="button">{createOpen ? 'Hide create' : 'Create user'}</button>
            </div>
          </div>

          <div className="activityStats" aria-label="Users summary">
            <StatPill tone="blue" label="Users" value={stats.total} />
            <StatPill tone="cyan" label="Online" value={stats.online} />
            <StatPill tone="purple" label="Active" value={stats.active} />
            <StatPill tone="red" label="Disabled" value={stats.disabled} />
          </div>
        </div>

        {msg ? <div className="warnLine">{msg}</div> : null}

        {createOpen ? (
          <section className="card">
            <div className="dashNewCardHead">
              <div>
                <h2>Create user</h2>
                <div className="sub">Create an extension account (email + password).</div>
              </div>
            </div>
            <form className="formRow" onSubmit={createUser}>
              <div className="formCol">
                <label className="lbl">Name</label>
                <input value={name} onChange={(e)=>setName(e.target.value)} placeholder="Name" type="text" />
              </div>
              <div className="formCol">
                <label className="lbl">Email</label>
                <input value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="Email" type="email" />
              </div>
              <div className="formCol">
                <label className="lbl">Temporary password</label>
                <input value={pass} onChange={(e)=>setPass(e.target.value)} placeholder="Password" type="text" />
              </div>
              <div style={{gridColumn:'1 / -1', display:'flex', justifyContent:'flex-end', gap:10}}>
                <button className="btn blue" disabled={busy || !email || !pass} type="submit">{busy ? 'Creating…' : 'Create'}</button>
              </div>
              <p className="muted" style={{ gridColumn:'1 / -1' }}>
                Tip: use a temporary password, then ask the user to change it.
              </p>
            </form>
          </section>
        ) : null}

        <section className="activityList" aria-label="Users list">
          <div className="activityGroup">
            <div className="activityGroupHead">
              <div className="activityGroupTitle">Users</div>
              <div className="activityGroupTotal">{filtered.length} shown</div>
            </div>

            <div className="bulkBar">
              <div className="bulkLeft">
                <span className="mono">{selectedList.length}</span> selected
                {selectedList.length ? (
                  <button className="btn linkBtn" onClick={clearSelection}>Clear</button>
                ) : null}
              </div>
              <div className="bulkRight">
                <button className="btn" disabled={!selectedList.length || busy} onClick={bulkForceLogout}>Force logout</button>
                <button className="btn" disabled={!selectedList.length || busy} onClick={()=>bulkSetActive(false)}>Disable</button>
                <button className="btn" disabled={!selectedList.length || busy} onClick={()=>bulkSetActive(true)}>Enable</button>
              </div>
            </div>

            <div className="activityRows">
              {filtered.length === 0 ? (
                <div className="muted">No users match your filters.</div>
              ) : filtered.map(u => {
                const toneOnline = u._online ? 'green' : 'red';
                const toneActive = u._active ? 'purple' : 'red';
                return (
                  <div key={u._key} className="activityRow userRow">
                    <div className="userCheck">
                      <input type="checkbox" checked={!!selectedEmails[String(u._email||'').toLowerCase()]} onChange={()=>toggleSelect(u._email)} />
                    </div>
                    <div className="userIcon">
                      <Icon name="users" className="ico" />
                    </div>

                    <div className="activityMain">
                      <div className="activityTitle">
                        <div className="activityText" title={u._email}>{u._name}</div>
                        <span className="activityDot">•</span>
                        <div className="activityTarget" title={u._email}>{u._email}</div>
                      </div>
                      <div className="activityMeta">
                        <span className={`tag tag-${toneOnline}`}>{u._online ? 'ONLINE' : 'OFFLINE'}</span>
                        <span className={`tag tag-${toneActive}`}>{u._active ? 'ACTIVE' : 'DISABLED'}</span>
                        <span className="tag tag-neutral">cars <span className="mono">{u._cars}</span></span>
                        <span className="tag tag-neutral">lots <span className="mono">{u._lots}</span></span>
                        <span className="muted small">created {fmtWhen(u._createdAt)}</span>
                      </div>

                      {reveal[u._email] ? (
                        <div className="userReveal">
                          <span className="muted small">Temp password:</span>
                          <code className="mono">{reveal[u._email]}</code>
                          <button className="btn btn-ghost small" type="button" onClick={() => navigator.clipboard?.writeText(reveal[u._email])}>Copy</button>
                        </div>
                      ) : null}
                    </div>

                    <div className="activityRight">
                      <Link className="btn btn-ghost" href={`/admin/extension-users/${encodeURIComponent(u._email)}`}>View</Link>
                      <button className="btn" type="button" disabled={busy} onClick={() => setEdit({ currentEmail: u._email, name: safeStr(u?.name,''), email: u._email, active: !!u?._active })}>Edit</button>
                      <button className="btn blue" type="button" disabled={busy} onClick={() => resetPassword(u._email)}>Reset</button>
                      <button className="btn" type="button" disabled={busy} onClick={() => forceLogout(u._email)}>Force logout</button>
                      <button className="btn danger" type="button" disabled={busy} onClick={() => deleteUser(u._email)}>Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {edit ? (
        <div className="modalOverlay" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Edit user</h2>
            <div className="formCol">
              <label className="lbl">Name</label>
              <input value={edit.name} onChange={(e) => setEdit((p) => ({ ...p, name: e.target.value }))} placeholder="Name" type="text" />
              <label className="lbl">Email</label>
              <input value={edit.email} onChange={(e) => setEdit((p) => ({ ...p, email: e.target.value }))} placeholder="Email" type="email" />
              <label className="lblRow">
                <input type="checkbox" checked={!!edit.active} onChange={(e) => setEdit((p) => ({ ...p, active: e.target.checked }))} />
                Active
              </label>
              <div className="modalBtns">
                <button className="btn" type="button" disabled={busy} onClick={() => setEdit(null)}>Cancel</button>
                <button
                  className="btn blue"
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setMsg('');
                    try{
                      const r = await fetch('/api/ext/admin/update-user', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials:'same-origin',
                        body: JSON.stringify(edit),
                      });
                      const j = await r.json().catch(() => ({}));
                      if (!r.ok) throw new Error(j.error || 'Update failed');
                      setMsg('User updated.');
                      setEdit(null);
                      await load();
                    }catch(err){
                      setMsg(String(err?.message || err));
                    }finally{
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? 'Saving…' : 'Save'}
                </button>
              </div>
              <p className="muted" style={{ marginTop: 10 }}>
                Note: changing the email will change the login credential for the extension.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </main>
    </AdminShell>
  );
}
