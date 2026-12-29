/**
 * «Меняла»: сервер заявок на Google Таблице. Заменяет функцию Supabase.
 * 1. Создайте таблицу, откройте Расширения → Apps Script и вставьте этот файл целиком.
 * 2. Настройки проекта (шестерёнка) → Свойства скрипта: OPERATOR_KEY = свой ключ, от 16 знаков.
 * 3. Выберите функцию setup и нажмите «Выполнить», разрешите доступ.
 * 4. Развернуть → Новое развертывание → Веб-приложение: выполнять «от моего имени», доступ «Все».
 * Ключ хранится только в свойствах скрипта, не в таблице и не в коде.
 */
var ADMIN_ID = 8147881651; // Telegram ID, кому бот пишет о заявках
var SITE = 'https://timurmozgo.github.io/menyala/zvezdy/';
var note = null; // сообщение админу: отправляется после снятия блокировки
var WALLET = 'UQADek6md1mcky6bDdM-CMdMm9ewJXypyDUopwlTORX2aT_o';
var COLS = ['id', 'no', 'created', 'deadline', 'username', 'stars', 'amount', 'wallet', 'status', 'ref', 'updated'];
var MOVES = { wait: ['check'], check: ['payout', 'dispute'], payout: ['done', 'dispute'], dispute: ['payout', 'refund'], closed: ['dispute'], done: [], refund: [] };

function setup() {
  var book = SpreadsheetApp.getActive();
  var make = function (name, rows) {
    if (book.getSheetByName(name)) return;
    var s = book.insertSheet(name);
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).setNumberFormat('@'); // всё текстом, чтобы суммы не превращались в даты
    s.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    s.setFrozenRows(1);
  };
  make('Заявки', [COLS]);
  make('Настройки', [['что', 'значение'], ['starUsd', '0.018'], ['wallet', WALLET], ['minutes', '15'], ['operator', 'нет']]);
  make('Журнал', [['когда', 'заявка', 'кто', 'было', 'стало']]);
}

function doGet() { return reply({ ok: 'Меняла: сервер заявок работает.' }); }

function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents);
    note = null;
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    var result;
    try { result = route(String(q.path || ''), q.body, String(q.key || '')); } finally { lock.releaseLock(); }
    if (note) notify(note.order, note.receipt, note.from);
    return reply(result);
  } catch (err) {
    if (!err.refuse) console.error(err);
    return reply({ error: err.refuse ? err.message : 'Сервер споткнулся, попробуйте ещё раз.' });
  }
}

function reply(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
function refuse(message) { var e = new Error(message); e.refuse = true; throw e; }
function sheet(name) { return SpreadsheetApp.getActive().getSheetByName(name); }

function settings() {
  var map = {};
  sheet('Настройки').getDataRange().getDisplayValues().slice(1).forEach(function (r) { map[r[0]] = String(r[1]).trim(); });
  return { starUsd: Number(map.starUsd.replace(',', '.')), wallet: map.wallet, minutes: Number(map.minutes), operator: map.operator === 'да' };
}
function saveSettings(s) {
  sheet('Настройки').getRange(2, 1, 4, 2).setNumberFormat('@').setValues([['starUsd', String(s.starUsd)], ['wallet', s.wallet], ['minutes', String(s.minutes)], ['operator', s.operator ? 'да' : 'нет']]);
}

function orders() {
  // Берём то, что видно в ячейке: число, принятое таблицей за дату, читается как было.
  return sheet('Заявки').getDataRange().getDisplayValues().slice(1).map(function (r, i) {
    var o = { row: i + 2 };
    COLS.forEach(function (c, k) { o[c] = String(r[k]); });
    return o;
  });
}
/** Не appendRow: он сам угадывает тип и делает из суммы 1.8067 дату. Сначала «простой текст», потом значения. */
function addRow(name, values) {
  var s = sheet(name);
  s.getRange(s.getLastRow() + 1, 1, 1, values.length).setNumberFormat('@').setValues([values.map(String)]);
}
function view(o) {
  return { id: o.id, no: Number(o.no), username: o.username, stars: Number(o.stars), amount: String(o.amount).replace(',', '.'), wallet: o.wallet, status: o.status, created: Number(o.created), deadline: Number(o.deadline) };
}
function move(o, to, who) {
  var was = o.status;
  o.status = to;
  sheet('Заявки').getRange(o.row, COLS.indexOf('status') + 1).setValue(to);
  sheet('Заявки').getRange(o.row, COLS.indexOf('updated') + 1).setNumberFormat('@').setValue(String(Date.now()));
  addRow('Журнал', [new Date().toISOString(), o.no, who, was, to]);
  return view(o);
}
/** Просроченные неоплаченные заявки закрываются при любом обращении к списку. */
function fresh() {
  var list = orders();
  list.forEach(function (o) { if (o.status === 'wait' && Number(o.deadline) < Date.now()) move(o, 'closed', 'server'); });
  return list;
}
function find(list, id) {
  var o = list.filter(function (x) { return x.id === id; })[0];
  if (!o) refuse('Заявка не найдена.');
  return o;
}

/**
 * Пишет админу в Telegram. Токен бота лежит в свойствах скрипта BOT_TOKEN.
 * Заявка уже сохранена: если Telegram не ответил, она всё равно видна в админке.
 */
function notify(o, receipt, from) {
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token) return;
  var who = /^[a-zA-Z0-9_]{4,32}$/.test(from.username) ? '@' + from.username : 'не назвался';
  if (from.id % 1 === 0 && from.id > 0) who += ' · ID ' + from.id;
  var text = [
    (o.status === 'dispute' ? 'Спор (оплата после закрытия): заявка №' : 'Новая заявка №') + o.no,
    'Клиент: ' + who,
    'Товар: ' + o.stars + ' STARS · TELEGRAM',
    'Сумма: ' + o.amount + ' USDT, комментарий ' + o.no,
    'Получатель: @' + o.username,
    (receipt ? 'Чек прикреплён. ' : 'Чека нет. ') + 'Проверьте поступление в кошельке перед выдачей: скрин можно подделать.'
  ].join('\n');
  var payload = { chat_id: String(ADMIN_ID), reply_markup: JSON.stringify({ inline_keyboard: [[{ text: 'Открыть заявки', web_app: { url: SITE + '#operator' } }]] }) };
  if (receipt) { payload.caption = text; payload.photo = Utilities.newBlob(Utilities.base64Decode(receipt), 'image/jpeg', 'check.jpg'); } else payload.text = text;
  try {
    var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + (receipt ? 'sendPhoto' : 'sendMessage'), { method: 'post', payload: payload, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) console.error('Telegram: ' + res.getResponseCode() + ' ' + res.getContentText());
  } catch (e) { console.error('Telegram не ответил'); } // текст ошибки содержит адрес с токеном, в журнал его не пишем
}

/** Запустите один раз из редактора: даёт разрешение на отправку и проверяет токен. */
function testBot() {
  var token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token) throw new Error('Добавьте BOT_TOKEN в свойства скрипта.');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', { method: 'post', payload: { chat_id: String(ADMIN_ID), text: 'Меняла: уведомления о заявках подключены.' }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Telegram ответил: ' + res.getContentText());
}

/** Адрес TON: 48 символов и контрольная сумма CRC16. */
function tonAddress(s) {
  if (!/^(UQ|EQ)[A-Za-z0-9_+\/-]{46}$/.test(s)) return false;
  var b = Utilities.base64DecodeWebSafe(s.replace(/\+/g, '-').replace(/\//g, '_')).map(function (x) { return x & 255; });
  var crc = 0;
  for (var i = 0; i < 34; i++) {
    crc ^= b[i] << 8;
    for (var k = 0; k < 8; k++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc === ((b[34] << 8) | b[35]);
}

function create(body) {
  var username = String(body.username || '').trim().replace(/^@/, ''), stars = Number(body.stars);
  if (!/^[a-z][a-z0-9_]{4,31}$/i.test(username)) refuse('Проверьте @username.');
  if (!(stars % 1 === 0 && stars >= 50 && stars <= 999999)) refuse('Минимум 50 звёзд.');
  var s = settings();
  if (!s.operator || !tonAddress(s.wallet)) refuse('Оператор отошёл, заявки пока не принимаем.');
  var list = fresh(), now = Date.now();
  // Адресов клиентов Google не показывает, поэтому предел общий.
  if (list.filter(function (o) { return o.status === 'wait'; }).length >= 100 || list.filter(function (o) { return Number(o.created) > now - 3600000; }).length >= 60) refuse('Слишком много заявок подряд, попробуйте позже.');
  var cents = Math.ceil(Math.round(stars * s.starUsd * 1e6) / 1e4);
  var taken = {};
  list.forEach(function (o) { if (['wait', 'check', 'dispute'].indexOf(o.status) >= 0) taken[o.amount] = true; });
  var free = [];
  for (var t = 1; t <= 99; t++) { var a = ((cents * 100 + t) / 1e4).toFixed(4); if (!taken[a]) free.push(a); }
  if (!free.length) refuse('Слишком много одинаковых заявок, попробуйте через пару минут.');
  var o = {
    id: Utilities.getUuid(), no: String(1048 + list.length), created: String(now), deadline: String(now + s.minutes * 60000), username: username,
    stars: String(stars), amount: free[Math.floor(Math.random() * free.length)], wallet: s.wallet, status: 'wait',
    ref: /^[a-z0-9]{8}$/.test(body.ref) ? body.ref : '', updated: String(now),
  };
  addRow('Заявки', COLS.map(function (c) { return o[c]; }));
  return view(o);
}

function route(path, body, key) {
  var p = path.split('/').filter(String);
  body = body || {};
  if (p[0] === 'config') { var c = settings(); return { starUsd: c.starUsd, minutes: c.minutes, operator: c.operator && tonAddress(c.wallet) }; }
  if (p[0] === 'orders' && p.length === 1) return create(body);
  if (p[0] === 'orders') {
    var o = find(fresh(), p[1]);
    if (p.length === 2) return view(o);
    if (p[2] === 'cancel' && o.status === 'wait') return move(o, 'closed', 'client');
    if (p[2] === 'paid') {
      if (o.status !== 'wait' && o.status !== 'closed') return view(o); // повторное нажатие не шлёт второе сообщение
      var receipt = String(body.receipt || '');
      // Только JPEG и не больше ~1 МБ: приложение само сжимает скрин до такого.
      if (receipt && !(receipt.indexOf('/9j/') === 0 && receipt.length < 1500000 && /^[A-Za-z0-9+\/=]+$/.test(receipt))) refuse('Не получилось прочитать скрин, прикрепите другой.');
      var moved = move(o, o.status === 'wait' ? 'check' : 'dispute', 'client');
      note = { order: moved, receipt: receipt, from: body.from || {} };
      return moved;
    }
    refuse('С этой заявкой так уже нельзя.');
  }
  if (p[0] === 'operator') {
    var secret = PropertiesService.getScriptProperties().getProperty('OPERATOR_KEY') || '';
    if (secret.length < 16) refuse('Ключ оператора ещё не задан в свойствах скрипта.');
    if (key !== secret) { Utilities.sleep(1500); refuse('Неверный ключ.'); }
    if (p.length === 1) {
      var hot = ['check', 'payout', 'dispute'];
      var list = fresh().sort(function (a, b) { return (hot.indexOf(b.status) >= 0) - (hot.indexOf(a.status) >= 0) || b.created - a.created; });
      return { settings: settings(), orders: list.slice(0, 100).map(view) };
    }
    if (p[1] === 'settings') {
      var next = { starUsd: Number(body.starUsd), minutes: Number(body.minutes), wallet: String(body.wallet || '').trim(), operator: body.operator === true };
      if (!(next.starUsd > 0 && next.starUsd < 10)) refuse('Проверьте цену звезды.');
      if (!(next.minutes % 1 === 0 && next.minutes >= 5 && next.minutes <= 120)) refuse('Время на оплату: от 5 до 120 минут.');
      if (next.wallet && !tonAddress(next.wallet)) refuse('В адресе кошелька ошибка.');
      if (next.operator && !next.wallet) refuse('Сначала укажите кошелёк.');
      saveSettings(next);
      return settings();
    }
    if (p[1] === 'orders' && p.length === 3) {
      var x = find(fresh(), p[2]);
      if (body.was !== x.status) refuse('Заявка уже изменилась, обновите страницу.');
      if (MOVES[x.status].indexOf(body.status) < 0) refuse('Такой переход запрещён.');
      return move(x, body.status, 'operator');
    }
  }
  refuse('Нет такого адреса.');
}
