import { useEffect, useRef } from 'react';

// Runs task every intervalMs while the tab is visible. Hidden tabs make no requests;
// returning to the tab runs the task immediately, then resumes the interval.
export function useVisiblePolling(task, intervalMs) {
  const latest = useRef(task);
  latest.current = task;
  useEffect(() => {
    let timer = null;
    const run = () => { latest.current(); };
    const start = () => { if (timer === null) timer = setInterval(run, intervalMs); };
    const stop = () => { if (timer !== null) { clearInterval(timer); timer = null; } };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { run(); start(); } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [intervalMs]);
}
