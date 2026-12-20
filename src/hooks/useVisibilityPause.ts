import { useEffect } from 'react';

export function useVisibilityPause(): void {
  useEffect(() => {
    const onChange = () => {
      document.body.classList.toggle('tab-hidden', document.hidden);
    };
    onChange();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
}
