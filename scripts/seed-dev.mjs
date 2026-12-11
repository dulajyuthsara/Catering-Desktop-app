/**
 * Fills an empty development folder with one invented year of work:
 *
 *   npm run seed:dev                          into .dev-data, then `npm run dev`
 *   node scripts/seed-dev.mjs --data-dir=...  into another new folder
 *
 * Every name, number and price is made up. Everything goes through the same checked operations
 * as the interface, in the order in which it would have happened. The script only ever creates:
 * it stops if the folder already has records, and it refuses the folder of the real program.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathsIn, prepareFolders, resolveDataFolder } from '../src/main/app/paths.js';
import { openRecords } from '../src/main/app/startup.js';
import { backupEngine } from '../src/main/app/backup-engine.js';
import { createContext } from '../src/main/context.js';
import { buildRegistry } from '../src/main/ipc/index.js';
import { createServices } from '../src/main/services/index.js';
import { addDays, toBusinessDate } from '../src/shared/dates.js';

const override = process.argv.find((argument) => argument.startsWith('--data-dir=')) ?? '--data-dir=.dev-data';
const folder = resolveDataFolder({ argv: [override], env: process.env });
const programData = process.env.ProgramData ?? process.env.PROGRAMDATA;
if (programData && !path.relative(programData, folder).startsWith('..') && !path.isAbsolute(path.relative(programData, folder))) {
  throw new Error('This looks like the folder of the installed program. Choose a development folder.');
}
const paths = pathsIn(folder);
if (existsSync(paths.databaseFile) || existsSync(paths.markerFile)) {
  throw new Error(`${folder} already has records. Nothing was changed. Use another --data-dir, or remove the folder yourself.`);
}
prepareFolders(paths);

// The same data every time, apart from the dates, so that screenshots can be compared.
let state = 20261208;
function random() {
  state = (state + 0x6D2B79F5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}
const between = (low, high) => low + Math.floor(random() * (high - low + 1));
const pick = (list) => list[between(0, list.length - 1)];
const chance = (probability) => random() < probability;
const named = (nameEn) => items.find((item) => item.nameEn === nameEn).id;
const several = (list, count) => [...list].sort(() => random() - 0.5).slice(0, count);

const today = toBusinessDate(new Date());
let clock = new Date();
const at = (date, time) => new Date(`${date}T${time}:00+05:30`);
const logger = { info() {}, warn() {}, error: (message, data) => console.error(message, data) };
const setClock = (date, time) => {
  const wanted = at(date, time);
  clock = wanted > new Date() ? new Date() : wanted;
};

const start = addDays(today, -370);
setClock(start, '09:00');
const opened = await openRecords({ paths, appVersion: 'dev', clock: () => clock, logger, engine: backupEngine });
if (opened.mode !== 'ready') throw new Error(opened.problem.message);
const context = createContext({ db: opened.db, clock: () => clock, workstation: 'DEV', onCommitted() {} });
const services = createServices(context);
services.desktop = {};
const registry = buildRegistry({ services, logger });

const tryCall = (channel, input) => registry.call(channel, input);
async function call(channel, input) {
  const result = await tryCall(channel, input);
  if (!result.ok) throw new Error(`${channel}: ${JSON.stringify(result.error)}`);
  return result.data;
}
const requestId = () => randomUUID();

services.settings.completeSetup({
  business: {
    name: 'Sample Catering Service', address: '12 Example Road\nSampletown', phone: '011 000 0000',
    terms: 'Sample terms for development only.\nPlease check all equipment when it is delivered.',
  },
  operators: [{ name: 'Nimali' }, { name: 'Kasun' }, { name: 'Dilshan' }], preferences: {}, backup: {},
});
const work = () => services.operators.select({ operatorId: between(1, 3) });
services.operators.select({ operatorId: 1 });

// ---- Catalogue --------------------------------------------------------------------------

/**
 * Sinhala joins these letters with an invisible character (U+200D). It is easily lost in an
 * editor, so the names below are written without it and get it here.
 */
const JOINER = String.fromCharCode(0x200D);
const sinhala = (text) => text.replace(/(්)([රය])/g, `$1${JOINER}$2`);

const EQUIPMENT = {
  'Plates and bowls|පිඟන් සහ බඳුන්': [
    ['Dinner plate', 'පිඟාන', 600, 25, 450], ['Dessert plate', 'අතුරුපස පිඟාන', 400, 15, 300], ['Soup bowl', 'සුප් බඳුන', 300, 15, 320],
    ['Rice plate (melamine)', '', 500, 12, 250], ['Curry bowl (small)', 'හොදි බඳුන (කුඩා)', 120, 30, 600], ['Salad bowl (glass)', 'සලාද බඳුන', 60, 80, 1800],
  ],
  'Cups and glasses|කෝප්ප සහ වීදුරු': [
    ['Tea cup with saucer', 'තේ කෝප්පය', 500, 15, 350], ['Water glass', 'වතුර වීදුරුව', 600, 10, 180], ['Juice glass', 'බීම වීදුරුව', 400, 12, 220], ['Coffee mug', '', 150, 15, 400],
  ],
  'Cutlery|හැඳි ගෑරුප්පු': [
    ['Dinner spoon', 'හැන්ද', 800, 5, 120], ['Fork', 'ගෑරුප්පුව', 800, 5, 120], ['Tea spoon', 'තේ හැන්ද', 600, 4, 80], ['Serving spoon', 'බෙදන හැන්ද', 80, 25, 650], ['Butter knife', '', 300, 5, 130],
  ],
  'Buffet|බුෆේ උපකරණ': [
    ['Buffet set (large)', 'බුෆේ සෙට් (ලොකු)', 14, 1500, 28000], ['Buffet set (small)', 'බුෆේ සෙට් (කුඩා)', 16, 1000, 18000], ['Rice tray', 'බත් තැටිය', 24, 300, 5500],
    ['Juice dispenser', 'බීම යන්ත්රය', 8, 900, 16500], ['Fuel burner', 'ලිප', 40, 150, 2800],
  ],
  'Tables and chairs|මේස සහ පුටු': [
    ['Banquet chair', 'පුටුව', 350, 60, 4500], ['Round table (10 seats)', 'රවුම් මේසය', 36, 450, 22000], ['Buffet table (6 ft)', 'දිග මේසය', 24, 350, 14500], ['Children\'s chair', 'ළමා පුටුව', 60, 40, 2200],
  ],
  'Linen|රෙදිපිළි': [
    ['Chair cover (white)', 'පුටු කවරය', 350, 40, 900], ['Round table cloth', 'මේස රෙද්ද', 45, 250, 3800], ['Satin sash (gold)', '', 300, 20, 350], ['Cloth napkin', 'අත්පිස්නාව', 500, 10, 150],
  ],
  'Kitchen|කුස්සි උපකරණ': [
    ['Large pot (60 L)', 'ලොකු හැළිය', 12, 800, 21000], ['Gas cooker (2 burners)', 'ගෑස් ලිප', 6, 1200, 19500], ['Wash basin', 'සෝදන බේසම', 15, 200, 3200], ['Vegetable basket', 'කූඩය', 40, 50, 750],
  ],
  'Tents and lights|කූඩාරම් සහ ආලෝක': [
    ['Tent (20 x 20 ft)', 'කූඩාරම', 6, 8500, 145000], ['Flood light', 'විදුලි පහන', 20, 350, 8500], ['Pedestal fan', 'විදුලි පංකාව', 14, 600, 13500],
    ['Welcome board with adjustable stand, lights and gold frame (for weddings)', 'ශ්රී ලංකා පිළිගැනීමේ පුවරුව', 2, 2500, 38000],
  ],
};

const FOOD = {
  'Rice|බත්': [
    ['Yellow rice', 'කහ බත්', 180, 95], ['Fried rice', 'ෆ්රයිඩ් රයිස්', 240, 130], ['Ghee rice', 'ගිතෙල් බත්', 260, 150], ['White rice', 'සුදු බත්', 110, 55], ['Biryani', 'බුරියානි', 420, 245],
  ],
  'Meat and fish|මස් සහ මාළු': [
    ['Chicken curry', 'කුකුල් මස් කරිය', 260, 165], ['Devilled chicken', 'ඩෙවල් චිකන්', 290, 185], ['Fish ambul thiyal', 'මාළු ඇඹුල් තියල්', 280, 190], ['Fried fish', 'බැදපු මාළු', 250, 160], ['Prawn curry', 'ඉස්සෝ කරිය', 380, null],
  ],
  'Vegetables|එළවළු': [
    ['Dhal curry', 'පරිප්පු', 80, 35], ['Cashew curry', 'කජු කරිය', 190, 125], ['Brinjal moju', 'වම්බටු මෝජු', 120, 60], ['Potato curry', 'අල කරිය', 90, 42], ['Mixed salad', 'සලාද', 85, 40],
  ],
  'Sides|අතුරු කෑම': [
    ['Papadam', 'පපඩම්', 30, 12], ['Mango chutney', 'අඹ චට්නි', 60, 28], ['Malay pickle', 'අච්චාරු', 90, 45],
  ],
  'Desserts|අතුරුපස': [
    ['Watalappan', 'වටලප්පන්', 180, 95], ['Curd and treacle', 'මුදවපු කිරි සහ පැණි', 160, 90], ['Fruit salad', 'පළතුරු සලාද', 150, 80], ['Ice cream', 'අයිස්ක්රීම්', 140, null],
  ],
  'Drinks|බීම': [
    ['Welcome drink', 'පිළිගැනීමේ බීම', 90, 35], ['Tea', 'තේ', 50, 18], ['Bottled water', 'වතුර බෝතලය', 70, 48],
  ],
};

const splitNames = (names) => { const [nameEn, nameSi] = names.split('|'); return { nameEn, nameSi: sinhala(nameSi) }; };
const items = [];
for (const [names, rows] of Object.entries(EQUIPMENT)) {
  const { id: categoryId } = await call('itemCategories:create', { requestId: requestId(), ...splitNames(names), description: '' });
  for (const [nameEn, nameSi, quantity, price, replacement] of rows) {
    const { id } = await call('items:create', {
      requestId: requestId(), code: await call('items:suggestCode'), nameEn, nameSi: sinhala(nameSi), description: '', categoryId, rentalPriceCents: price * 100,
      replacementPriceCents: replacement * 100, lowStockThreshold: chance(0.6) || nameEn === 'Wash basin' ? Math.max(2, Math.round(quantity * 0.1)) : null, openingQuantity: quantity,
    });
    items.push({ id, nameEn, quantity, perGuest: quantity >= 250 });
  }
}
// Equipment sets at the owner's price (ADR 0011, PC-32). No random draws, so the rest of the year stays the same.
const SETS = [
  ['Set 1: Buffet for 50', 'කට්ටලය 1', 480_000, [['Banquet chair', 50], ['Buffet table (6 ft)', 2], ['Buffet set (large)', 1]]],
  ['Set 2: Table for 10', 'කට්ටලය 2', 120_000, [['Banquet chair', 10], ['Round table (10 seats)', 1], ['Round table cloth', 1]]],
];
for (const [nameEn, nameSi, priceCents, contents] of SETS) {
  await call('equipmentSets:create', {
    requestId: requestId(), nameEn, nameSi: sinhala(nameSi), priceCents, notes: '',
    items: contents.map(([name, quantity]) => ({ itemId: named(name), quantity })),
  });
}
const food = new Map();
for (const [names, rows] of Object.entries(FOOD)) {
  const { id: categoryId } = await call('menuCategories:create', { requestId: requestId(), ...splitNames(names), description: '' });
  const group = [];
  for (const [nameEn, nameSi, price, cost] of rows) {
    const { id } = await call('menuItems:create', {
      requestId: requestId(), code: await call('menuItems:suggestCode'), nameEn, nameSi: sinhala(nameSi), description: '', categoryId, servingUnit: '1 portion',
      sellingPriceCents: price * 100, costCents: cost === null ? null : cost * 100, notes: '',
    });
    group.push(id);
  }
  food.set(splitNames(names).nameEn, group);
}

// ---- Customers --------------------------------------------------------------------------

const FIRST = ['Amal', 'Nadeesha', 'Ruwan', 'Chathuri', 'Saman', 'Ishara', 'Tharindu', 'Malini', 'Pradeep', 'Sanduni', 'Roshan', 'Anoma'];
const LAST = ['Perera', 'Silva', 'Fernando', 'Wickramasinghe', 'Jayasuriya', 'Bandara', 'Gunawardena', 'Rathnayake', 'Dissanayake', 'Herath'];
const PLACES = ['Sample Hall, Example Road', 'Green Garden Hall', 'At home, 45 Test Lane', 'Riverside Community Hall', 'Example Temple Hall', 'School main hall'];
const customers = [];
for (let index = 0; index < 42; index += 1) {
  const name = index === 7 ? 'Example Cooperative Society for Community Events and Welfare (Sampletown Branch)' : `${FIRST[index % FIRST.length]} ${LAST[(index * 7) % LAST.length]}`;
  const { id } = await call('customers:create', {
    requestId: requestId(), name, phone: `07${index % 9} 000 ${String(1000 + index * 37)}`, phoneAlt: chance(0.2) ? `011 000 ${String(2000 + index)}` : '',
    address: chance(0.7) ? `${between(1, 200)} Test Lane\nSampletown` : '', email: '', notes: chance(0.1) ? 'Prefers calls after 5 pm' : '',
  });
  customers.push(id);
}

// ---- A queue of things that happen, in the order of time ------------------------------------

const queue = [];
const plan = (date, time, what) => queue.push({ date, time, what });
const counts = { bookings: 0, refused: 0, cancelled: 0, invoices: 0 };
const latest = async (id) => call('bookings:get', { id });
const METHODS = ['cash', 'cash', 'cash', 'bank_transfer', 'bank_transfer', 'cheque'];

function plate(servings) {
  const chosen = [pick(food.get('Rice')), ...several(food.get('Meat and fish'), between(1, 2)), ...several(food.get('Vegetables'), between(2, 3)),
    ...several(food.get('Sides'), 1), ...several(food.get('Desserts'), between(0, 1)), ...several(food.get('Drinks'), between(0, 1))];
  return {
    name: pick(['Lunch plate', 'Dinner plate', 'Wedding buffet', 'Special plate']), servings, agreedPriceCents: null, notes: '',
    items: chosen.map((menuItemId) => ({ menuItemId, portions: 1 })),
  };
}

async function pay(id, share) {
  const { outstandingCents } = await latest(id);
  if (outstandingCents <= 0) return;
  const amountCents = share >= 1 ? outstandingCents : Math.max(100_00, Math.round((outstandingCents * share) / 100_000) * 100_000);
  const method = pick(METHODS);
  await call('payments:record', {
    requestId: requestId(), bookingId: id, amountCents: Math.min(amountCents, outstandingCents), entryDate: context.today(), method, notes: '',
    reference: method === 'bank_transfer' ? `TRF-${between(10000, 99999)}` : '', chequeNumber: method === 'cheque' ? String(between(100000, 999999)) : '',
    chequeBank: method === 'cheque' ? 'Sample Bank' : '',
  });
}

async function sendOut(id, share = 1) {
  const { lines } = await call('rentals:worksheet', { bookingId: id });
  const going = lines.map((line) => ({ lineId: line.id, quantity: Math.min(line.onHandQty ?? Infinity, Math.ceil(line.remainingQty * share)) }))
    .filter((line) => line.quantity > 0);
  if (going.length === 0) return;
  const result = await tryCall('rentals:recordDispatch', {
    requestId: requestId(), bookingId: id, tripDate: context.today(), tripTime: '08:30', responsiblePerson: pick(['Sunil', 'Ajith', 'Kasun']),
    vehicle: pick(['Lorry XX-0001', 'Van XX-0002', '']), notes: '', lines: going,
  });
  if (!result.ok) counts.refused += 1;
}

async function collect(id, { share = 1, damaged = 0, leave = 0 } = {}) {
  const { lines } = await call('rentals:worksheet', { bookingId: id });
  const out = lines.filter((line) => line.outQty > 0);
  if (out.length === 0) return;
  const back = out.map((line, index) => {
    const total = Math.max(0, Math.ceil(line.outQty * share) - (index === 0 ? leave : 0));
    const broken = index === 0 ? Math.min(damaged, total) : 0;
    return { lineId: line.id, goodQty: total - broken, damagedQty: broken };
  }).filter((line) => line.goodQty + line.damagedQty > 0);
  const isFinalCollection = share >= 1;
  await call('rentals:recordReturn', {
    requestId: requestId(), bookingId: id, tripDate: context.today(), tripTime: '17:00', responsiblePerson: pick(['Sunil', 'Ajith', 'Kasun']), vehicle: '', notes: '',
    isFinalCollection, deadlineOn: isFinalCollection && leave > 0 ? addDays(context.today(), 7) : null, lines: back,
  });
}

/** Found at the hall, or lost and charged (Q13, Q14). */
async function settleMissing(id) {
  const { rows } = await call('rentals:losses', { view: 'all', pageSize: 100 });
  for (const loss of rows.filter((row) => row.bookingId === id)) {
    const isOpen = loss.type === 'missing' && loss.openQty > 0;
    if (isOpen && chance(0.5)) {
      await call('rentals:returnMissing', { requestId: requestId(), lossId: loss.id, goodQty: loss.openQty, damagedQty: 0, tripDate: context.today(), notes: '' });
    } else if (isOpen) {
      await call('rentals:confirmLost', {
        requestId: requestId(), bookingId: id, lineId: loss.bookingItemId, missingId: loss.id, quantity: loss.openQty, decision: 'charge', reason: 'Not found at the hall',
      });
    } else if (loss.type === 'damaged' && loss.chargeStatus === 'pending') await call('rentals:chargeLoss', { requestId: requestId(), lossId: loss.id });
  }
}

async function invoice(id) {
  const preview = await tryCall('invoices:preview', { bookingId: id });
  if (!preview.ok) return;
  const issued = await tryCall('invoices:issue', { requestId: requestId(), bookingId: id, fingerprint: preview.data.fingerprint });
  if (issued.ok) counts.invoices += 1;
}

const EVENTS = ['wedding', 'birthday party', 'alms giving', 'engagement', 'office lunch', 'homecoming', 'school function'];

/** Returns the version after confirming, with an accepted shortage if `borrow` says so, or null. */
async function confirm({ id, version }, borrow) {
  const first = await tryCall('bookings:confirm', { id, version, override: null });
  if (first.ok) return first.data;
  const seen = (first.error.details?.items ?? []).map(({ itemId, shortQty }) => ({ itemId, shortQty }));
  if (borrow && seen.length > 0) return call('bookings:confirm', { id, version, override: { reason: 'Will borrow the rest from another hall', seen } });
  counts.refused += 1;
  return null;
}

/** One booking for equipment only, made and confirmed on a given day. */
async function bookEquipment({ customer, eventName, from, to, quantities, borrow = false }) {
  const rentals = Object.entries(quantities).map(([name, quantity]) => ({ itemId: named(name), quantity, unitPriceCents: null }));
  const draft = await call('bookings:saveDraft', {
    requestId: requestId(), customerId: customers[customer], eventName, eventDate: from, requiredTime: '10:00', venue: PLACES[customer % PLACES.length], guestCount: null,
    transportRequired: false, transportNote: '', instructions: '', cateringInstructions: '', rentalStart: from, rentalEnd: to, dispatchDate: null, returnDate: null, rentals, sets: [],
    menus: [], extras: [], transportChargeCents: 0, discountCents: 0, discountReason: '',
  });
  counts.bookings += 1;
  await confirm(draft, borrow);
  return draft.id;
}

/** One example of everything that the dashboard must bring to the attention of staff. */
function planAttention() {
  const day = (offset) => addDays(today, offset);
  const out = ({ customer, eventName, from, to, quantities, then }) => plan(day(from), '07:30', async () => {
    const id = await bookEquipment({ customer, eventName, from: day(from), to: day(to), quantities });
    await sendOut(id);
    if (then) plan(day(to), '18:00', () => then(id));
  });
  out({ customer: 3, eventName: 'Alms giving (overdue)', from: -6, to: -4, quantities: { 'Rice tray': 4, 'Serving spoon': 10 } });
  out({ customer: 5, eventName: 'Engagement (due today)', from: -2, to: 0, quantities: { 'Curry bowl (small)': 24, 'Fuel burner': 6 } });
  out({ customer: 8, eventName: 'Office lunch (due tomorrow)', from: -1, to: 1, quantities: { 'Coffee mug': 60 } });
  out({
    customer: 14, eventName: 'Birthday party (units missing)', from: -8, to: -7, quantities: { 'Salad bowl (glass)': 12 },
    then: (id) => collect(id, { leave: 3, damaged: 2 }), // to return or pay within seven days, which is today
  });
  // More chairs on one day than there are. The second booking is accepted all the same (I-06).
  for (const [index, quantity] of [220, 170].entries()) {
    plan(day(index - 3), '10:40', () => bookEquipment({
      customer: index + 10, eventName: `${LAST[index]} wedding`, from: day(50), to: day(51), borrow: true,
      quantities: { 'Banquet chair': quantity, 'Chair cover (white)': quantity },
    }));
  }
  plan(day(-5), '09:40', () => call('items:adjustStock', {
    requestId: requestId(), itemId: named('Wash basin'), type: 'disposal', quantity: 14, reason: 'Old basins given away',
  }));
}

function planBooking(eventDate) {
  const customerId = pick(customers);
  const guests = between(3, 25) * 10;
  const kind = pick(['both', 'both', 'food', 'rental', 'rental']);
  const dispatchDate = addDays(eventDate, chance(0.5) ? -1 : 0);
  const returnDate = addDays(eventDate, between(1, 2));
  const createdOn = [addDays(eventDate, -between(8, 45)), start].sort().at(-1);
  const isPast = returnDate < today;
  plan(createdOn, '10:15', async () => {
    const rentals = kind === 'food' ? [] : several(items, between(3, 8)).map((item) => ({
      itemId: item.id, unitPriceCents: null, quantity: item.perGuest ? Math.min(guests, Math.round(item.quantity * 0.45)) : between(1, Math.max(1, Math.round(item.quantity * 0.3))),
    }));
    const transportRequired = rentals.length > 0 && chance(0.5);
    const draft = await call('bookings:saveDraft', {
      requestId: requestId(), customerId, eventName: `${pick(LAST)} ${pick(EVENTS)}`, eventDate, requiredTime: pick(['11:00', '12:00', '12:30', '18:30', '19:00']),
      venue: pick(PLACES), guestCount: guests, transportRequired, transportNote: '', instructions: chance(0.2) ? 'Call before delivery' : '', cateringInstructions: '',
      rentalStart: rentals.length ? dispatchDate : null, rentalEnd: rentals.length ? returnDate : null, dispatchDate: null, returnDate: null, rentals, sets: [],
      menus: kind === 'rental' ? [] : [plate(guests), ...(chance(0.2) ? [plate(20)] : [])], extras: chance(0.1) ? [{ description: 'Extra waiter', amountCents: 350_000 }] : [],
      transportChargeCents: transportRequired ? between(2, 8) * 100_000 : 0,
      // Some large food orders get a discount (PC-27). Decided from values already drawn, so the rest of the year stays the same.
      // Very large ones get a percentage instead (2026-12-11), so both kinds are on screen.
      ...(kind === 'food' && guests >= 200
        ? guests >= 230 ? { discountCents: 0, discountBp: 500, discountReason: 'Large order' } : { discountCents: 250_000, discountReason: 'Regular customer' }
        : { discountCents: 0, discountReason: '' }),
    });
    counts.bookings += 1;
    if (!isPast && chance(0.15)) return; // stays a draft
    if (!await confirm(draft, chance(0.5))) return;
    planLife(draft.id, { createdOn, eventDate, dispatchDate, returnDate, hasRental: rentals.length > 0, kind });
  });
}

function planLife(id, { createdOn, eventDate, dispatchDate, returnDate, hasRental, kind }) {
  if (chance(0.6)) plan(addDays(createdOn, between(0, 3)), '11:30', () => pay(id, pick([0.2, 0.3, 0.5])));
  if (chance(0.05)) {
    plan(addDays(createdOn, 4), '15:00', async () => {
      const { version, receivedCents, dispatchedQty } = await latest(id);
      if (dispatchedQty > 0) return;
      const refund = receivedCents > 0 ? { amountCents: receivedCents, method: 'cash', entryDate: context.today(), reference: '' } : null;
      const result = await tryCall('bookings:cancel', { requestId: requestId(), id, version, reason: 'The customer changed the plan', refund });
      if (result.ok) counts.cancelled += 1;
    });
  }
  const unlessCancelled = (what) => async () => { if ((await latest(id)).status === 'confirmed') await what(); };
  if (hasRental) {
    const twoTrips = chance(0.3);
    plan(dispatchDate, '08:30', unlessCancelled(() => sendOut(id, twoTrips ? 0.6 : 1)));
    if (twoTrips) plan(dispatchDate, '13:00', unlessCancelled(() => sendOut(id)));
    const isLate = chance(0.08);
    const day = addDays(returnDate, isLate ? between(2, 6) : 0);
    const twoReturns = chance(0.25);
    if (twoReturns) plan(day, '12:00', unlessCancelled(() => collect(id, { share: 0.5 })));
    const damaged = chance(0.15) ? between(1, 3) : 0;
    const leave = chance(0.1) ? between(1, 4) : 0;
    const last = twoReturns ? addDays(day, 1) : day;
    plan(last, '17:00', unlessCancelled(() => collect(id, { damaged, leave })));
    plan(addDays(last, between(5, 9)), '11:00', () => settleMissing(id));
  }
  if (kind !== 'rental') {
    plan(eventDate, '14:00', unlessCancelled(async () => {
      const { version } = await latest(id);
      await tryCall('bookings:setPreparation', { id, version, stage: 'served', reason: '' });
    }));
  }
  const after = addDays(returnDate, between(1, 5));
  if (chance(0.9)) plan(after, '10:00', unlessCancelled(() => invoice(id)));
  if (chance(0.94)) {
    // Often after the booking is completed. Only a cancelled one is not paid any more.
    plan(addDays(after, between(0, 12)), '16:00', async () => { if ((await latest(id)).status !== 'cancelled') await pay(id, chance(0.95) ? 1 : 0.6); });
  }
  plan(addDays(after, 2), '17:30', unlessCancelled(async () => {
    const { version } = await latest(id);
    await tryCall('bookings:complete', { id, version });
  }));
}

for (let offset = -330; offset <= 45; offset += between(1, 4)) planBooking(addDays(today, offset));
for (const offset of [0, 0, 1, 2, 3, 5]) planBooking(addDays(today, offset));
for (const offset of [-1, -2, -4]) planBooking(addDays(today, offset));
planAttention();

const expenseCategories = new Map((await call('expenseCategories:list')).map((row) => [row.name, row.id]));
const EXPENSES = [
  ['Vegetables', 'Vegetables from the market', 4, 18], ['Fish', 'Fish from the market', 5, 22], ['Chicken', 'Chicken for the weekend', 8, 35], ['Raw materials', 'Rice, oil and spices', 10, 60],
  ['Transport', 'Fuel for the lorry', 3, 12], ['Staff payments', 'Casual staff', 8, 40], ['Repairs', 'Repair of equipment', 2, 15], ['Electricity', 'Electricity bill', 9, 16], ['Other expenses', 'Cleaning items', 1, 6],
];
for (let offset = -365; offset <= 0; offset += between(1, 3)) {
  const [category, description, low, high] = pick(EXPENSES);
  plan(addDays(today, offset), '09:20', () => call('expenses:record', {
    requestId: requestId(), categoryId: expenseCategories.get(category), description, amountCents: between(low, high) * 100_000 + between(0, 9) * 5_000,
    entryDate: context.today(), method: chance(0.75) ? 'cash' : 'bank_transfer', reference: '', notes: '',
  }));
}

// New events are added while earlier ones run, so the next one is looked up each time.
while (queue.length > 0) {
  queue.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const { date, time, what } = queue.shift();
  if (date > today) continue;
  setClock(date, time);
  work();
  await what();
}

const total = (table) => context.sql(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
console.log(`Invented records in ${folder}`);
for (const table of ['items', 'equipment_sets', 'menu_items', 'customers', 'bookings', 'payments', 'invoices', 'expenses', 'item_losses', 'activity_logs']) {
  console.log(`  ${table.padEnd(14)} ${total(table)}`);
}
console.log(`  refused steps  ${counts.refused} (shortages, as in real life)`);
opened.db.pragma('wal_checkpoint(TRUNCATE)');
opened.db.close();
