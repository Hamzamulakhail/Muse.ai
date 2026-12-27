import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import MobileApp from './mobile/MobileApp.tsx';
import './index.css';

function RootRouter() {
  const isElectron = typeof window !== 'undefined' && Boolean(window.museManager);
  // Desktop Electron build ALWAYS renders the untouched Windows app (<App />).
  // Web/mobile preview opens the new dedicated Mobile UI with an optional toggle to peek at desktop.
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(isElectron ? 'desktop' : 'mobile');

  if (isElectron || viewMode === 'desktop') {
    return <App />;
  }

  return <MobileApp onSwitchDesktop={() => setViewMode('desktop')} />;
}

createRoot(document.getElementById('root')!).render(<RootRouter />);
