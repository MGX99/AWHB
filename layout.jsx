
export default function Layout({ children }) {
  return (
    <div>
      <header className="header">
        <strong>HelPer</strong>
      </header>
      <main className="container">
        {children}
      </main>
    </div>
  )
}
