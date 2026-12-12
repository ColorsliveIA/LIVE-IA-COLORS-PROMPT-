import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import AppV6 from './v6/AppV6';

// Ancienne interface conservée jusqu'à la bascule : ?legacy=1
const legacy = new URLSearchParams(window.location.search).has('legacy');
const LegacyApp = lazy(async () => {
  await import('./index.css');
  return import('./App.tsx');
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {legacy ? <Suspense fallback={null}><LegacyApp /></Suspense> : <AppV6 />}
  </StrictMode>,
);
