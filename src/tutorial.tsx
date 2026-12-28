import { useState } from 'react';
import b1 from './art/bratok1.webp';
import b2 from './art/bratok2.webp';
import b3 from './art/bratok3.webp';
import b4 from './art/bratok4.webp';
import b5 from './art/bratok5.webp';
import { EXCHANGE } from './config';
import { feel } from './fx';

/** Пользователь Telegram. Вне Telegram и при закрытой приватности данных может не быть. */
export const tgUser = (): { first_name?: string; photo_url?: string } | undefined => (window as any).Telegram?.WebApp?.initDataUnsafe?.user;

export function Ava() {
  const user = tgUser();
  const [broken, setBroken] = useState(false);
  if (user?.photo_url && !broken) return <img className="ava" src={user.photo_url} alt="" onError={() => setBroken(true)} />;
  return <span className="ava letter" aria-hidden="true">{(user?.first_name?.trim() || 'Гость').slice(0, 1).toUpperCase()}</span>;
}

const STEPS = EXCHANGE ? [
  [b1, 'Здорово, браток!', 'Это «Меняла». Меняем гривну на USDT и GRAM и обратно, через нашего оператора. Покажу, что к чему.'],
  [b2, 'Выбери обмен', 'Купить или продать. Впиши сумму и куда занести: адрес кошелька или номер карты.'],
  [b3, 'Проверь всё', 'Глянь адрес и карту ещё раз. Ошибся в букве, и деньги уедут не туда.'],
  [b4, '15 минут', 'Переведи и приложи чек. На всё 15 минут фраерского времени. Не успел, заявка аннулируется.'],
  [b5, 'Забирай своё', 'Оператор проверит чек и занесёт. За обмен капает кэшбэк, трать его в «Фарте».'],
] as const : [
  [b1, 'Здорово, браток!', 'Это «Меняла». Продаём звёзды Telegram за USDT, через нашего оператора. Покажу, что к чему.'],
  [b2, 'Выбери звёзды', 'Впиши, сколько звёзд и кому занести: себе или корешу, по @username.'],
  [b3, 'Проверь всё', 'Глянь @username ещё раз. Ошибся в букве, и звёзды уйдут не туда.'],
  [b4, '15 минут', 'Переведи точную сумму USDT в сети TON и укажи номер заявки в комментарии. Не успел, заявка закроется.'],
  [b5, 'Забирай своё', 'Оператор увидит перевод и занесёт звёзды. А пока ждёшь, загляни в «Фарт».'],
] as const;

export function Tutorial({ onClose }: { onClose(): void }) {
  const [i, setI] = useState(0);
  const [art, title, text] = STEPS[i]!;
  const last = i === STEPS.length - 1;
  return (
    <div className="tut" role="dialog" aria-modal="true" aria-label="Обучалка">
      <div className="tutin">
        {!last && <button className="tutskip" onClick={onClose}>Пропустить</button>}
        <div className="tutart"><img key={i} src={art} alt="" /></div>
        <section className="pl tuttext" aria-live="polite"><h2>{title}</h2><p>{text}</p></section>
        <div className="tutdots">{STEPS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}</div>
        <button className="gold" onClick={() => { feel('tap'); if (last) onClose(); else setI(i + 1); }}>{last ? 'Погнали!' : 'Дальше'}</button>
      </div>
    </div>
  );
}
