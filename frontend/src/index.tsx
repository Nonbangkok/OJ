import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
// Self-hosted web fonts (same weights the Google Fonts link loaded): no third-party
// stylesheet to block script execution on a cold load. Each file holds only
// @font-face rules; the browser fetches a subset when the page uses it.
import '@fontsource/ibm-plex-sans-thai/400.css';
import '@fontsource/ibm-plex-sans-thai/500.css';
import '@fontsource/ibm-plex-sans-thai/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './index.css';
import './styles/codeHighlight.css';
import App from './App';
import authService from './services/authService';
import { installLinkWarming, warmPath } from './routing/warmRoutes';
import reportWebVitals from './reportWebVitals';

// Start the session check, the site config and the first page's reads together,
// before React mounts: the providers and the page take these responses instead of
// asking one after another. Later pages warm from links (hover, focus, touch).
authService.checkLogin.warm();
authService.getSiteConfig.warm();
warmPath(window.location.pathname + window.location.search);
installLinkWarming();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <StrictMode>
    <App />
  </StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://web.dev/articles/vitals
reportWebVitals();
