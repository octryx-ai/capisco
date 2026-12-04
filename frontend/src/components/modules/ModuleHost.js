import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { stripBase } from '../../basePath';

// Loads a module JAR's UI bundle at runtime and mounts it into this route
// through the mount contract (window.Capisco.registerModule).
const loadedBundles = new Set();

const loadBundle = (backendUrl, bundlePath) =>
  new Promise((resolve, reject) => {
    const url = `${backendUrl}${bundlePath}`;
    if (loadedBundles.has(url)) {
      resolve();
      return;
    }
    // The bundle's CSS (same name) - its absence is not an error
    const cssUrl = url.replace(/\.js$/, '.css');
    if (!document.querySelector(`link[href="${cssUrl}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = cssUrl;
      document.head.appendChild(link);
    }
    const script = document.createElement('script');
    script.src = url;
    // Without crossorigin the browser masks errors from the bundle as "Script error."
    script.crossOrigin = 'anonymous';
    script.onload = () => { loadedBundles.add(url); resolve(); };
    script.onerror = () => reject(new Error(`Module bundle failed to load: ${url}`));
    document.body.appendChild(script);
  });

const ModuleHost = ({ module }) => {
  const containerRef = useRef(null);
  const handleRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { getBackendUrl } = useAuth();
  const [error, setError] = useState(null);

  useEffect(() => {
    let aborted = false;
    const container = containerRef.current;
    const starten = async () => {
      try {
        await loadBundle(getBackendUrl(), module.uiBundlePath);
        const def = window.Capisco.modules[module.id];
        if (!def) {
          setError(`Module "${module.id}" did not register itself`);
          return;
        }
        if (!aborted && container) {
          handleRef.current = def.mount(container, {
            path: stripBase(window.location.pathname),
            navigate: (routePath) => navigate(routePath)
          });
        }
      } catch (e) {
        if (!aborted) setError(e.message);
      }
    };
    starten();
    return () => {
      aborted = true;
      const def = window.Capisco.modules[module.id];
      if (def && container) def.unmount(container);
      handleRef.current = null;
    };
     
  }, [module.id, module.uiBundlePath, getBackendUrl]);

  // Pass the host navigation (the sidebar menu) on to the mounted module
  useEffect(() => {
    handleRef.current?.setPath?.(location.pathname);
  }, [location.pathname]);

  if (error) {
    return <div className="p-6 text-sm text-red-600">{error}</div>;
  }
  return <div ref={containerRef} />;
};

export default ModuleHost;
