import { useEffect, useRef, useState } from 'react';
import { num } from './data';

/** Счётчик ALFA: цифры докручиваются до нового значения, рядом всплывает, на сколько изменилось. */
export function AlfaCounter({ value, big }: { value: number; big?: boolean }) {
  const [shown, setShown] = useState(0);
  const [diff, setDiff] = useState<{ n: number; id: number }>();
  const from = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    const start = from.current, delta = value - start, t0 = performance.now();
    if (!delta) return;
    if (!first.current) setDiff({ n: delta, id: t0 });
    first.current = false;
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      from.current = k < 1 ? Math.round(start + delta * (1 - (1 - k) ** 3)) : value;
      setShown(from.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (<span className={`alfac ${big ? 'big' : ''}`}>
    <i aria-hidden="true">◆</i><b>{num(shown, 0)}</b> ALFA
    {diff && <em key={diff.id} className={diff.n > 0 ? 'up' : 'down'} aria-hidden="true">{diff.n > 0 ? '+' : '−'}{num(Math.abs(diff.n), 0)}</em>}
  </span>);
}
