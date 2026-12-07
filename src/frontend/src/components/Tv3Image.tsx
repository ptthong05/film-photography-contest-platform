import { useEffect, useState } from 'react';
import { backendUrl } from '../services/apiClient';
import { authService } from '../services/authService';

export function Tv3Image({ path, alt, className }: {path:string; alt:string; className?:string}) {
  const [image, setImage] = useState<{path:string; url:string} | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!path.startsWith('/api/')) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const token = authService.getToken();
    fetch(backendUrl(path), { signal:controller.signal, headers:token ? {Authorization:`Bearer ${token}`} : {} })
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
  }, [path]);
  if (!path.startsWith('/api/')) return <img src={path} alt={alt} className={className} />;
  if (image?.path === path) return <img src={image.url} alt={alt} className={className} />;
  return <p>{error === path ? 'Ảnh chưa có hoặc không thể truy cập.' : 'Đang tải ảnh…'}</p>;
}
