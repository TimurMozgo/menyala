import { CSSProperties, ReactNode, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import gang from './art/gang.webp';
import operator from './art/op.webp';
import coinBase from './art/coin_base.webp';
import coinGram from './art/coin_gram.webp';
import coinUsdt from './art/coin_usdt.webp';
import tileStar from './art/tile_star.webp';
import tileHand from './art/tile_hand.webp';
import tilePendant from './art/tile_pendant.webp';
import chain from './art/chain.webp';
import chainOff from './art/chain_off.webp';
import { Admin } from './admin';
import { Carousel } from './banners';
import { addressHint, cardNumber, maskCard, maskTon, tonAddress, username } from './check';
import { CFG, Prize } from './config';
import { alfaPerUah, BOXES, Coin, COINS, draw, giftSet, KIND, LEVELS, num, rate } from './data';
import { feel, isMuted, playWin, setMuted } from './fx';
import { Opening } from './opening';
import { preload, Sheet, Top } from './ui';
import stamp from './art/stamp.webp';
import { Ava, tgUser, Tutorial } from './tutorial';
import './fonts.css';
import './app.css';

type Screen = 'start' | 'home' | 'swap' | 'pay' | 'check' | 'boxes' | 'stars' | 'me';
interface Order { no: number; sell: boolean; coin: Coin; uah: number; amount: number; to: string; rate: number; deadline: number; receipt: string; done: boolean }
interface Wallet { alfa: number; stars: number; gram: number; bonus: number; readyAt: number; turnover: number; topUp: number; topUpDay: string }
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
    <div className="hero"><h1 className="neon">МЕНЯЛА</h1><p>обмен по-пацански</p><img src={gang} alt="Пятеро братков: Шнырь, Пацан, Бригадир, Здоровяк и Авторитет" /></div>
    <button className="gold" onClick={go}>Заходи</button>
  </div>);
}

function Home({ go, wait, bonus }: { go(s: Screen, coin?: Coin): void; wait: string; bonus: number }) {
  return (<><Top title="МЕНЯЛА" /><div className="bd">
    <div className="g2">
      <button className="tile" style={{ '--c': '#2f9e74' } as CSSProperties} onClick={() => go('swap')}><b>Крипта</b><span className="coins" aria-hidden="true"><img src={coinBase} alt="" />{[coinGram, coinUsdt].map((c, i) => <span key={c.slice(-24)} className={`coin ${i ? 'front' : 'back'}`}><img src={c} alt="" /><i style={{ maskImage: `url(${c})`, WebkitMaskImage: `url(${c})` }} /></span>)}</span></button>
      <button className="tile" style={{ '--c': '#c9992e' } as CSSProperties} onClick={() => go('stars')}><b>Звёзды</b><span className="swing" aria-hidden="true"><img src={tileHand} alt="" /><img className="pendant" src={tilePendant} alt="" /></span></button>
    </div>
    {CFG.boxes[0]!.on && <button className="free" onClick={() => go('boxes')}><span><b>Бесплатный бокс</b><small>{wait ? (bonus ? `Бонусных открытий: ${bonus}` : `Снова через ${wait}`) : 'Открыть сейчас'}</small></span><img src={BOXES[0]!.cut} alt="" /></button>}
    <section className="pl rates" aria-label="Курс сейчас">
      <div className="rate dim"><span>Курс</span><span>Купить</span><span>Продать</span></div>
      {COINS.map((c) => <button key={c} className="rate" onClick={() => go('swap', c)}><b>{c}</b><span>{num(rate(c, false))} ₴</span><span>{num(rate(c, true))} ₴</span></button>)}
    </section>
    <div className="pl row"><span className={CFG.operator ? 'ok' : 'dim'}>● {CFG.operator ? 'Оператор на связи' : 'Оператор отошёл, заявка подождёт'}</span><span className="dim">Сеть TON</span></div>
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
    <div className="pl field"><small>Заноси сюда</small><span className="row"><span className={`big mono ${order.sell ? '' : 'card-no'}`}>{target || (order.sell ? '[КОШЕЛЁК]' : '[КАРТА]')}</span>{target && <button className="ic" aria-label="Копировать" onClick={() => void navigator.clipboard?.writeText(target).then(() => setNote('Скопировано.'), () => setNote('Не получилось, выделите вручную.'))}>⧉</button>}</span></div>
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
    <div className="row sm"><span className="dim">Выбирай, что вскрываем</span><b className="money">{num(wallet.alfa)} ALFA</b></div>
    <div className="g2">{on.map(({ b, i }) => (
      <button key={i} className={`card ${i === 4 ? 'wide' : ''}`} style={{ '--c': b.color } as CSSProperties} onClick={() => { feel('tap'); pick(i); }}>
        <b>{b.name}</b><img src={b.art} alt="" /><span className="price">{price(i)}</span>
      </button>))}</div>
    <Carousel />
  </div></>);
}

function Stars({ go, back }: { go(n: number, to: string): void; back(): void }) {
  const me: string = tg()?.initDataUnsafe?.user?.username ?? '';
  const [to, setTo] = useState('');
  const [count, setCount] = useState('100');
  const [note, setNote] = useState('');
  useEffect(() => setNote(''), [to, count]);
  const n = Number(count) || 0, uah = n * CFG.starPrice;
  const submit = () => {
    feel('tap');
    go(n, to.trim());
    setNote('Это макет: заявка никуда не отправлена.');
  };
  return (<><Top title="Звёзды Telegram" back={back} /><div className="bd">
    <div className="starhead">
      <p className="paper"><b>1 ★ = {num(CFG.starPrice)} ₴</b>Подгони себе или корешу</p>
      <img className="bigstar" src={tileStar} alt="" />
    </div>
    <label className="pl field"><small>Кому занести</small><span className="row"><input value={to} autoCapitalize="none" placeholder="@username" onChange={(e) => setTo(e.target.value.replace(/[^@a-z0-9_]/gi, '').slice(0, 33))} /><button type="button" className="chip" onClick={() => (me ? setTo(`@${me}`) : setNote('Ваш @username подставится внутри Telegram.'))}>Себе</button></span></label>
    {to && !username(to) && <p className="warn sm" role="status">Username: от 5 до 32 символов, латиница, цифры и «_».</p>}
    <Field label="Сколько звёзд" unit="★"><input className="big" inputMode="numeric" placeholder="от 50" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, '').slice(0, 6))} /></Field>
    <div className="seg" style={seg([50, 100, 500, 1000].indexOf(n), 4)}>{[50, 100, 500, 1000].map((x) => <button key={x} aria-pressed={n === x} onClick={() => setCount(String(x))}>{x}</button>)}</div>
    <div className="row dim sm"><span>К оплате {num(uah)} ₴</span><span>Кэшбэк {num(uah * alfaPerUah(), 0)} ALFA</span></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="sp" />
    {count && n < 50 && <p className="warn sm" role="status">Минимум 50 звёзд.</p>}
    <button className="gold" disabled={!username(to) || n < 50} onClick={submit}>Купить за {num(uah)} ₴</button>
  </div></>);
}

function Me({ wallet, order, expired, withdraw, exchange, openOrder, back }: { wallet: Wallet; order?: Order; expired: boolean; withdraw(): string; exchange(): string; openOrder(): void; back(): void }) {
  const [note, setNote] = useState('');
  const [mute, setMute] = useState(isMuted());
  const gifts = wallet.stars >= CFG.minWithdraw ? giftSet(wallet.stars) : [], total = gifts.reduce((a, b) => a + b, 0);
  const level = LEVELS.filter((x) => wallet.turnover >= x).length;
  const link = 't.me/menyala_bot?start=ref_7Q2K';
  return (<><Top title="Мой кабинет" back={back} /><div className="bd">
    <div className="pl">
      <div className="row start-row"><Ava /><b>{tgUser()?.first_name ?? 'Гость'}</b></div>
      <div><div className="big">{num(wallet.alfa)} ALFA</div><div className="dim">{num(wallet.stars)} ★ выиграно, {short(wallet.gram)} GRAM</div></div>
      <div className="chain" role="img" aria-label={`Уровень ${level} из 5`}><img src={chainOff} alt="" /><img src={chain} alt="" style={{ clipPath: `inset(0 ${100 - level * 20}% 0 0)` }} /></div>
      <div className="dim sm">Уровень {level}: {BOXES[level - 1]!.who}{level < 5 && `. До следующего обменяй ${num(LEVELS[level]! - wallet.turnover, 0)} ₴`}</div>
    </div>
    <div className="pl"><b>Приведи кента</b><div className="dim sm">Бесплатный бокс за каждого друга и {num(CFG.referral)}% ALFA с его покупок</div>
      <button className="gold mini" onClick={() => { feel('tap'); void navigator.clipboard?.writeText(`https://${link}`).then(() => setNote('Ссылка скопирована.'), () => setNote(link)); }}>Отправить ссылку</button></div>
    {order && <button className="pl row" onClick={openOrder}><span>Заявка №{order.no}</span><span className={order.done ? 'ok' : expired ? 'warn' : 'money'}>{order.done ? 'Выполнено' : expired ? 'Аннулирована' : 'В работе'}</span></button>}
    <div className="sp" />
    {note && <p className="note" role="status">{note}</p>}
    {wallet.stars >= 1 && <button className="ghost" onClick={() => setNote(exchange())}>Обменять {num(wallet.stars)} ★ на {num(Math.floor(wallet.stars * CFG.alfaPerStar))} ALFA</button>}
    <button className="ghost" disabled={!total} onClick={() => setNote(withdraw())}>{total ? `Вывести ${num(total)} ★ подарками` : `До вывода ещё ${num(Math.max(0, CFG.minWithdraw - wallet.stars))} ★`}</button>
    <button className="link" onClick={() => { setMuted(!mute); setMute(!mute); }}>{mute ? 'Звук выключен' : 'Звук включён'}</button>
  </div></>);
}

/** Порядок вкладок: куда по меню идём, оттуда и выезжает экран. */
/** Ссылка из игры (?barsetka) открывает сразу бесплатный бокс. */
const deep = /[?&]barsetka\b/.test(location.search);
const ORDER: Record<Screen, number> = { start: 0, home: 1, swap: 2, pay: 3, check: 4, stars: 5, boxes: 6, me: 7 };

function App() {
  const [screen, setScreen] = useState<Screen>(deep ? 'boxes' : 'start');
  // target: куда нажали (меню отзывается сразу), screen: что сейчас на экране, пока старый гаснет.
  const [target, setTarget] = useState<Screen>(deep ? 'boxes' : 'start');
  const [coin, setCoin] = useState<Coin>('USDT');
  const [prefill, setPrefill] = useState('');
  const [order, setOrder] = useState<Order>();
  const [wallet, setWallet] = useState<Wallet>({ alfa: 600, stars: 133, gram: 0, bonus: 1, readyAt: 0, turnover: 0, topUp: 0, topUpDay: '' });
  const [picked, setPicked] = useState<number | undefined>(deep && CFG.boxes[0]!.on ? 0 : undefined);
  const [lack, setLack] = useState<number>();
  const [opening, setOpening] = useState<{ box: number; prize: Prize; n: number }>();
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
  const enter = () => { home(); setHelp(true); };
  const canFree = !wait || wallet.bonus > 0;
  const affordable = (i: number) => (CFG.boxes[i]!.price ? wallet.alfa >= CFG.boxes[i]!.price : canFree);

  const open = (i: number) => {
    const cfg = CFG.boxes[i]!;
    if (!cfg.price && !canFree) return;
    if (wallet.alfa < cfg.price) { setPicked(undefined); setOpening(undefined); return setLack(i); }
    const prize = draw(cfg.prizes);
    setWallet((w) => ({
      ...w,
      alfa: w.alfa - cfg.price + (prize.kind === 'ALFA' ? prize.amount : 0),
      stars: w.stars + (prize.kind === 'STAR' ? prize.amount : 0),
      gram: w.gram + (prize.kind === 'GRAM' ? prize.amount : 0),
      bonus: !cfg.price && wait ? w.bonus - 1 : w.bonus,
      readyAt: !cfg.price && !wait ? Date.now() + 86_400_000 : w.readyAt,
    }));
    setPicked(undefined); setOpening({ box: i, prize, n: Date.now() });
  };
  const confirm = () => {
    if (!order || order.done) return;
    setOrder({ ...order, done: true });
    setWallet((w) => ({ ...w, turnover: w.turnover + order.uah, alfa: w.alfa + (order.sell ? 0 : Math.floor(order.uah * alfaPerUah())) }));
  };
  const again = () => {
    if (!opening) return '';
    const price = CFG.boxes[opening.box]!.price;
    return price ? `Ещё раз за ${num(price)} ALFA` : wallet.bonus > 0 ? 'Открыть бонусный' : '';
  };

  if (screen === 'start') return <div className={`app ${leaving ? 'leaving' : ''}`}><Start go={enter} /></div>;
  const tabs = [['home', 'Главная'], ['swap', 'Обмен'], ['boxes', 'Фарт']] as const;
  const withNav = screen === 'home' || screen === 'swap' || screen === 'boxes' || screen === 'stars' || screen === 'me';
  const lackNeed = lack === undefined ? 0 : CFG.boxes[lack]!.price - wallet.alfa;
  const lackStars = Math.ceil(lackNeed / CFG.alfaPerStar);
  const leftToday = Math.max(0, CFG.topUpLimit - (wallet.topUpDay === today() ? wallet.topUp : 0));
  const cheaper = lack === undefined ? undefined : [...BOXES.keys()].reverse().find((i) => i < lack && CFG.boxes[i]!.on && affordable(i));
  const box = picked === undefined ? undefined : BOXES[picked]!;
  return (
    <div className="app">
      <main key={screen} className={leaving ? 'leaving' : `from-${dir}`}>
        {screen === 'home' ? <Home go={go} wait={wait} bonus={wallet.bonus} />
          : screen === 'swap' ? <Swap coin={coin} setCoin={setCoin} start={prefill} back={home} submit={(o) => { setOrder({ ...o, no: 1047 + Math.floor(Math.random() * 900), deadline: Date.now() + 15 * 60_000, receipt: '', done: false }); go('pay'); }} />
          : screen === 'pay' && order ? <Pay order={order} now={now} back={() => go('swap')} renew={() => go('swap')} sent={(receipt) => { setOrder({ ...order, receipt }); go('check'); }} />
          : screen === 'check' && order ? <Check order={order} confirm={confirm} home={home} />
          : screen === 'boxes' ? <Boxes wallet={wallet} wait={wait} pick={setPicked} back={home} />
          : screen === 'stars' ? <Stars back={home} go={() => {}} />
          : <Me wallet={wallet} order={order} expired={!!order && !order.receipt && order.deadline <= now} back={home} openOrder={() => go(order!.done || order!.receipt ? 'check' : 'pay')}
              withdraw={() => { const sum = giftSet(wallet.stars).reduce((a, b) => a + b, 0); setWallet((w) => ({ ...w, stars: w.stars - sum })); return `Макет: в настоящем боте придут подарки на ${sum} ★.`; }}
              exchange={() => { const got = Math.floor(wallet.stars * CFG.alfaPerStar); setWallet((w) => ({ ...w, stars: 0, alfa: w.alfa + got })); return `Зачислено ${num(got)} ALFA.`; }} />}
      </main>
      {withNav && <nav className="nav">
        <div className="pill"><span className="slider" aria-hidden="true" style={{ transform: `translateX(${Math.max(0, tabs.findIndex((t) => t[0] === target)) * 100}%)`, opacity: tabs.some((t) => t[0] === target) ? 1 : 0 }} />{tabs.map(([id, label]) => <button key={id} aria-current={target === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}</div>
        <button className="avabtn" aria-label="Кабинет" aria-current={target === 'me' ? 'page' : undefined} onClick={() => go('me')}><Ava /></button>
      </nav>}
      {help && <Tutorial onClose={() => setHelp(false)} />}
      {box && <Sheet title={`${box.name}: ${box.who}`} onClose={() => setPicked(undefined)}>
        <img className="sheetart" src={box.cut} alt="" />
        <table><caption>Что может выпасть</caption><tbody>{CFG.boxes[picked!]!.prizes.map((x, i) => <tr key={i}><td>{num(x.amount, 4)} {KIND[x.kind]}</td><td>{num(x.chance)}%</td></tr>)}</tbody></table>
        <button className="gold" disabled={!CFG.boxes[picked!]!.price && !canFree} onClick={() => open(picked!)}>{CFG.boxes[picked!]!.price ? `Открыть за ${num(CFG.boxes[picked!]!.price)} ALFA` : !canFree ? `Доступно через ${wait}` : 'Открыть бесплатно'}</button>
      </Sheet>}
      {lack !== undefined && lackNeed > 0 && <Sheet title={`Не хватает ${num(lackNeed)} ALFA`} onClose={() => setLack(undefined)}>
        {alfaPerUah() > 0 && <><p>Обменяйте ещё на {num(Math.ceil(lackNeed / alfaPerUah()))} ₴, и они ваши.</p>
          <button className="gold" onClick={() => { const uah = String(Math.ceil(lackNeed / alfaPerUah())); setLack(undefined); go('swap'); setPrefill(uah); }}>Обменять</button></>}
        {lackStars <= leftToday
          ? <button className="ghost" onClick={() => { setWallet((w) => ({ ...w, alfa: w.alfa + lackNeed, topUp: (w.topUpDay === today() ? w.topUp : 0) + lackStars, topUpDay: today() })); setPicked(lack); setLack(undefined); }}>Доплатить {num(lackStars)} ★ (макет)</button>
          : <p className="dim sm">Доплата звёздами: сегодня не больше {num(leftToday)} ★, а нужно {num(lackStars)} ★.</p>}
        {cheaper !== undefined && <button className="ghost" onClick={() => { setLack(undefined); setPicked(cheaper); }}>Открыть бокс подешевле</button>}
      </Sheet>}
      {opening && <Opening key={opening.n} index={opening.box} prize={opening.prize} again={again()} onAgain={() => open(opening.box)} onClose={() => setOpening(undefined)} />}
    </div>
  );
}

function Root() {
  const [admin, setAdmin] = useState(location.hash === '#admin');
  useEffect(() => {
    const on = () => setAdmin(location.hash === '#admin');
    addEventListener('hashchange', on);
    tg()?.ready?.(); tg()?.expand?.();
    return () => removeEventListener('hashchange', on);
  }, []);
  return admin ? <Admin /> : <App />;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
