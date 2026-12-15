import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/atkinson-hyperlegible-next/latin-400';
import '@fontsource/atkinson-hyperlegible-next/latin-600';
import '@fontsource/atkinson-hyperlegible-next/latin-700';
import '@fontsource/jetbrains-mono/latin-400';
import '@fontsource/jetbrains-mono/latin-700';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
