import { ReactNode, useEffect, useState } from 'react';
import { EXCHANGE } from './config';
import { LEVELS, num, STAR_LEVELS } from './data';

import frame1 from './art/rank/frame1.webp';
import frame2 from './art/rank/frame2.webp';
import frame3 from './art/rank/frame3.webp';
import frame4 from './art/rank/frame4.webp';
import frame5 from './art/rank/frame5.webp';
import frame6 from './art/rank/frame6.webp';
import frame7 from './art/rank/frame7.webp';
import money1 from './art/rank/money1.webp';
import money2 from './art/rank/money2.webp';
import money3 from './art/rank/money3.webp';
import money4 from './art/rank/money4.webp';
import money5 from './art/rank/money5.webp';
import money6 from './art/rank/money6.webp';
import money7 from './art/rank/money7.webp';
import item1 from './art/rank/item1.webp';
import item2 from './art/rank/item2.webp';
import item3 from './art/rank/item3.webp';
import item4 from './art/rank/item4.webp';
import item5 from './art/rank/item5.webp';
import item6 from './art/rank/item6.webp';
import item7 from './art/rank/item7.webp';

export const RANKS = [
  { name: 'Малой', frame: frame1, item: item1, money: money1, thing: 'кепка' },
  { name: 'Пацан', frame: frame2, item: item2, money: money2, thing: 'чётки' },
  { name: 'Бригадир', frame: frame3, item: item3, money: money3, thing: 'мобила' },
  { name: 'Здоровяк', frame: frame4, item: item4, money: money4, thing: 'цепь' },
  { name: 'Авторитет', frame: frame5, item: item5, money: money5, thing: 'перстень' },
  { name: 'Смотрящий', frame: frame6, item: item6, money: money6, thing: 'очки' },
  { name: 'Пахан', frame: frame7, item: item7, money: money7, thing: 'шляпа' },
];
export const thresholds = EXCHANGE ? LEVELS : STAR_LEVELS;
export const levelOf = (turnover: number) => thresholds.filter((x) => turnover >= x).length;
const unit = EXCHANGE ? '₴' : '★';

/** Аватарка в рамке своего звания. */
export const Framed = ({ level, children }: { level: number; children: ReactNode }) => (
  <span className="framed">{children}<img src={RANKS[level - 1]!.frame} alt="" /></span>);

export function RankList({ turnover }: { turnover: number }) {
  const level = levelOf(turnover);
  return (<>{RANKS.map((r, i) => (
    <div key={r.name} className={`pl rank ${i < level ? '' : 'locked'} ${i === level - 1 ? 'now' : ''}`}>
      <img src={r.money} alt="" />
      <span><b>{r.name}</b><small>{i ? `от ${num(thresholds[i]!, 0)} ${unit}` : 'с первого дня'}, {r.thing}</small></span>
      <img className="thing" src={r.item} alt="" />
    </div>))}</>);
}

const SEEN = 'menyala.rank';
/** Один раз поздравляем с новым званием. */
export function RankUp({ turnover }: { turnover: number }) {
  const [show, setShow] = useState(0);
  useEffect(() => {
    if (!(turnover > 0)) return;
    const level = levelOf(turnover);
    try {
      const seen = Number(localStorage.getItem(SEEN)) || 1;
      if (level > seen) { localStorage.setItem(SEEN, String(level)); setShow(level); }
    } catch { /* без памяти браузера обходимся без заставки */ }
  }, [turnover]);
  if (!show) return null;
  const r = RANKS[show - 1]!;
  return (<button type="button" className="rankup" onClick={() => setShow(0)}>
    <small>Новое звание</small><b>Теперь ты {r.name}!</b>
    <span className="framed"><img src={r.item} alt="" /><img src={r.frame} alt="" /></span>
    <img className="money" src={r.money} alt="" /><small>Жми, чтобы продолжить</small>
  </button>);
}
