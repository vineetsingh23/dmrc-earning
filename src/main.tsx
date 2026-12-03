import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import ErrorBoundary from './components/errorBoundary';
import PwaUpdatePrompt from './components/pwaUpdatePrompt';
import testTomNumberWithPrefixAndSuffix from './text.tsx';
import './index.css';
import App from './App.tsx';

// the app is ready in both the browser and the file build
const isFileBuild = import.meta.env.MODE === 'file';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isFileBuild ? (
      <HashRouter>
        <ErrorBoundary>
          <App />
          <testTomNumberWithPrefixAndSuffix />
        </ErrorBoundary>
      </HashRouter>
    ) : (
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
        <PwaUpdatePrompt />
      </BrowserRouter>
    )}
  </StrictMode>,
);