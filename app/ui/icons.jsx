'use client';

export function Icon({ name, className='' }) {
  const common = { className, viewBox:"0 0 24 24", fill:"none", xmlns:"http://www.w3.org/2000/svg" };
  switch(name){
    case 'dashboard':
      return (<svg {...common}><path d="M4 13h7V4H4v9Z" stroke="currentColor" strokeWidth="1.8"/><path d="M13 20h7V11h-7v9Z" stroke="currentColor" strokeWidth="1.8"/><path d="M13 4h7v5h-7V4Z" stroke="currentColor" strokeWidth="1.8"/><path d="M4 20h7v-5H4v5Z" stroke="currentColor" strokeWidth="1.8"/></svg>);
    case 'users':
      // cleaner "users" icon (consistent with other nav glyph weights)
      return (
        <svg {...common}>
          <path d="M16 19c0-2.761-2.686-5-6-5s-6 2.239-6 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" stroke="currentColor" strokeWidth="1.8"/>
          <path d="M20 19c0-1.86-1.23-3.5-3-4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.65"/>
          <path d="M16.5 4.8a3.2 3.2 0 0 1 0 6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.65"/>
        </svg>
      );
    case 'activity':
      return (<svg {...common}><path d="M12 8v5l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.8"/></svg>);
    case 'upload':
      return (<svg {...common}><path d="M12 3v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><path d="M8 7l4-4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>);
    case 'search':
      return (<svg {...common}><path d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" stroke="currentColor" strokeWidth="1.8"/><path d="M16.5 16.5 21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>);
    case 'menu':
      return (<svg {...common}><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>);
    case 'close':
      return (<svg {...common}><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>);
    case 'logout':
      return (
        <svg {...common}>
          <path d="M10 7V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2v-1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M4 12h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M7 9l-3 3 3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      );
    case 'alert':
      return (
        <svg {...common}>
          <path d="M12 9v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M12 16.5h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
          <path d="M10.3 4.6 2.6 19a2 2 0 0 0 1.8 3h15.2a2 2 0 0 0 1.8-3L13.7 4.6a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" stroke="currentColor" strokeWidth="1.8"/>
          <path d="M19.4 15a8.7 8.7 0 0 0 .1-1 8.7 8.7 0 0 0-.1-1l2-1.5-2-3.5-2.4 1a8.4 8.4 0 0 0-1.7-1L15 3h-4l-.3 2.5a8.4 8.4 0 0 0-1.7 1l-2.4-1-2 3.5L6.6 12a8.7 8.7 0 0 0-.1 1 8.7 8.7 0 0 0 .1 1L4.6 15.5l2 3.5 2.4-1a8.4 8.4 0 0 0 1.7 1L11 21h4l.3-2.5a8.4 8.4 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" opacity="0.9"/>
        </svg>
      );
    default:
      return (<svg {...common}><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8"/></svg>);
  }
}
