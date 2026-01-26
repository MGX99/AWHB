import './globals.css';
import MouseGlow from './mouse-glow';

export const metadata = {
  title: 'HelPer Dashboard',
  description: 'HelPer dashboard - Anwar Wahran'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="app-shell">
        <MouseGlow />
        {children}
      </body>
    </html>
  );
}
