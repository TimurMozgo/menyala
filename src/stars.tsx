import { CSSProperties, useEffect, useState } from 'react';
import operator from './art/op.webp';
import stamp from './art/stamp.webp';
import tileStar from './art/tile_star.webp';
import { username } from './check';
import { ALFA_PER_BOUGHT_STAR } from './config';
import { num } from './data';
import { feel, playWin } from './fx';
import { getMine, cancelOrder, createOrder, getOrder, getShop, paidOrder, Shop, StarOrder, STATUS, TONE } from './server';
import { Sheet, Top } from './ui';
import { UserPic } from './userpic';
import { shrinkReceipt } from './receipt';
import { poll } from './poll';

const tg = () => (window as any).Telegram?.WebApp;
/** Покупка идёт и внутри Telegram: так решил владелец. Там ссылки ton:// не открываются, поэтому кнопки кошелька нет. */
const inTelegram = () => !!tg()?.initData;
const query = new URLSearchParams(location.search);
export const starsLink = query.has('stars');

const ID = 'menyala-star-order';
export const savedOrder = () => { try { return localStorage.getItem(ID) ?? ''; } catch { return ''; } };
/** Заявки этого браузера, за которые ALFA ещё не начислены. */
const OPEN = 'menyala-star-open';
export const openOrders = (): string[] => { try { return JSON.parse(localStorage.getItem(OPEN) ?? '[]'); } catch { return []; } };
export const settleOrder = (id: string) => { try { localStorage.setItem(OPEN, JSON.stringify(openOrders().filter((x) => x !== id))); } catch { /* приватный режим */ } };
/** Все заявки этого браузера, новые первыми: из них кабинет собирает «Мои заявки». */
const PAST = 'menyala-star-history';
export const pastOrders = (): string[] => {
  try { const list: string[] = JSON.parse(localStorage.getItem(PAST) ?? '[]'); const last = savedOrder(); return last && !list.includes(last) ? [last, ...list] : list; } catch { return []; }
};
/** Сервер ответил, а части заявок у него нет (их стёрли): забываем и на телефоне. */
export const syncOrders = async (): Promise<StarOrder[]> => {
  const asked = pastOrders(), found = asked.length ? await getMine(asked) : [];
  const gone = asked.filter((id) => !found.some((o) => o.id === id));
  if (gone.length) try {
    localStorage.setItem(PAST, JSON.stringify(pastOrders().filter((id) => !gone.includes(id))));
    if (gone.includes(savedOrder())) localStorage.removeItem(ID);
    localStorage.setItem(OPEN, JSON.stringify(openOrders().filter((id) => !gone.includes(id))));
  } catch { /* приватный режим */ }
  return found;
};
const remember = (id: string) => { try { localStorage.setItem(PAST, JSON.stringify([id, ...pastOrders().filter((x) => x !== id)].slice(0, 20))); localStorage.setItem(ID, id); localStorage.setItem(OPEN, JSON.stringify([...openOrders(), id].slice(-20))); } catch { /* заявка видна, пока открыта страница */ } };
const text = (e: unknown) => (e instanceof Error ? e.message : 'Не получилось, попробуйте ещё раз.');
const USDT = 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs';

/** Цена и статус оператора. undefined: ещё не пришли. */
export function useShop() {
  const [shop, setShop] = useState<Shop>();
  const [fail, setFail] = useState('');
  useEffect(() => {
    const load = () => getShop().then((s) => { setShop(s); setFail(''); }, (e) => setFail(text(e)));
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  return { shop, fail };
}

export function BuyStars({ start, back, made }: { start: string; back(): void; made(o: StarOrder): void }) {
  const { shop, fail } = useShop();
  const me: string = tg()?.initDataUnsafe?.user?.username ?? '';
  const [to, setTo] = useState((query.get('to') ?? '').replace(/[^@a-z0-9_]/gi, '').slice(0, 33));
  const [count, setCount] = useState(start || (query.get('stars') ?? '').replace(/\D/g, '').slice(0, 6) || '100');
  const [note, setNote] = useState('');
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setNote(''), [to, count]);
  const n = Number(count) || 0, cost = shop ? Math.ceil(Math.round(n * shop.starUsd * 1e6) / 1e4) / 100 : NaN;
  const quick = [50, 100, 500, 1000], ready = username(to) && n >= 50;
  const submit = async () => {
    setBusy(true);
    try { const o = await createOrder(to, n); remember(o.id); made(o); } catch (e) { setNote(text(e)); setAsk(false); setBusy(false); }
  };
  const go = () => {
    feel('tap');
    setAsk(true);
  };
  return (<><Top title="Звёзды Telegram" back={back} /><div className="bd">
    <div className="starhead">
      <p className="paper"><b>1 ★ = {shop ? num(shop.starUsd, 4) : '…'} $</b>Подгони себе или корешу</p>
      <img className="bigstar" src={tileStar} alt="" />
    </div>
    <label className="pl field"><small>Кому занести</small><span className="row"><UserPic name={to} /><input value={to} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="@username" onChange={(e) => setTo(e.target.value.replace(/[^@a-z0-9_]/gi, '').slice(0, 33))} />{me && <button type="button" className="chip" onClick={() => setTo(`@${me}`)}>Себе</button>}</span></label>
    {to && !username(to) && <p className="warn sm" role="status">Username: от 5 до 32 символов, латиница, цифры и «_».</p>}
    <label className="pl field"><small>Сколько звёзд</small><span className="row"><input className="big" inputMode="numeric" placeholder="от 50" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, '').slice(0, 6))} /><i>★</i></span></label>
    <div className="seg" style={{ '--i': Math.max(0, quick.indexOf(n)), '--n': 4, '--on': quick.includes(n) ? 1 : 0 } as CSSProperties}>{quick.map((x) => <button key={x} aria-pressed={n === x} onClick={() => setCount(String(x))}>{x}</button>)}</div>
    <div className="row dim sm"><span>К оплате ≈ {num(cost)} USDT</span><span>Кэшбэк {num(n * ALFA_PER_BOUGHT_STAR, 0)} ALFA</span></div>
    {shop && !shop.operator && <p className="note" role="status">Оператор отошёл, заявки пока не принимаем. Загляните позже.</p>}
    {(note || fail) && <p className="note" role="status">{note || fail}</p>}
    <div className="sp" />
    {count && n < 50 && <p className="warn sm" role="status">Минимум 50 звёзд.</p>}
    <button className="gold" disabled={!ready || !shop?.operator} onClick={go}>Купить за {num(cost)} USDT</button>
    {ask && <Sheet title="Всё верно?" onClose={() => setAsk(false)}>
      <p className="dim">{num(n)} звёзд занесём сюда:</p>
      <UserPic name={to} big />
      <p className="pl mono confirm">@{to.replace('@', '')}</p>
      <p className="warn sm">Звёзды, выданные не тому, не вернуть.</p>
      <button className="gold" disabled={busy} onClick={() => void submit()}>{busy ? 'Секунду…' : 'Да, всё верно'}</button>
      <button className="ghost" onClick={() => setAsk(false)}>Исправить</button>
    </Sheet>}
  </div></>);
}

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const SAY: Partial<Record<StarOrder['status'], string>> = { check: 'Секунду, смотрю перевод', payout: 'Деньги вижу, покупаю звёзды', dispute: 'Перевод не сходится, разбираюсь', refund: 'Деньги отправили обратно', rejected: 'Заявку отклонили' };

export function StarOrderScreen({ start, now, home, again }: { start: StarOrder; now: number; home(): void; again(): void }) {
  const [o, setO] = useState(start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string[]>([]);
  const [receipt, setReceipt] = useState('');
  const attach = (file?: File) => {
    if (!file) return;
    setNote('');
    void shrinkReceipt(file).then(setReceipt, () => setNote('Не получилось прочитать картинку. Нужен скрин в PNG или JPG.'));
  };
  const live = o.status !== 'done' && o.status !== 'refund';
  useEffect(() => {
    if (!live) return;
    return poll(() => getOrder(o.id).then((x) => { if (x.status === 'done' && o.status !== 'done') { feel('win'); playWin(); } setO(x); }), 7000);
  }, [o.id, o.status, live]);
  const act = async (f: (id: string) => Promise<StarOrder>) => {
    feel('tap'); setBusy(true); setNote('');
    try { setO(await f(o.id)); } catch (e) { setNote(text(e)); }
    setBusy(false);
  };
  // Скопированная плашка плавно зеленеет и остаётся зелёной: видно, что уже перенесли в кошелёк.
  const copy = (label: string, v: string) => void navigator.clipboard?.writeText(v).then(() => { setNote(''); setCopied((c) => [...c, label]); }, () => setNote('Не получилось, выделите вручную.'));
  const line = (label: string, value: string, cls = '') => <div className={`pl field ${copied.includes(label) ? 'copied' : ''}`}><small>{label}</small><span className="row"><span className={cls}>{value || '[КОШЕЛЁК]'}</span>{value && <button className="ic" aria-label={`Копировать: ${label}`} onClick={() => copy(label, value)}>⧉</button>}</span></div>;
  const late = o.status === 'closed' || (o.status === 'wait' && o.deadline <= now);

  if (late) return (<><Top title="Оплата" back={home} /><div className="bd">
    <div className="pl center"><b className="warn">Заявка №{o.no} закрыта</b><span className="dim">Не переводите по старым реквизитам.</span></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    <button className="gold" onClick={again}>Создать новую заявку</button>
    <button className="ghost" disabled={busy} onClick={() => void act((id) => paidOrder(id))}>Я уже перевёл</button>
  </div></>);
  if (o.status === 'wait') return (<><Top title="Оплата" back={home} /><div className="bd">
    <div className="timer" role="timer">{clock(o.deadline - now)}</div>
    {line('Переведи ровно, USDT', o.amount, 'big')}
    {line('Кошелёк, только сеть TON', o.wallet, 'mono')}
    {line('Комментарий к переводу', String(o.no), 'big')}
    <p className="dim sm center">По точной сумме и комментарию мы узнаём ваш перевод. {num(o.stars)} ★ для @{o.username}.</p>
    <label className={`pl field receipt ${receipt ? 'copied' : ''}`}><small>Скрин оплаты</small><span className="row">
      {receipt && <img src={`data:image/jpeg;base64,${receipt}`} alt="Прикреплённый скрин" />}
      <span>{receipt ? 'Прикреплён, нажми чтобы заменить' : 'Нажми и прикрепи скрин'}</span>
      <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; attach(f); }} />
    </span></label>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    {!inTelegram() && <a className="ghost" href={`ton://transfer/${o.wallet}?jetton=${USDT}&amount=${Math.round(Number(o.amount) * 1e6)}&text=${o.no}`}>Открыть кошелёк</a>}
    <button className="green" disabled={busy || !receipt} onClick={() => void act((id) => paidOrder(id, receipt))}>{busy ? 'Отправляю…' : receipt ? 'Я занёс' : 'Сначала прикрепи скрин'}</button>
    <button className="link" disabled={busy} onClick={() => void act(cancelOrder)}>Отменить заявку</button>
  </div></>);
  const done = o.status === 'done', mid = o.status === 'payout';
  return (<><Top title={STATUS[o.status]} back={home} /><div className="bd">
    <div className="steps"><span className="d">✓<small>Заявка</small></span><em /><span className={done || mid ? 'd' : 'c'}>{done || mid ? '✓' : o.status === 'rejected' ? '✕' : '2'}<small>Проверка</small></span><em /><span className={done ? 'd' : mid ? 'c' : ''}>{done ? '✓' : '3'}<small>Звёзды</small></span></div>
    <div className="oper">{!done && <p className="say">{SAY[o.status]}</p>}<img src={operator} alt="Оператор на телефоне" />{done && <img className="stamp" src={stamp} alt="Всё ровно!" />}</div>
    <div className={`pl center ${TONE[o.status]}`}><b>{STATUS[o.status]}</b>{o.reason && <span>Причина: {o.reason}</span>}</div>
    <div className="pl"><div className="row"><span className="dim">Заявка</span><b>№{o.no}</b></div><div className="row"><span className="dim">Кому</span><b>@{o.username}</b></div><div className="row"><span className="dim">{done ? 'Выдано' : 'Звёзд'}</span><b>{num(o.stars)} ★</b></div><div className="row"><span className="dim">Сумма</span><b>{o.amount} USDT</b></div></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    <p className="dim sm center">{live ? 'Страницу можно закрыть: заявка останется в кабинете этого браузера.' : ''}</p>
    {o.status === 'rejected' && <button className="ghost" onClick={again}>Создать новую заявку</button>}
    <button className="gold" onClick={home}>На главную</button>
  </div></>);
}
