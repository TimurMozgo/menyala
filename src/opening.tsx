import { useEffect, useRef, useState } from 'react';
import { Prize } from './config';
import { BOXES, KIND, num } from './data';
import { feel, isMuted, playWin } from './fx';
import { AlfaCounter } from './counter';

/** Автооткрытие: боксы идут один за другим, пока хватает ALFA или не нажали «Стоп». */
export interface Auto { stop: boolean; over: boolean; broke?: boolean }

/** Ролик братка, затем приз поверх последнего кадра. Приз выбирает и зачисляет сервер, пока идёт ролик. */
export function Opening({ index, round, prize, alfaBefore, alfaAfter, auto, again, onAgain, onNext, onStop, onClose, onBuy, onBalance }: { index: number; round: number; prize?: Prize; alfaBefore: number; alfaAfter: number; auto?: Auto; again: string; onAgain(): void; onNext(): void; onStop(): void; onClose(): void; onBuy(): void; onBalance(): void }) {
  const box = BOXES[index]!;
  const video = useRef<HTMLVideoElement>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const finish = () => setDone((was) => { if (!was) { playWin(); feel('win'); } return true; });
  // Один и тот же проигрыватель на всю серию: тогда телефон не выключает звук на следующих роликах.
  useEffect(() => {
    const v = video.current!;
    setDone(false); setLoading(true);
    v.currentTime = 0;
    v.muted = isMuted();
    // Без звука, если телефон не разрешил; если не играет совсем — сразу приз.
    v.play().catch(() => { v.muted = true; v.play().catch(finish); });
    const stuck = setTimeout(() => { if (v.currentTime === 0) finish(); }, 7000);
    return () => clearTimeout(stuck);
  }, [round]);
  // Приз показали: через полторы секунды следующий бокс. «Стоп» заканчивает серию сразу.
  const shown = !!auto && !auto.over && done && !!prize;
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(onNext, auto!.stop ? 0 : 1500);
    return () => clearTimeout(t);
  }, [shown, auto?.stop]);
  const skip = () => { const v = video.current!; if (done) return; if (Number.isFinite(v.duration)) v.currentTime = v.duration - 0.05; v.pause(); finish(); };
  return (
    <div className="stage" role="dialog" aria-modal="true" aria-label={box.name}>
      <video ref={video} src={box.video} poster={box.poster} playsInline preload="auto" onPlaying={() => { setLoading(false); feel('boom'); }} onEnded={finish} onError={finish} />
      {/* Пока идёт ролик, приз не выдаём: показываем баланс без него. */}
      <div className="stagealfa"><AlfaCounter big value={done && prize ? alfaAfter : alfaBefore} /></div>
      {!done && <button className="skip" aria-label="Пропустить ролик" onClick={skip}>{loading && <span>Загружаем…</span>}</button>}
      {done && !prize && <div className="winbox"><div className="sp" /><b>Секунду, считаем приз…</b></div>}
      {done && prize && <div className="winbox">
        <div className="kras">КРАСАВА!</div>
        <div className="sp" />
        <div className="numb">+{num(prize.amount, 4)}</div>
        <b>{prize.kind === 'STAR' ? 'звёзд ★' : KIND[prize.kind]}</b>
        {auto?.broke ? <>
          <p><b>Халявный баблос закончился!</b></p>
          <button className="gold" onClick={onBuy}>Купить ещё звёзды</button>
          <button className="ghost" onClick={onBalance}>Посмотреть баланс</button>
        </> : (!auto || auto.over) && <button className="gold" onClick={onClose}>Забрать</button>}
        {!auto && again && <button className="ghost" onClick={onAgain}>{again}</button>}
      </div>}
      {auto && !auto.over && <button className="autostop" disabled={auto.stop} onClick={onStop}>{auto.stop ? 'Останавливаю…' : 'Стоп'}</button>}
    </div>
  );
}
