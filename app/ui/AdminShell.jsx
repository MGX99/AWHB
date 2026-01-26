'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from './icons';

const NAV = [
  { href: '/', label: 'Dashboard', icon: 'dashboard' },
  { href: '/admin/settings', label: 'App Settings', icon: 'settings' },
  { href: '/admin/extension-users', label: 'App users', icon: 'users' },
  { href: '/admin/events', label: 'Activity', icon: 'activity' },
  { href: '/admin/lot-search', label: 'Lot search', icon: 'search' },
];

function isActive(pathname, href){
  if(href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

export default function AdminShell({ title, subtitle, actions, children }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const current = useMemo(() => {
    const hit = NAV.find(n => isActive(pathname, n.href));
    return hit?.label || title;
  }, [pathname, title]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const pageTitle = title || current;
  const pageSubtitle = subtitle || null;

  async function doLogout(){
    if(loggingOut) return;
    setLoggingOut(true);
    try{
      await fetch('/api/logout', { method:'POST', credentials:'same-origin' });
    }catch{}
    // Hard redirect to ensure all client state is reset
    window.location.href = '/login';
  }


  useEffect(() => {
    if(!mobileOpen) return;
    const onKey = (e) => { if(e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="adminShell">
      {/* Mobile overlay */}
      <div className={"overlay " + (mobileOpen ? "show" : "")} onClick={() => setMobileOpen(false)} />

      {/* Sidebar */}
      <aside className={"sidebar " + (mobileOpen ? "open" : "")} aria-label="Sidebar">
        <div className="sideTop">
          <Link href="/" className="brandLink brandLinkSolo" aria-label="Home">
            <img src="/awad-logo.png" className="brandLogo brandLogoRect" alt="Logo" />
          </Link>
          <button className="iconBtn sideClose" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <Icon name="close" className="ico" />
          </button>
        </div>

        <nav className="nav">
          {NAV.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={"navItem " + (isActive(pathname, item.href) ? "active" : "")}
            >
              <span className="navIcon"><Icon name={item.icon} className="ico" /></span>
              <span className="navLabel">{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="sideBottom">
          <div className="sideHint">
            <div className="hintTitle">Admin</div>
          </div>

          <button className="btn danger full" onClick={doLogout} disabled={loggingOut}>
            <Icon name="logout" className="ico" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main">
        <header className="topbar">
          <div className="topLeft">
            <button className="iconBtn menuBtn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Icon name="menu" className="ico" />
            </button>
            <div className="pageTitle">
              <div className="title">{pageTitle}</div>
              {pageSubtitle ? <div className="subtitle muted">{pageSubtitle}</div> : null}
            </div>
          </div>

          <div className="topRight">
            {/* Global search removed (was non-functional); keep header clean for normal users */}
            {actions}
          </div>
        </header>

        <main className="content">
          {children}
        </main>
      </div>
    </div>
  );
}
