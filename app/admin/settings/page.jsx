'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminShell from '../../ui/AdminShell';

const DEFAULT = {
  version: 2,
  bidCap: 4000,
  discounts: {
    flood: { enabled: true, applyOn: 'TOTAL' },
    manual: { enabled: true, applyOn: 'TOTAL' },
  },
  drivetrain: { enabled: true, applyOn: 'TOTAL' },
};

function Pill({ children, tone='default' }){
  return <span className={`pill ${tone}`}>{children}</span>;
}

function RadioRow({ label, value, onChange, name }){
  return (
    <div className="settingsRadioRow">
      <label className="settingsRadio">
        <input
          type="radio"
          name={name}
          checked={value === 'TOTAL'}
          onChange={()=>onChange('TOTAL')}
        />
        <span>Total</span>
      </label>
      <label className="settingsRadio">
        <input
          type="radio"
          name={name}
          checked={value === 'ENGINE'}
          onChange={()=>onChange('ENGINE')}
        />
        <span>Engine only</span>
      </label>
    </div>
  );
}

function Toggle({ checked, onChange, label }){
  return (
    <label className="settingsToggle">
      <input type="checkbox" checked={!!checked} onChange={(e)=>onChange(e.target.checked)} />
      <span className="settingsToggleLabel">{label}</span>
    </label>
  );
}

function NavItem({ active, children, onClick }){
  return (
    <button
      type="button"
      className={`settingsNavItem ${active ? 'isActive' : ''}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function AdminSettingsPage(){
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [data, setData] = useState(DEFAULT);
  const [active, setActive] = useState('discounts');

  // Website accounts (Copart / IAAI)
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accounts, setAccounts] = useState({
    copart: { username: '', password: '' },
    iaai: { username: '', password: '' },
  });
  const [accountsMeta, setAccountsMeta] = useState({
    copart: { hasPassword: false },
    iaai: { hasPassword: false },
  });

  const dirty = useMemo(()=>JSON.stringify(data) !== JSON.stringify(DEFAULT) && false, [data]);
  // NOTE: We don't track deep diff UI state here; save button is always available.

  async function load(){
    setLoading(true);
    setMsg('');
    try{
      const r = await fetch('/api/admin/settings/discounts', { cache: 'no-store' });
      const j = await r.json().catch(()=>null);
      if(!r.ok) throw new Error(j?.error || 'Failed to load settings');
      setData({ ...DEFAULT, ...(j?.settings || {}) });
    }catch(e){
      setMsg(String(e?.message || e));
      setData(DEFAULT);
    }finally{
      setLoading(false);
    }
  }

  async function loadAccounts(){
    setAccountsLoading(true);
    try{
      const r = await fetch('/api/admin/settings/accounts', { cache:'no-store' });
      const j = await r.json().catch(()=>null);
      if(!r.ok) throw new Error(j?.error || 'Failed to load accounts');

      const s = j?.settings || {};
      setAccounts({
        copart: { username: String(s?.copart?.username || ''), password: '' },
        iaai: { username: String(s?.iaai?.username || ''), password: '' }
      });
      setAccountsMeta({
        copart: { hasPassword: !!s?.copart?.hasPassword },
        iaai: { hasPassword: !!s?.iaai?.hasPassword }
      });
    }catch(e){
      setMsg(String(e?.message || e));
      setAccounts({ copart:{ username:'', password:'' }, iaai:{ username:'', password:'' } });
      setAccountsMeta({ copart:{ hasPassword:false }, iaai:{ hasPassword:false } });
    }finally{
      setAccountsLoading(false);
    }
  }

  useEffect(()=>{ load(); loadAccounts(); }, []);

  async function save(){
    setSaving(true);
    setMsg('');
    try{
      const r = await fetch('/api/admin/settings/discounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ settings: data })
      });
      const j = await r.json().catch(()=>null);
      if(!r.ok) throw new Error(j?.error || 'Save failed');

      // Save accounts (optional)
      try{
        const r2 = await fetch('/api/admin/settings/accounts', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            copart: { username: accounts?.copart?.username || '', password: accounts?.copart?.password || '' },
            iaai: { username: accounts?.iaai?.username || '', password: accounts?.iaai?.password || '' },
          })
        });
        const j2 = await r2.json().catch(()=>null);
        if(!r2.ok) throw new Error(j2?.error || 'Accounts save failed');

        // clear password inputs after save; keep username; refresh hasPassword flags
        setAccounts(a => ({
          copart: { ...a.copart, password: '' },
          iaai: { ...a.iaai, password: '' }
        }));
        if (j2?.settings) {
          setAccountsMeta({
            copart: { hasPassword: !!j2?.settings?.copart?.hasPassword },
            iaai: { hasPassword: !!j2?.settings?.iaai?.hasPassword },
          });
        }
      }catch(e2){
        // keep discounts saved but show error
        throw e2;
      }
      setMsg('Saved.');
      setTimeout(()=>setMsg(''), 1500);
    }catch(e){
      setMsg(String(e?.message || e));
    }finally{
      setSaving(false);
    }
  }

  function reset(){
    setData(DEFAULT);
    setMsg('Reset to default (not saved yet).');
    setTimeout(()=>setMsg(''), 1500);
  }

  function resetAccounts(){
    setAccounts(a => ({
      copart: { ...a.copart, username: '', password: '' },
      iaai: { ...a.iaai, username: '', password: '' }
    }));
    setMsg('Accounts cleared (not saved yet).');
    setTimeout(()=>setMsg(''), 1500);
  }

  const flood = data?.discounts?.flood || DEFAULT.discounts.flood;
  const manual = data?.discounts?.manual || DEFAULT.discounts.manual;
  const drivetrain = data?.drivetrain || DEFAULT.drivetrain;
  const bidCap = Number.isFinite(Number(data?.bidCap)) ? Number(data?.bidCap) : DEFAULT.bidCap;

  function jump(id){
    try{
      const el = document.getElementById(id);
      if(el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }catch{}
  }

  const headerActions = (
    <>
      <button className="btn" disabled={loading || saving} onClick={save}>{saving ? 'Saving…' : 'Save changes'}</button>
      <button className="btn btn-ghost" disabled={loading || saving} onClick={reset}>Reset default</button>
    </>
  );

  return (
    <AdminShell
      title="App Settings"
      
      actions={headerActions}
    >
      <section className="dashWrap">
        {msg ? <div className="toast">{msg}</div> : null}

        <div className="dashGrid">
          <section className="card dashNewCard dashSpan2">
            <div className="dashNewCardHead">
              <h2>Settings</h2>
              <div className="dashNewCardMeta"></div>
            </div>

          <div className="settingsLayout">
            {/* Left in-page navigation (like modern Settings UI) */}
            <aside className="settingsNav">
              <div className="settingsNavTitle">Program</div>
              <div className="settingsNavGroup">
                <div className="settingsNavGroupTitle">Discounts</div>
                <NavItem
                  active={active === 'discounts'}
                  onClick={()=>{ setActive('discounts'); jump('settings-discounts'); }}
                >
                  Discount logic
                </NavItem>
                <NavItem
                  active={active === 'flood'}
                  onClick={()=>{ setActive('flood'); jump('settings-flood'); }}
                >
                  Flood discount
                </NavItem>
                <NavItem
                  active={active === 'manual'}
                  onClick={()=>{ setActive('manual'); jump('settings-manual'); }}
                >
                  Manual transmission
                </NavItem>

                <NavItem
                  active={active === 'drivetrain'}
                  onClick={()=>{ setActive('drivetrain'); jump('settings-drivetrain'); }}
                >
                  Drivetrain
                </NavItem>
              </div>

              <div className="settingsNavGroup">
                <div className="settingsNavGroupTitle">Bidding</div>
                <NavItem
                  active={active === 'bidding'}
                  onClick={()=>{ setActive('bidding'); jump('settings-bidding'); }}
                >
                  Bid limit
                </NavItem>
              </div>

              <div className="settingsNavGroup">
                <div className="settingsNavGroupTitle">Accounts</div>
                <NavItem
                  active={active === 'accounts'}
                  onClick={()=>{ setActive('accounts'); jump('settings-accounts'); }}
                >
                  Copart / IAAI
                </NavItem>
              </div>
            </aside>

            {/* Right content */}
            <div className="settingsMain">
              <div id="settings-discounts" className="settingsSectionHead">
                <h3>Discounts</h3>
                
              </div>

              <div id="settings-flood" className="settingsPanel">
                <div className="settingsPanelTop">
                  <div>
                    <div className="settingsPanelTitle">Flood discount</div>
                  </div>
                  <Toggle
                    label={flood.enabled ? 'Enabled' : 'Disabled'}
                    checked={!!flood.enabled}
                    onChange={(v)=>setData(d=>({
                      ...d,
                      discounts: { ...d.discounts, flood: { ...d.discounts.flood, enabled: v } }
                    }))}
                  />
                </div>
                <div className="settingsPanelBody">
                  <div className="settingsField">
                    <div className="settingsFieldLabel">Apply on</div>
                    <RadioRow
                      name="floodApplyOn"
                      value={flood.applyOn === 'ENGINE' ? 'ENGINE' : 'TOTAL'}
                      onChange={(v)=>setData(d=>({
                        ...d,
                        discounts: { ...d.discounts, flood: { ...d.discounts.flood, applyOn: v } }
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div id="settings-manual" className="settingsPanel">
                <div className="settingsPanelTop">
                  <div>
                    <div className="settingsPanelTitle">Manual transmission discount</div>
                  </div>
                  <Toggle
                    label={manual.enabled ? 'Enabled' : 'Disabled'}
                    checked={!!manual.enabled}
                    onChange={(v)=>setData(d=>({
                      ...d,
                      discounts: { ...d.discounts, manual: { ...d.discounts.manual, enabled: v } }
                    }))}
                  />
                </div>
                <div className="settingsPanelBody">
                  <div className="settingsField">
                    <div className="settingsFieldLabel">Apply on</div>
                    <RadioRow
                      name="manualApplyOn"
                      value={manual.applyOn === 'ENGINE' ? 'ENGINE' : 'TOTAL'}
                      onChange={(v)=>setData(d=>({
                        ...d,
                        discounts: { ...d.discounts, manual: { ...d.discounts.manual, applyOn: v } }
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div id="settings-drivetrain" className="settingsPanel">
                <div className="settingsPanelTop">
                  <div>
                    <div className="settingsPanelTitle">Drivetrain adjustment</div>
                  </div>
                  <Toggle
                    label={drivetrain.enabled ? 'Enabled' : 'Disabled'}
                    checked={!!drivetrain.enabled}
                    onChange={(v)=>setData(d=>({
                      ...d,
                      drivetrain: { ...(d.drivetrain || DEFAULT.drivetrain), enabled: v }
                    }))}
                  />
                </div>
                <div className="settingsPanelBody">
                  <div className="settingsField">
                    <div className="settingsFieldLabel">Apply on</div>
                    <RadioRow
                      name="drivetrainApplyOn"
                      value={drivetrain.applyOn === 'ENGINE' ? 'ENGINE' : 'TOTAL'}
                      onChange={(v)=>setData(d=>({
                        ...d,
                        drivetrain: { ...(d.drivetrain || DEFAULT.drivetrain), applyOn: v }
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div id="settings-bidding" className="settingsPanel">
                <div className="settingsPanelTop">
                  <div>
                    <div className="settingsPanelTitle">Bid limit</div>
                  </div>
                </div>
                <div className="settingsPanelBody">
                  <div className="settingsField">
                    <div className="settingsFieldLabel">Max bid</div>
                    <div className="settingsInputRow">
                      <input
                        className="settingsInput"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={50}
                        value={bidCap}
                        onChange={(e)=>{
                          const n = Math.max(0, Math.min(1000000, Math.round(Number(e.target.value || 0))));
                          setData(d=>({ ...d, bidCap: n }));
                        }}
                      />
                      
                    </div>
                  </div>
                </div>
              </div>

              <div id="settings-accounts" className="settingsPanel">
                <div className="settingsPanelTop">
                  <div>
                    <div className="settingsPanelTitle">Website accounts (Copart / IAAI)</div>
                    <div className="muted" style={{ marginTop: 6 }}>
                      These credentials are used by the Secure Browser to auto-fill login pages.
                    </div>
                  </div>
                  <button className="btn btn-ghost" disabled={loading || saving || accountsLoading} onClick={resetAccounts}>
                    Clear
                  </button>
                </div>

                <div className="settingsPanelBody">
                  {accountsLoading ? (
                    <div className="muted">Loading…</div>
                  ) : (
                    <>
                      <div className="settingsField" style={{ marginBottom: 18 }}>
                        <div className="settingsFieldLabel">Copart username / email</div>
                        <input
                          className="settingsInput"
                          type="text"
                          value={accounts?.copart?.username || ''}
                          onChange={(e)=>setAccounts(a=>({ ...a, copart: { ...(a.copart||{}), username: e.target.value } }))}
                          placeholder="email@example.com"
                        />
                        <div style={{ height: 8 }} />
                        <div className="settingsFieldLabel">Copart password</div>
                        <input
                          className="settingsInput"
                          type="password"
                          value={accounts?.copart?.password || ''}
                          onChange={(e)=>setAccounts(a=>({ ...a, copart: { ...(a.copart||{}), password: e.target.value } }))}
                          placeholder={accountsMeta?.copart?.hasPassword ? '•••••••• (saved)' : 'Enter password'}
                        />
                      </div>

                      <div className="settingsDivider" />

                      <div className="settingsField">
                        <div className="settingsFieldLabel">IAAI username / email</div>
                        <input
                          className="settingsInput"
                          type="text"
                          value={accounts?.iaai?.username || ''}
                          onChange={(e)=>setAccounts(a=>({ ...a, iaai: { ...(a.iaai||{}), username: e.target.value } }))}
                          placeholder="email@example.com"
                        />
                        <div style={{ height: 8 }} />
                        <div className="settingsFieldLabel">IAAI password</div>
                        <input
                          className="settingsInput"
                          type="password"
                          value={accounts?.iaai?.password || ''}
                          onChange={(e)=>setAccounts(a=>({ ...a, iaai: { ...(a.iaai||{}), password: e.target.value } }))}
                          placeholder={accountsMeta?.iaai?.hasPassword ? '•••••••• (saved)' : 'Enter password'}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
        </div>
      </section>
    </AdminShell>
  );
}
