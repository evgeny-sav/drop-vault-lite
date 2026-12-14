import { useEffect } from 'react';
import { Chip } from '@mui/material';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import { useServerNow } from '../../../hooks/useServerNow';
import { formatCountdown } from '../../../utils/format';

/** Ticks to `until` on the server's clock; calls `onDone` once when it reaches zero. */
export function Countdown({
  until,
  label,
  onDone,
}: {
  until: string;
  label: string;
  onDone?: () => void;
}) {
  const now = useServerNow();
  const left = new Date(until).getTime() - now;
  const done = left <= 0;
  useEffect(() => {
    if (done) onDone?.();
  }, [done, onDone]);
  return (
    <Chip
      icon={<TimerIcon />}
      color={left < 60_000 ? 'warning' : 'default'}
      variant="outlined"
      label={`${label} ${formatCountdown(left)}`}
      sx={{ alignSelf: 'flex-start' }}
    />
  );
}
