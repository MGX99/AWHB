'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV = [
  { href: '/', label: 'Dashboard', icon: '⬡' },
  { href: '/admin/extension-users', label: 'App users', icon: '👤' },
  { href: '/admin/events', label: 'Activity', icon: '⏱' },
  { href: '/admin/settings', label: 'App Settings', icon: '⚙️' },
];

export default function Shell({ children }){
  const pathname = usePathname() || '/';
  const isLogin = pathname.startsWith('/login');

  if(isLogin) return children;

  return (
    <div className="uiShell">
      <aside className="uiSide">
        <div className="uiSideTop">
          <div className="uiMark">◎</div>
        </div>

        <nav className="uiNav">
          {NAV.map(item=>{
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? 'uiNavItem active' : 'uiNavItem'}
                aria-current={active ? 'page' : undefined}
              >
                <span className="uiNavIcon" aria-hidden="true">{item.icon}</span>
                <span className="uiNavLabel">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="uiSideBottom">
          <div className="uiPromo">
            <div className="uiPromoTitle">Awad Cars Checker</div>
            <div className="uiPromoDesc">Upload Center • Admin</div>
            <a className="uiPromoBtn" href="https://awadcarawad.vercel.app" target="_blank" rel="noreferrer">
              Open Website
            </a>
          </div>

          <div className="uiMe">
            <div className="uiMeAvatar" aria-hidden="true">A</div>
            <div className="uiMeMeta">
              <div className="uiMeName">Admin</div>
              <div className="uiMeRole">Project Manager</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="uiMain">
        <header className="uiTop">
          <div className="uiHello">
            <div className="uiHelloTitle">Dashboard</div>
            <div className="uiHelloSub">Manage uploads, users, and activity</div>
          </div>

          <div className="uiTopRight">
            <div className="uiSearch">
              <span className="uiSearchIcon" aria-hidden="true">⌕</span>
              <input className="uiSearchInput" placeholder="Search…" />
            </div>
            <button className="uiIconBtn" aria-label="Notifications">⟡</button>
          </div>
        </header>

        <div className="uiPage">
          {children}
        </div>
      </div>
    </div>
  );
}
