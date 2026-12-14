function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning, Karthik";
  if (hour < 17) return "Good afternoon, Karthik";
  return "Good evening, Karthik";
}

export default function Header({ tabs, activeTab, onTabChange }) {
  const greeting = getTimeGreeting();

  return (
    <header className="research-header">
      <a className="brand" href="/" aria-label="Karthik's Research Studio home">
        <span className="brand-mark gemini-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none">
            <path
              d="M12 2C12.7 7.2 16.8 11.3 22 12C16.8 12.7 12.7 16.8 12 22C11.3 16.8 7.2 12.7 2 12C7.2 11.3 11.3 7.2 12 2Z"
              fill="currentColor"
            />
          </svg>
        </span>
        <span className="brand-copy">
          <span>Karthik&apos;s Studio</span>
          <small className="brand-sub">DOS Assistant</small>
        </span>
      </a>
      <nav className="research-tabs" aria-label="Research tools">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "active" : ""}
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      <span className="topbar-note personalized-pill">
        <i className="live-dot gemini-dot" />
        <span>{greeting}</span>
      </span>
    </header>
  );
}
