import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../auth/session';

export function useResource(path, query = {}, { all = false, revision = 0, enabled = true } = {}) {
  const { api } = useSession();
  const [version, setVersion] = useState(0);
  const [state, setState] = useState(null);
  const queryKey = JSON.stringify(query);
  const key = JSON.stringify([path, queryKey, version, all, revision]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      const query = JSON.parse(queryKey);
      if (!all) return api(path, { query, signal: controller.signal });
      const size = 100;
      const result = new Map();
      let page = 0;
      while (!controller.signal.aborted) {
        const response = await api(path, { query: { ...query, page, size }, signal: controller.signal });
        for (const item of response.items) result.set(item.id, item);
        page++;
        if (page * size >= response.total || response.items.length === 0) break;
      }
      return [...result.values()];
    }
    load().then(
      (data) => { if (!controller.signal.aborted) setState({ key, data }); },
      (error) => { if (!controller.signal.aborted) setState({ key, error }); },
    );
    return () => controller.abort();
  }, [api, key, path, queryKey, all, enabled]);
  return {
    ...(state?.key === key ? state : { loading: true }),
    reload,
    replace: (data) => setState({ key, data }),
  };
}
