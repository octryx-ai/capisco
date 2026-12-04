import React, { useEffect, useState } from 'react';
import type { BrandAsset } from '../model/types';
import { apiHeaders, apiUrl } from '../api/http';

/**
 * A design's logo. In the render context it comes as data URI; otherwise /api/reports/brand-assets/{uuid} needs
 * the reader's sign-in, which an <img src> does not carry - so it is fetched and shown as an object URL.
 */
export const useAssetUrl = (asset: BrandAsset | null | undefined): string | null => {
  const [url, setUrl] = useState<string | null>(asset?.dataUri || null);
  useEffect(() => {
    if (!asset) {
      setUrl(null);
      return undefined;
    }
    if (asset.dataUri) {
      setUrl(asset.dataUri);
      return undefined;
    }
    if (!asset.url) {
      setUrl(null);
      return undefined;
    }
    let cancelled = false;
    let made: string | null = null;
    const target = /^https?:/.test(asset.url) ? asset.url : apiUrl(asset.url);
    fetch(target, { headers: apiHeaders(false), credentials: 'include' })
      .then(r => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(blob => {
        if (!cancelled) {
          made = URL.createObjectURL(blob);
          setUrl(made);
        }
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [asset?.uuid, asset?.url, asset?.dataUri]);
  return url;
};

export const AssetImage: React.FC<{
  asset: BrandAsset | null | undefined;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}> = ({ asset, alt, className, style, fallback = null }) => {
  const url = useAssetUrl(asset);
  if (!url) return <>{fallback}</>;
  return <img className={className} src={url} alt={alt} style={style} />;
};
