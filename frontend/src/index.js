import './basePath'; // first: prefixes backend calls when served under a sub-path
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { Buffer } from 'buffer'; // Import Buffer

// Polyfill for Buffer, which the browser bundle does not provide by default
window.Buffer = Buffer;

// Mount contract for module bundles: modules use the host's React and
// register themselves here.
window.React = React;
window.ReactDOMClient = ReactDOM;
window.Capisco = window.Capisco || {
  modules: {},
  _listeners: [],
  registerModule(def) {
    this.modules[def.id] = def;
    this._listeners.forEach((l) => l(def));
  },
  onRegister(listener) { this._listeners.push(listener); }
};

// Apply the saved theme before the first paint. The theme toggle sits in the
// header, so pages rendered outside the shell (login, "access denied") never
// got the dark class and stayed white in dark mode.
try {
  if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark');
} catch (e) { /* storage blocked: light mode */ }

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
