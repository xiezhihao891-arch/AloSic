import { useEffect, useState } from "react";
import { api } from "../api";

export function useListeningUrl(paperId?: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!paperId) {
      setUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    api.getListeningBlob(paperId).then((blob) => {
      if (cancelled || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => {
      if (!cancelled) setUrl(null);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [paperId]);
  return url;
}
