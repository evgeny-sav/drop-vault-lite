import { useEffect, useState } from 'react';
import { useAppSelector } from './storeHooks';

/**
 * "Now" on the server's clock, ticking every second. Countdowns use it so a wrong local clock doesn't open a drop
 * early on screen; the server still decides (invariant 4).
 */
export function useServerNow(): number {
  const offset = useAppSelector((s) => s.catalog.serverOffsetMs);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now + offset;
}
