import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/globals.css';
import App from './app/page';
import { fetchSystemConfig } from './services/systemConfigService';

void fetchSystemConfig();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
