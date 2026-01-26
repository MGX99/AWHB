'use client';

import { useState } from 'react';

export default function LoginPage() {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e){
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try{
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ user, pass })
      });
      const j = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j?.error || 'Login failed');
      location.href = '/';
    }catch(err){
      setMsg(String(err.message || err));
    }finally{
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="loginCard">
        <div className="login-logo-rect"><img src="/awad-logo.png" alt="Logo" /></div>
        <h1>Admin Login</h1>
        <p className="muted">Sign in.</p>

        <form onSubmit={onSubmit} className="form">
          <input value={user} onChange={(e)=>setUser(e.target.value)} placeholder="Admin user" />
          <input value={pass} onChange={(e)=>setPass(e.target.value)} placeholder="Admin password" type="password" />
          <button className="btn blue" disabled={!user || !pass || busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
        </form>

        {msg ? <div className="alert">{msg}</div> : null}
      </div>
    </main>
  );
}
