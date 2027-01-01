import { CSSProperties, ReactNode, StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Framed, levelOf, RankList, RANKS, RankUp, thresholds } from './ranks';
import gang from './art/gang.webp';
import operator from './art/op.webp';
import coinBase from './art/coin_base.webp';
import coinGram from './art/coin_gram.webp';
import coinUsdt from './art/coin_usdt.webp';
import tileHand from './art/tile_hand.webp';
import tilePendant from './art/tile_pendant.webp';
import bratokCoins from './art/bratok2.webp';
import bratokLook from './art/bratok3.webp';
import chain from './art/chain.webp';
import chainOff from './art/chain_off.webp';
import { Admin } from './admin';
import { Operator } from './operator';
import { sendVisit, exchangeStars, Friends, getFriends, getOrder, getWallet, openBox, Purse, StarOrder, STATUS, TONE, Out } from './server';
import { Decide } from './decide';
import { poll } from './poll';
import { username } from './check';
import { UserPic } from './userpic';
import { BuyStars, pastOrders, savedOrder, syncOrders, StarOrderScreen, starsLink, useShop } from './stars';
import { Carousel } from './banners';
import { addressHint, cardNumber, maskCard, maskTon, tonAddress } from './check';
import { ALFA_PER_BOUGHT_STAR, CFG, EXCHANGE, Prize } from './config';
import { alfaPerUah, BOXES, Coin, COINS, draw, giftSet, KIND, num, rate } from './data';
import { feel, isMuted, playWin, setMuted } from './fx';
import { Auto, Opening } from './opening';
import { Withdraw } from './withdraw';
import { Payouts } from './payouts';
import { AlfaCounter } from './counter';
import { preload, Sheet, Top } from './ui';
import { hasKey, isOwner } from './owner';
import stamp from './art/stamp.webp';
import { Ava, tgUser, Tutorial } from './tutorial';
import './fonts.css';
import './app.css';

type Screen = 'start' | 'home' | 'swap' | 'pay' | 'check' | 'boxes' | 'stars' | 'starpay' | 'me';
interface Order { no: number; sell: boolean; coin: Coin; uah: number; amount: number; to: string; rate: number; deadline: number; receipt: string; done: boolean }
interface Wallet { alfa: number; stars: number; gram: number; bonus: number; readyAt: number; turnover: number; topUp: number; topUpDay: string; paid?: string[] }
/** Баланс считает и хранит сервер, здесь только то, что он прислал. */
const EMPTY: Wallet = { alfa: 0, stars: 0, gram: 0, bonus: 0, readyAt: 0, turnover: 0, topUp: 0, topUpDay: '', paid: [] };
const tg = () => (window as any).Telegram?.WebApp;
const today = () => new Date().toDateString();
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
  return [h, Math.floor((s % 3600) / 60), s % 60].slice(h ? 0 : 1).map((x) => String(x).padStart(2, '0')).join(':');
};
const short = (n: number) => num(n, 4);
/** Какой кнопке переключателя светиться: подсветка переезжает плавно. */
const seg = (i: number, count: number) => ({ '--i': Math.max(0, i), '--n': count, '--on': i < 0 ? 0 : 1 }) as CSSProperties;

function Field({ label, unit, children }: { label: string; unit?: ReactNode; children: ReactNode }) {
  return <label className="pl field"><small>{label}</small><span className="row">{children}{unit && <i>{unit}</i>}</span></label>;
}
function Start({ go }: { go(): void }) {
  return (<div className="start">
    <div className="hero"><h1 className="neon">МЕНЯЛА</h1><p>обмен по-пацански</p><img src={gang} alt="Пятеро братков: Малой, Пацан, Бригадир, Здоровяк и Авторитет" /></div>
    <button className="gold" onClick={go}>Заходи</button>
  </div>);
}

function Home({ go, wait, bonus, star }: { go(s: Screen, coin?: Coin): void; wait: string; bonus: number; star?: StarOrder }) {
  const { shop, fail } = useShop();
  const live = star && !['done', 'closed', 'refund', 'rejected'].includes(star.status);
  // Вход в админку для хозяина: пять быстрых нажатий на название.
  const taps = useRef({ n: 0, at: 0 });
  const secret = () => {
    const t = taps.current, now = Date.now();
    t.n = now - t.at < 700 ? t.n + 1 : 1; t.at = now;
    if (t.n >= 5) location.hash = 'admin';
  };
  return (<><Top title="МЕНЯЛА" tap={secret} /><div className="bd">
    <div className={EXCHANGE ? 'g2' : 'g2 one'}>
      {EXCHANGE && <button className="tile" style={{ '--c': '#2f9e74' } as CSSProperties} onClick={() => go('swap')}><b>Крипта</b><span className="coins" aria-hidden="true"><img src={coinBase} alt="" />{[coinGram, coinUsdt].map((c, i) => <span key={c.slice(-24)} className={`coin ${i ? 'front' : 'back'}`}><img src={c} alt="" /><i style={{ maskImage: `url(${c})`, WebkitMaskImage: `url(${c})` }} /></span>)}</span></button>}
      <button className="tile" style={{ '--c': '#c9992e' } as CSSProperties} onClick={() => go('stars')}><b>Звёзды</b>{!EXCHANGE && <span className="price-list">{[50, 100, 500].map((n) => <span key={n}><span>{n} ★</span><span>{shop ? num(Math.ceil(Math.round(n * shop.starUsd * 1e6) / 1e4) / 100) : '…'} USDT</span></span>)}</span>}<span className="swing" aria-hidden="true"><img src={tileHand} alt="" /><img className="pendant" src={tilePendant} alt="" /></span></button>
    </div>
    {CFG.boxes[0]!.on && <button className="free" onClick={() => go('boxes')}><span><b>Бесплатный бокс</b><small>{wait ? (bonus ? `Бонусных открытий: ${bonus}` : `Снова через ${wait}`) : 'Открыть сейчас'}</small></span><img src={BOXES[0]!.cut} alt="" /></button>}
    {EXCHANGE ? <section className="pl rates" aria-label="Курс сейчас">
      <div className="rate dim"><span>Курс</span><span>Купить</span><span>Продать</span></div>
      {COINS.map((c) => <button key={c} className="rate" onClick={() => go('swap', c)}><b>{c}</b><span>{num(rate(c, false))} ₴</span><span>{num(rate(c, true))} ₴</span></button>)}
    </section> : live ? <button className="pl how" onClick={() => go('starpay')}>
      <img src={bratokLook} alt="" />
      <b>Заявка №{star.no}</b><span className="money">{STATUS[star.status]}</span><span className="thin">{num(star.stars)} ★ для @{star.username}</span><span className="thin">Нажми, чтобы открыть</span>
    </button> : <section className="pl how" aria-label="Как это работает">
      <img src={bratokCoins} alt="" />
      <b>Как это работает</b>
      <ol><li>Выбери, сколько звёзд и кому</li><li>Переведи USDT в сети TON</li><li>Оператор занесёт звёзды</li></ol>
    </section>}
    {!EXCHANGE && <Carousel />}
    {!EXCHANGE ? <div className="pl row"><span className={shop?.operator ? 'ok' : 'dim'}>● {shop?.operator ? 'Оператор на связи' : shop ? 'Оператор отошёл, приём закрыт' : fail || 'Узнаём, на месте ли оператор'}</span></div> : <div className="pl row"><span className={CFG.operator ? 'ok' : 'dim'}>● {CFG.operator ? 'Оператор на связи' : 'Оператор отошёл, заявка подождёт'}</span><span className="dim">Сеть TON</span></div>}
  </div></>);
}

function Swap({ coin, setCoin, start, submit, back }: { coin: Coin; setCoin(c: Coin): void; start: string; submit(o: Omit<Order, 'no' | 'deadline' | 'receipt' | 'done'>): void; back(): void }) {
  const [sell, setSell] = useState(false);
  const [value, setValue] = useState(start);
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [ask, setAsk] = useState(false);
  useEffect(() => setNote(''), [coin, sell, value, to]);
  const r = rate(coin, sell), n = Number(value.replace(',', '.')) || 0;
  const down = !Number.isFinite(r); // нет свежего курса GRAM
  // Покупая, вводят гривны; продавая — крипту.
  const uah = sell ? n * r : n, amount = sell ? n : n / r;
  const valid = sell ? cardNumber(to) : tonAddress(to);
  const hint = addressHint(sell, to);
  const go = () => { feel('tap'); if (n && valid && !down) setAsk(true); };
  return (<><Top title="Обмен" back={back} /><div className="bd">
    <div className="seg" style={seg(sell ? 1 : 0, 2)}><button aria-pressed={!sell} onClick={() => { setSell(false); setValue(''); setTo(''); }}>Купить</button><button aria-pressed={sell} onClick={() => { setSell(true); setValue(''); setTo(''); }}>Продать</button></div>
    <div className="seg" style={seg(COINS.indexOf(coin), 2)}>{COINS.map((c) => <button key={c} aria-pressed={coin === c} onClick={() => { feel('tick'); setCoin(c); }}>{c}</button>)}</div>
    <Field label="Отдаёшь" unit={sell ? coin : 'UAH'}><input className="big" inputMode="decimal" placeholder="0" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, '').slice(0, 10))} /></Field>
    <div className="pl field"><small>Получаешь</small><span className="row"><span className="big">{sell ? num(uah) : num(amount, coin === 'USDT' ? 2 : 4)}</span><i>{sell ? 'UAH' : coin}</i></span></div>
    <Field label={sell ? 'Куда занести баблос' : 'Куда занести крипту'}><input value={to} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode={sell ? 'numeric' : 'text'} placeholder={sell ? 'Номер карты, 16 цифр' : 'Адрес кошелька TON'} aria-invalid={!!hint} onChange={(e) => setTo(sell ? maskCard(e.target.value) : maskTon(e.target.value))} />{valid && <b className="ok">✓</b>}</Field>
    {hint && <p className="warn sm" role="status">{hint}</p>}
    <div className="row dim sm"><span>1 {coin} = {num(r)} ₴</span>{!sell && <span>Кэшбэк {num(uah * alfaPerUah(), 0)} ALFA</span>}</div>
    {down && <p className="note" role="status">Курс GRAM сейчас недоступен, обмен GRAM временно закрыт.</p>}
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    <button className="gold" disabled={!n || !valid || down} onClick={go}>Погнали!</button>
    {ask && !down && <Sheet title="Всё верно?" onClose={() => setAsk(false)}>
      <p className="dim">{sell ? 'Гривны занесём на эту карту:' : 'Крипту занесём на этот кошелёк в сети TON:'}</p>
      <p className="pl mono confirm">{to}</p>
      <p className="warn sm">Перевод по чужому адресу не вернуть.</p>
      <button className="gold" onClick={() => submit({ sell, coin, uah, amount, to, rate: r })}>Да, всё верно</button>
      <button className="ghost" onClick={() => setAsk(false)}>Исправить</button>
    </Sheet>}
  </div></>);
}

function Pay({ order, now, sent, back, renew }: { order: Order; now: number; sent(receipt: string): void; back(): void; renew(): void }) {
  const [file, setFile] = useState('');
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');
  const left = order.deadline - now;
  const target = order.sell ? CFG.wallet : CFG.card;
  const sum = order.sell ? `${short(order.amount)} ${order.coin}` : `${num(order.uah)} ₴`;
  // Не успел за 15 минут: заявка аннулирована, реквизиты прячем, чтобы не переводили вдогонку.
  if (left <= 0) return (<><Top title="Оплата" back={back} /><div className="bd">
    <div className="timer" role="timer">00:00</div>
    <div className="pl center"><b className="warn">Заявка №{order.no} аннулирована</b><span className="dim">Время на оплату вышло. Не переводите по старым реквизитам.</span></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    <button className="gold" onClick={renew}>Создать новую заявку</button>
    <button className="ghost" onClick={() => setNote(`Это макет: в боевой версии здесь откроется чат с оператором по заявке №${order.no}.`)}>Я уже перевёл</button>
  </div></>);
  return (<><Top title="Оплата" back={back} /><div className="bd">
    <div className={`pl field ${copied ? 'copied' : ''}`}><small>Заноси сюда</small><span className="row"><span className={`big mono ${order.sell ? '' : 'card-no'}`}>{target || (order.sell ? '[КОШЕЛЁК]' : '[КАРТА]')}</span>{target && <button className="ic" aria-label="Копировать" onClick={() => void navigator.clipboard?.writeText(target).then(() => { setNote(''); setCopied(true); }, () => setNote('Не получилось, выделите вручную.'))}>⧉</button>}</span></div>
    <div className="timer" role="timer">{clock(left)}</div>
    <div className="pl center"><span>Переведи <b>{sum}</b>{order.sell ? ' на кошелёк' : ' на карту'}</span></div>
    <p className="paper">Переведи → приложи {order.sell ? 'скрин' : 'чек'} → жди</p>
    <label className="pl dash"><b>{file || (order.sell ? 'Прикрепить скрин перевода' : 'Загрузить чек')}</b><small>{file ? 'Выбрать другой файл' : 'Фото или PDF'}</small><input type="file" accept="image/*,application/pdf" hidden onChange={(e) => setFile(e.target.files?.[0]?.name.slice(0, 30) ?? '')} /></label>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    <button className="green" onClick={() => { if (!file) return setNote('Сначала прикрепите чек.'); feel('tap'); sent(file); }}>Я занёс</button>
  </div></>);
}

function Check({ order, confirm, home }: { order: Order; confirm(): void; home(): void }) {
  const [note, setNote] = useState('');
  return (<><Top title="Проверка" back={home} /><div className="bd">
    <div className="steps"><span className="d">✓<small>Заявка</small></span><em /><span className={order.done ? 'd' : 'c'}>{order.done ? '✓' : '2'}<small>Проверка</small></span><em /><span className={order.done ? 'd' : ''}>{order.done ? '✓' : '3'}<small>Выплата</small></span></div>
    <div className="oper">{!order.done && <p className="say">Секунду, проверяю чек</p>}<img src={operator} alt="Оператор на телефоне" />{order.done && <img className="stamp" src={stamp} alt="Всё ровно!" />}</div>
    <div className="pl"><div className="row"><span className="dim">Заявка</span><b>№{order.no}</b></div><div className="row"><span className="dim">{order.done ? 'Получено' : 'Получишь'}</span><b>{order.sell ? `${num(order.uah)} ₴` : `${num(order.amount, order.coin === 'USDT' ? 2 : 4)} ${order.coin}`}</b></div></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    {!order.done && <button className="ghost" onClick={() => { feel('boom'); playWin(); confirm(); }}>Макет: оператор подтвердил</button>}
    <button className="gold" onClick={order.done ? home : () => setNote('Это макет: в боевой версии здесь откроется чат с оператором.')}>{order.done ? 'На главную' : 'Связаться с оператором'}</button>
  </div></>);
}

function Boxes({ wallet, wait, pick, back }: { wallet: Wallet; wait: string; pick(i: number): void; back(): void }) {
  const price = (i: number) => (CFG.boxes[i]!.price ? `${num(CFG.boxes[i]!.price)} ALFA` : wait ? (wallet.bonus ? `Бонус: ${wallet.bonus}` : wait) : 'Даром');
  const on = BOXES.map((b, i) => ({ b, i })).filter((x) => CFG.boxes[x.i]!.on);
  return (<><Top title="Боксы" back={back} /><div className="bd">
    <div className="row sm"><span className="dim">Выбирай, что вскрываем</span><AlfaCounter value={wallet.alfa} /></div>
    <div className="g2">{on.map(({ b, i }) => (
      <button key={i} className={`card ${i === 4 ? 'wide' : ''}`} style={{ '--c': b.color } as CSSProperties} onClick={() => { feel('tap'); pick(i); }}>
        <b>{b.name}</b><img src={b.art} alt="" /><span className="price">{price(i)}</span>
      </button>))}</div>
    <Carousel />
  </div></>);
}

type Part = 'ranks' | 'orders' | 'prizes' | 'friend' | 'more';
function Me({ outs, apply, wallet, openStar, order, expired, withdraw, exchange, openOrder, help, back }: { outs: Out[]; apply(w: Purse): void; wallet: Wallet; openStar(o: StarOrder): void; order?: Order; expired: boolean; withdraw(): string; exchange(): Promise<string>; openOrder(): void; help(): void; back(): void }) {
  const [note, setNote] = useState('');
  const [mute, setMute] = useState(isMuted());
  const [part, setPart] = useState<Part>();
  const [list, setList] = useState<StarOrder[]>();
  const gifts = wallet.stars >= CFG.minWithdraw ? giftSet(wallet.stars) : [], total = gifts.reduce((a, b) => a + b, 0);
  const level = levelOf(wallet.turnover);
  const rank = RANKS[level - 1]!;
  const [invite, setInvite] = useState<Friends>();
  const [noLink, setNoLink] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [, setSynced] = useState(0);
  // Счётчик берём из памяти телефона, поэтому при входе сверяем её с сервером.
  useEffect(() => { void syncOrders().then(() => setSynced(1), () => {}); }, []);
  const count = pastOrders().length + (order ? 1 : 0);
  const open = (p: Part) => {
    feel('tap'); setNote(''); setPart(p);
    if (p === 'friend') { setNoLink(''); void getFriends().then(setInvite, (e) => setNoLink(e instanceof Error ? e.message : 'Не получилось, попробуйте позже.')); }
    if (p === 'orders') void syncOrders().then(setList, () => setList([]));
  };
  // Пока список открыт, статусы обновляются сами: плашка меняет цвет без перезахода.
  useEffect(() => {
    if (part !== 'orders') return;
    return poll(() => syncOrders().then(setList), 15_000);
  }, [part]);
  const item = (p: Part, title: string, sub: string) => (
    <button type="button" className="pl menu" onClick={() => open(p)}><span><b>{title}</b><small>{sub}</small></span><i aria-hidden="true">›</i></button>);
  const TITLES: Record<Part, string> = { ranks: 'Мои звания', orders: 'Мои заявки', prizes: 'Мои призы', friend: 'Приведи кента', more: 'Настройки' };
  return (<><Top title="Мой кабинет" back={back} /><div className="bd">
    <div className="pl">
      <div className="row rankhead"><Framed level={level}><Ava /></Framed><span><b>{tgUser()?.first_name ?? 'Гость'}</b><small>{rank.name}</small></span><img src={rank.money} alt="" /></div>
      <div><div className="big">{num(wallet.alfa)} ALFA</div><div className="dim">{num(wallet.stars)} ★ выиграно{EXCHANGE && `, ${short(wallet.gram)} GRAM`}</div></div>
      <div className="chain" role="img" aria-label={`Уровень ${level} из ${RANKS.length}`}><img src={chainOff} alt="" /><img src={chain} alt="" style={{ clipPath: `inset(0 ${100 - level * 100 / RANKS.length}% 0 0)` }} /></div>
      <div className="dim sm">Уровень {level}: {rank.name}{level < RANKS.length && `. До следующего ${EXCHANGE ? 'обменяй' : 'купи'} ${num(thresholds[level]! - wallet.turnover, 0)} ${EXCHANGE ? '₴' : '★'}`}</div>
    </div>
    {item('ranks', 'Мои звания', `${rank.name}, ${level} из ${RANKS.length}`)}
    {item('orders', TITLES.orders, count ? `Всего: ${count}` : 'Пока пусто')}
    {item('prizes', TITLES.prizes, `${num(wallet.stars)} ★ из боксов`)}
    {item('friend', TITLES.friend, 'Твоя ссылка для друзей')}
    {item('more', TITLES.more, 'Звук и обучалка')}
    {isOwner() && <a className="pl menu" href="#admin"><span><b>Админка</b><small>Видите только вы</small></span><i aria-hidden="true">›</i></a>}
    {part && <Sheet title={TITLES[part]} onClose={() => setPart(undefined)}>
      {part === 'ranks' && <RankList turnover={wallet.turnover} />}
      {part === 'orders' && <>
        {order && <button className="pl row" onClick={openOrder}><span>Заявка №{order.no}</span><span className={order.done ? 'ok' : expired ? 'warn' : 'money'}>{order.done ? 'Выполнено' : expired ? 'Аннулирована' : 'В работе'}</span></button>}
        {!list ? <p className="dim">Загружаю…</p> : list.map((o) => <button key={o.id} className={`pl row order ${TONE[o.status]}`} onClick={() => openStar(o)}><span>№{o.no}, {num(o.stars)} ★</span><b>{STATUS[o.status]}</b></button>)}
        {list && !list.length && !order && <p className="dim">{pastOrders().length ? 'Не получилось загрузить, попробуйте позже.' : 'Заявок ещё не было.'}</p>}
      </>}
      {part === 'prizes' && <>
        <div className="big center">{num(wallet.stars)} ★</div>
        {wallet.stars >= 1 && <button className="ghost" onClick={() => { setNote('Секунду…'); void exchange().then(setNote); }}>Обменять {num(wallet.stars)} ★ на {num(Math.floor(wallet.stars * CFG.alfaPerStar))} ALFA</button>}
        {!EXCHANGE ? <Withdraw stars={wallet.stars} min={CFG.minWithdraw} outs={outs} done={apply} /> : <button className="ghost" disabled={!total} onClick={() => setNote(withdraw())}>{total ? `Вывести ${num(total)} ★ подарками` : `До вывода ещё ${num(Math.max(0, CFG.minWithdraw - wallet.stars))} ★`}</button>}
      </>}
      {part === 'friend' && <>
        <p className="dim">{EXCHANGE ? `Бесплатный бокс за каждого друга и ${num(CFG.referral)}% ALFA с его покупок` : 'За каждую звезду, которую купит кореш, вам 1 ALFA.'}</p>
        {!invite ? <p className={noLink ? 'note' : 'dim'} role="status">{noLink || 'Загружаю…'}</p> : <>
          <div className={`pl field ${linkCopied ? 'copied' : ''}`}><small>Ваша ссылка</small><span className="row"><span className="mono">{invite.link}</span></span></div>
          <button className="gold" onClick={() => { feel('tap'); void navigator.clipboard?.writeText(invite.link).then(() => { setNote(''); setLinkCopied(true); }, () => setNote('Не получилось, выделите вручную.')); }}>Скопировать ссылку</button>
          <b>Пришли по вашей ссылке: {invite.friends.length}</b>
          {invite.friends.map((f, i) => <div key={i} className="pl row friend"><span>{username(f.username) ? <UserPic name={f.username} /> : <span className="userpic"><i aria-hidden="true">{(f.name || '?')[0]!.toUpperCase()}</i></span>}{f.username ? `@${f.username}` : f.name || 'Без имени'}</span><span className="dim">{new Date(f.when).toLocaleDateString('ru-RU')}</span></div>)}
          {!invite.friends.length && <p className="dim">Пока никого.</p>}
        </>}
      </>}
      {part === 'more' && <>
        <button className="ghost" onClick={() => { setMuted(!mute); setMute(!mute); }}>{mute ? 'Звук выключен' : 'Звук включён'}</button>
        <button className="ghost" onClick={() => { setPart(undefined); help(); }}>Показать обучалку</button>
      </>}
      {note && <p className="note" role="status">{note}</p>}
    </Sheet>}
  </div></>);
}

/** Порядок вкладок: куда по меню идём, оттуда и выезжает экран. */
/** Ссылка из игры (?barsetka) открывает сразу бесплатный бокс. */
const deep = /[?&]barsetka\b/.test(location.search);
/** Ссылка ?stars=100&to=имя ведёт из Telegram на сайт сразу к покупке звёзд. */
const first: Screen = deep ? 'boxes' : starsLink ? 'stars' : 'start';
const ORDER: Record<Screen, number> = { start: 0, home: 1, swap: 2, pay: 3, check: 4, stars: 5, starpay: 5.5, boxes: 6, me: 7 };

/** Один заход отмечаем один раз, даже если экран перерисовался. */
let visited = false;
function App() {
  useEffect(() => { if (!visited && tg()?.initData) { visited = true; void sendVisit().catch(() => {}); } }, []);
  const [screen, setScreen] = useState<Screen>(first);
  // target: куда нажали (меню отзывается сразу), screen: что сейчас на экране, пока старый гаснет.
  const [target, setTarget] = useState<Screen>(first);
  const [coin, setCoin] = useState<Coin>('USDT');
  const [prefill, setPrefill] = useState('');
  const [order, setOrder] = useState<Order>();
  const [wallet, setWallet] = useState<Wallet>(EMPTY);
  // Цены, призы и курс обмена тоже приходят с сервера: админка меняет их сразу для всех.
  const [outs, setOuts] = useState<Out[]>([]);
  const apply = ({ boxes, alfaPerStar, minWithdraw, outs: mine, ...w }: Purse) => { setOuts(mine ?? []); Object.assign(CFG, { boxes, alfaPerStar, minWithdraw }); setWallet((old) => ({ ...old, ...w })); };
  const [boxNote, setBoxNote] = useState('');
  const opened = useRef(false);
  const [picked, setPicked] = useState<number | undefined>(deep && CFG.boxes[0]!.on ? 0 : undefined);
  const [lack, setLack] = useState<number>();
  const [opening, setOpening] = useState<{ box: number; prize?: Prize; n: number; run: number; auto?: Auto; top: number; before: number }>();
  const [star, setStar] = useState<StarOrder>();
  useEffect(() => { const id = savedOrder(); if (id) void getOrder(id).then(setStar, () => {}); }, [target]);
  // Кэшбэк и бонус за друзей сервер начисляет сам: здесь только обновляем цифры.
  useEffect(() => {
    const fresh = () => {
      const id = savedOrder();
      if (id) void getOrder(id).then(setStar, () => {});
      if (tg()?.initData) void getWallet().then(apply, () => {});
    };
    fresh();
    const t = setInterval(fresh, 60_000);
    return () => clearInterval(t);
  }, [target]);
  const [now, setNow] = useState(Date.now());
  const [dir, setDir] = useState<'right' | 'left'>('right');
  const [help, setHelp] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const wait = wallet.readyAt > now ? clock(wallet.readyAt - now) : '';
  const go = (s: Screen, c?: Coin) => { feel('tick'); setDir(ORDER[s] < ORDER[screen] ? 'left' : 'right'); if (c) setCoin(c); setPrefill(''); setTarget(s); };
  const leaving = target !== screen;
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => { setScreen(target); window.scrollTo(0, 0); }, 160);
    return () => clearTimeout(t);
  }, [target, leaving]);
  useEffect(() => preload([tileHand, tilePendant, coinBase, coinGram, coinUsdt, operator, stamp, ...BOXES.flatMap((b) => [b.art, b.cut])]), []);
  const home = () => go('home');
  const enter = () => {
    home();
    try { if (localStorage.getItem('menyala-tut')) return; localStorage.setItem('menyala-tut', '1'); } catch { /* приватный режим: покажем снова */ }
    setHelp(true);
  };
  const canFree = !wait || wallet.bonus > 0;
  const affordable = (i: number) => (CFG.boxes[i]!.price ? wallet.alfa >= CFG.boxes[i]!.price : canFree);

  /** auto: серия открытий. top: самый дорогой бокс серии, дальше берём тот, на что хватает ALFA. */
  const open = (i: number, series?: { run: number; top: number; auto: Auto }) => {
    if (opened.current || (!CFG.boxes[i]!.price && !canFree)) return;
    if (wallet.alfa < CFG.boxes[i]!.price) { setPicked(undefined); setOpening(undefined); return setLack(i); }
    opened.current = true;
    const n = Date.now();
    // Ролик запускаем сразу по нажатию (иначе телефон включит его без звука), приз подставим, когда ответит сервер.
    setBoxNote(''); setPicked(undefined); setOpening({ box: i, n, run: series?.run ?? n, top: series?.top ?? i, auto: series?.auto, before: wallet.alfa - CFG.boxes[i]!.price });
    void openBox(i).then((r) => { apply(r.wallet); setOpening((o) => (o?.n === n ? { ...o, prize: r.prize } : o)); },
      (e) => { setOpening(undefined); setPicked(i); setBoxNote(e instanceof Error ? e.message : 'Не получилось, попробуйте ещё раз.'); void getWallet().then(apply, () => {}); })
      .finally(() => { opened.current = false; });
  };
  const confirm = () => {
    if (!order || order.done) return;
    setOrder({ ...order, done: true });
    setWallet((w) => ({ ...w, turnover: w.turnover + order.uah, alfa: w.alfa + (order.sell ? 0 : Math.floor(order.uah * alfaPerUah())) }));
  };
  const startAuto = (i: number) => open(i, { run: Date.now(), top: i, auto: { stop: false, over: false } });
  const nextAuto = () => {
    const o = opening;
    if (!o?.auto) return;
    const next = [...BOXES.keys()].reverse().find((i) => i <= o.top && CFG.boxes[i]!.on && CFG.boxes[i]!.price > 0 && CFG.boxes[i]!.price <= wallet.alfa);
    if (o.auto.stop || next === undefined) return setOpening({ ...o, auto: { ...o.auto, over: true, broke: next === undefined } });
    open(next, { run: o.run, top: o.top, auto: o.auto });
  };
  const again = () => {
    if (!opening) return '';
    const price = CFG.boxes[opening.box]!.price;
    return price ? `Ещё раз за ${num(price)} ALFA` : wallet.bonus > 0 ? 'Открыть бонусный' : '';
  };

  if (screen === 'start') return <div className={`app ${leaving ? 'leaving' : ''}`}><Start go={enter} /></div>;
  const tabs = [['home', 'Главная'], EXCHANGE ? ['swap', 'Обмен'] : ['stars', 'Звёзды'], ['boxes', 'Фарт']] as [Screen, string][];
  const withNav = screen === 'home' || screen === 'swap' || screen === 'boxes' || screen === 'stars' || screen === 'me';
  const lackNeed = lack === undefined ? 0 : CFG.boxes[lack]!.price - wallet.alfa;
  const lackStars = Math.ceil(lackNeed / CFG.alfaPerStar);
  const leftToday = Math.max(0, CFG.topUpLimit - (wallet.topUpDay === today() ? wallet.topUp : 0));
  const cheaper = lack === undefined ? undefined : [...BOXES.keys()].reverse().find((i) => i < lack && CFG.boxes[i]!.on && affordable(i));
  const box = picked === undefined ? undefined : BOXES[picked]!;
  return (
    <div className="app">
      <main key={screen} className={leaving ? 'leaving' : `from-${dir}`}>
        {screen === 'home' ? <Home go={go} wait={wait} bonus={wallet.bonus} star={star} />
          : screen === 'swap' ? <Swap coin={coin} setCoin={setCoin} start={prefill} back={home} submit={(o) => { setOrder({ ...o, no: 1047 + Math.floor(Math.random() * 900), deadline: Date.now() + 15 * 60_000, receipt: '', done: false }); go('pay'); }} />
          : screen === 'pay' && order ? <Pay order={order} now={now} back={() => go('swap')} renew={() => go('swap')} sent={(receipt) => { setOrder({ ...order, receipt }); go('check'); }} />
          : screen === 'check' && order ? <Check order={order} confirm={confirm} home={home} />
          : screen === 'boxes' ? <Boxes wallet={wallet} wait={wait} pick={setPicked} back={home} />
          : screen === 'stars' ? <BuyStars start={prefill} back={home} made={(o) => { setStar(o); go('starpay'); }} />
          : screen === 'starpay' && star ? <StarOrderScreen key={star.id} start={star} now={now} home={home} again={() => go('stars')} />
          : <Me outs={outs} apply={apply} wallet={wallet} openStar={(o) => { setStar(o); go('starpay'); }} help={() => setHelp(true)} order={order} expired={!!order && !order.receipt && order.deadline <= now} back={home} openOrder={() => go(order!.done || order!.receipt ? 'check' : 'pay')}
              withdraw={() => { const sum = giftSet(wallet.stars).reduce((a, b) => a + b, 0); setWallet((w) => ({ ...w, stars: w.stars - sum })); return `Макет: в настоящем боте придут подарки на ${sum} ★.`; }}
              exchange={() => { const before = wallet.alfa; return exchangeStars().then((w) => { apply(w); return `Зачислено ${num(w.alfa - before)} ALFA.`; }, (e) => (e instanceof Error ? e.message : 'Не получилось.')); }} />}
      </main>
      {withNav && <nav className="nav">
        <div className="pill"><span className="slider" aria-hidden="true" style={{ transform: `translateX(${Math.max(0, tabs.findIndex((t) => t[0] === target)) * 100}%)`, opacity: tabs.some((t) => t[0] === target) ? 1 : 0 }} />{tabs.map(([id, label]) => <button key={id} aria-current={target === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}</div>
        <button className="avabtn" aria-label="Кабинет" aria-current={target === 'me' ? 'page' : undefined} onClick={() => go('me')}><Ava /></button>
      </nav>}
      {help && <Tutorial onClose={() => setHelp(false)} />}
      <RankUp turnover={wallet.turnover} />
      {box && <Sheet title={`${box.name}: ${box.who}`} onClose={() => { setPicked(undefined); setBoxNote(''); }}>
        <img className="sheetart" src={box.cut} alt="" />
        <table><caption>Что может выпасть</caption><tbody>{CFG.boxes[picked!]!.prizes.map((x, i) => <tr key={i}><td>{num(x.amount, 4)} {KIND[x.kind]}</td><td>{num(x.chance)}%</td></tr>)}</tbody></table>
        {boxNote && <p className="note" role="status">{boxNote}</p>}
        {!tg()?.initData ? <a className="gold" href="https://t.me/MenyalaStarsBot?start=barsetka">Открыть в Telegram</a>
          : <button className="gold" disabled={!CFG.boxes[picked!]!.price && !canFree} onClick={() => open(picked!)}>{CFG.boxes[picked!]!.price ? `Открыть за ${num(CFG.boxes[picked!]!.price)} ALFA` : !canFree ? `Доступно через ${wait}` : 'Открыть бесплатно'}</button>}
        {!!tg()?.initData && CFG.boxes[picked!]!.price > 0 && wallet.alfa >= CFG.boxes[picked!]!.price && <>
          <button className="ghost" onClick={() => startAuto(picked!)}>Авто: открыть на все ALFA</button>
          <p className="dim sm">Боксы откроются сами, один за другим. Когда на этот не хватит, пойдут боксы дешевле.</p>
        </>}
      </Sheet>}
      {lack !== undefined && lackNeed > 0 && <Sheet title={`Не хватает ${num(lackNeed)} ALFA`} onClose={() => setLack(undefined)}>
        {EXCHANGE && alfaPerUah() > 0 && <><p>Обменяйте ещё на {num(Math.ceil(lackNeed / alfaPerUah()))} ₴, и они ваши.</p>
          <button className="gold" onClick={() => { const uah = String(Math.ceil(lackNeed / alfaPerUah())); setLack(undefined); go('swap'); setPrefill(uah); }}>Обменять</button></>}
        {!EXCHANGE ? <><p>Купите ещё {num(Math.max(50, Math.ceil(lackNeed / ALFA_PER_BOUGHT_STAR)), 0)} ★, и ALFA хватит.</p>
          <button className="gold" onClick={() => { const n = String(Math.max(50, Math.ceil(lackNeed / ALFA_PER_BOUGHT_STAR))); setLack(undefined); go('stars'); setPrefill(n); }}>Купить звёзды</button></>
        : lackStars <= leftToday
          ? <button className="ghost" onClick={() => { setWallet((w) => ({ ...w, alfa: w.alfa + lackNeed, topUp: (w.topUpDay === today() ? w.topUp : 0) + lackStars, topUpDay: today() })); setPicked(lack); setLack(undefined); }}>Доплатить {num(lackStars)} ★ (макет)</button>
          : <p className="dim sm">Доплата звёздами: сегодня не больше {num(leftToday)} ★, а нужно {num(lackStars)} ★.</p>}
        {cheaper !== undefined && <button className="ghost" onClick={() => { setLack(undefined); setPicked(cheaper); }}>Открыть бокс подешевле</button>}
      </Sheet>}
      {opening && <Opening key={opening.run} index={opening.box} round={opening.n} prize={opening.prize} alfaBefore={opening.before} alfaAfter={wallet.alfa} auto={opening.auto} again={again()} onAgain={() => open(opening.box)} onNext={nextAuto} onStop={() => setOpening((o) => o?.auto && { ...o, auto: { ...o.auto, stop: true } })} onClose={() => setOpening(undefined)} onBuy={() => { setOpening(undefined); go('stars'); }} onBalance={() => { setOpening(undefined); go('me'); }} />}
    </div>
  );
}

function Root() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    tg()?.ready?.(); tg()?.expand?.();
    return () => removeEventListener('hashchange', on);
  }, []);
  // Админка открывается хозяину в Telegram или тому, чей ключ принял сервер; остальным показываем вход.
  const [, seen] = useState(0);
  // Из кнопки бота Telegram дописывает к адресу свои данные: «#operator&tgWebAppData=…».
  const page = hash.split(/[&?]/)[0]!;
  if (page === '#admin') return isOwner() || hasKey() ? <Admin /> : <Operator entered={() => seen((n) => n + 1)} />;
  if (page === '#out') return <div className="app admin"><header className="top"><strong>Вывод звёзд</strong><a className="chip" href="#admin">Админка</a></header><div className="bd"><Payouts /></div></div>;
  const act = /^#(ok|no)-([0-9a-f-]{36})$/.exec(page);
  if (act) return <Decide id={act[2]!} reject={act[1] === 'no'} />;
  return page === '#operator' ? <Operator /> : <App />;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
