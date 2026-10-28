import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { StoreProvider } from './state/store';
import { AuthProvider } from './context/AuthContext';
import './styles/global.css';
import { reloadForNewVersion } from './utils/chunkReload';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <StoreProvider>
          <App />
        </StoreProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// The 3D viewer element (<model-viewer>) is loaded from Google's CDN by index.html.
// If that request fails (offline, blocked network or country, ad blocker), every
// 3D and AR screen would stay empty. Fall back to the copy bundled with the app,
// which is only downloaded in that case.
//
// Two copies must never both register the element (the second define() throws),
// so the fallback runs only when the CDN script reported an error, or when it has
// neither loaded nor failed after a long wait, and it re-checks right before importing.
let modelViewerFallbackStarted = false;
const loadBundledModelViewer = () => {
  if (modelViewerFallbackStarted || customElements.get('model-viewer')) return;
  modelViewerFallbackStarted = true;
  import('@google/model-viewer').catch((err) => {
    // Lost a race with the CDN copy finishing at the same moment: that copy is fine.
    if (!customElements.get('model-viewer')) console.warn('[model-viewer] fallback failed to load:', err);
  });
};
const cdnScript = document.querySelector('script[src*="model-viewer"]');
let cdnSettled = false;
cdnScript?.addEventListener('load', () => {
  cdnSettled = true;
});
cdnScript?.addEventListener('error', () => {
  cdnSettled = true;
  loadBundledModelViewer();
});
window.setTimeout(() => {
  if (!cdnSettled) loadBundledModelViewer();
}, 20000);

// Vite reports a failed load of a page's code or styles here (e.g. an old build
// still open after a redeploy removed its files). Reload to the new version
// instead of leaving a broken screen.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});
