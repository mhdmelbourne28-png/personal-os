import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const isProdBuild = Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && isProdBuild) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-blocking: PWA shell still works normally without SW registration
    });
  });
}
