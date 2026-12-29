import { useEffect, useRef, useState } from 'react';
import { Prize } from './config';
import { BOXES, KIND, num } from './data';
import { feel, isMuted, playWin } from './fx';

/** Ролик братка, затем приз поверх последнего кадра. Приз выбирает и зачисляет сервер, пока идёт ролик. */
export function Opening({ index, prize, again, onAgain, onClose }: { index: number; prize?: Prize; again: string; onAgain(): void; onClose(): void }) {
  const box = BOXES[index]!;
  const video = useRef<HTMLVideoElement>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const finish = () => setDone((was) => { if (!was) { playWin(); feel('win'); } return true; });
  useEffect(() => {
    const v = video.current!;
    v.muted = isMuted();
    // Без звука, если телефон не разрешил; если не играет совсем — сразу приз.
    v.play().catch(() => { v.muted = true; v.play().catch(finish); });
    const stuck = setTimeout(() => { if (v.currentTime === 0) finish(); }, 7000);
    return () => clearTimeout(stuck);
  }, []);
  const skip = () => { const v = video.current!; if (done) return; if (Number.isFinite(v.duration)) v.currentTime = v.duration - 0.05; v.pause(); finish(); };
  return (
    <div className="stage" role="dialog" aria-modal="true" aria-label={box.name}>
      <video ref={video} src={box.video} poster={box.poster} playsInline preload="auto" onPlaying={() => { setLoading(false); feel('boom'); }} onEnded={finish} onError={finish} />
      {!done && <button className="skip" aria-label="Пропустить ролик" onClick={skip}>{loading && <span>Загружаем…</span>}</button>}
      {done && !prize && <div className="winbox"><div className="sp" /><b>Секунду, считаем приз…</b></div>}
      {done && prize && <div className="winbox">
        <div className="kras">КРАСАВА!</div>
        <div className="sp" />
        <div className="numb">+{num(prize.amount, 4)}</div>
        <b>{prize.kind === 'STAR' ? 'звёзд ★' : KIND[prize.kind]}</b>
        <button className="gold" onClick={onClose}>Забрать</button>
        {again && <button className="ghost" onClick={onAgain}>{again}</button>}
      </div>}
    </div>
  );
}
