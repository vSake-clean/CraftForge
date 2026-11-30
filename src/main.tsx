import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    const gl = /WebGL/i.test(e.message);
    return (
      <div className="fatal">
        <h2>{gl ? 'Brak obsługi grafiki 3D (WebGL)' : 'Wystąpił błąd aplikacji'}</h2>
        <p>{gl ? 'Sprawdź sterowniki karty graficznej albo uruchom program z opcją --enable-unsafe-swiftshader.' : e.message}</p>
        <button onClick={() => location.reload()}>Uruchom ponownie</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

// Punkt dostępu dla testów automatycznych (?test w adresie).
if (new URLSearchParams(location.search).has('test')) {
  Promise.all([import('./store'), import('./actions'), import('./lib/project'), import('./lib/bom'), import('./lib/exporters')]).then(([store, actions, project, bom, exporters]) => {
    (window as unknown as Record<string, unknown>).__cf = { store, actions, project, bom, exporters };
  });
}
