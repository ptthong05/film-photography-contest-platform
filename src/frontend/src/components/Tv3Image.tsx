import { useEffect, useState } from 'react';
import { backendUrl } from '../services/apiClient';
import { authService } from '../services/authService';

function resolveProtectedApiPath(path: string): string | null {
  if (path.startsWith('/api/')) return path;
  const apiBase = backendUrl('/api/');
  if (path.startsWith(apiBase)) {
    return `/api/${path.slice(apiBase.length)}`;
  }
  return null;
}

export function Tv3Image({ path, alt, className }: {path:string; alt:string; className?:string}) {
  const [image, setImage] = useState<{path:string; url:string} | null>(null);
  const [error, setError] = useState<string>();
  const apiPath = resolveProtectedApiPath(path);

  useEffect(() => {
    if (!apiPath) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const token = authService.getToken();
    fetch(backendUrl(apiPath), { signal:controller.signal, headers:token ? {Authorization:`Bearer ${token}`} : {} })
      .then(response => {
        if (!response.ok) throw new Error(String(response.status));
        return response.blob();
      })
      .then(blob => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImage({path,url:objectUrl});
      })
      .catch(() => { if (!controller.signal.aborted) setError(path); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [apiPath, path]);
  if (!apiPath) return <img src={path} alt={alt} className={className} />;
  if (image?.path === path) return <img src={image.url} alt={alt} className={className} />;
  return <p>{error === path ? 'Ảnh chưa có hoặc không thể truy cập.' : 'Đang tải ảnh…'}</p>;
}
