import { DIETS, DRUG_LABEL, FOODS, LEVELS, cleanLabel, dietFor, doubtful, evaluate, foodFor, productCodes } from './rules.js?v=19';
import { straighten, tidyLines } from './photo.js?v=19';

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const PHOTO_ARCHIVE = 'https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data/';
const FIELDS = ['code', 'image_front_url', 'product_name', 'quantity', 'brands', 'ingredients_text', 'ingredients_text_en',
  'ingredients_tags', 'allergens_tags', 'traces_tags', 'labels_tags', 'categories_tags', 'nutriments', 'nutriscore_grade',
  'ingredients_analysis_tags'].join(',');
const SETTINGS_KEY = 'avoid-settings';
const HISTORY_KEY = 'scan-history';
const HISTORY_MAX = 100;

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or full: keep for this visit */ }
}

const settings = { foods: [], diets: [], custom: [], salt: '', sugar: '', ...read(SETTINGS_KEY, {}) };
let stream = null;
let session = 0; // bumped whenever scanning stops, so stale camera/lookup work is ignored

function chosenLabels() {
  return [
    ...FOODS.filter((f) => settings.foods.includes(f.id)).map((f) => f.label),
    ...LEVELS.filter((l) => settings[l.id]).map((l) => l.label),
    ...DIETS.filter((d) => settings.diets.includes(d.id)).map((d) => `not ${d.label.toLowerCase()}`),
    ...settings.custom,
  ];
}

function show(screen, colour = '', tab = screen) {
  for (const id of ['setup', 'scan', 'label', 'result', 'history']) $(id).hidden = id !== screen;
  for (const id of ['setup', 'scan', 'history']) {
    if (id === tab) $(`tab-${id}`).setAttribute('aria-current', 'page');
    else $(`tab-${id}`).removeAttribute('aria-current');
  }
  document.body.className = colour;
  for (const c of ['go', 'nogo', 'unknown']) document.documentElement.classList.toggle(c, c === colour);
  if (screen !== 'label') closeReader();
  fillScreen();
  scrollTo(0, 0);
}

// ---------- My foods (home) ----------
for (const [name, list] of [['foods', FOODS], ['diets', DIETS]]) {
  $(name).append(...list.map(({ id, label }) => el('label', {},
    el('input', { type: 'checkbox', name, value: id }), el('span', { textContent: label }))));
}
const MODES = [['', 'Off'], ['high', 'Avoid high'], ['strict', 'Low only']];
for (const l of LEVELS) {
  $('levels').append(el('fieldset', { className: 'level' }, el('legend', { textContent: l.label }),
    el('div', { className: 'segments' }, ...MODES.map(([value, label]) => el('label', {},
      el('input', { type: 'radio', name: `level-${l.id}`, value }), el('span', { textContent: label }))))));
}
const limits = (mode) => LEVELS.map((l) => `${l[mode].food} g ${l.label.toLowerCase()}`).join(' or ');
$('limits-note').textContent = `Per 100\u00a0g. High: over ${limits('high')}. Low: up to ${limits('strict')}. Lower for drinks.`;

function renderHome() {
  for (const box of document.querySelectorAll('.grid input')) box.checked = settings[box.name].includes(box.value);
  for (const l of LEVELS) document.querySelector(`[name=level-${l.id}][value="${settings[l.id]}"]`).checked = true;
  $('limits-now').textContent = LEVELS.filter((l) => settings[l.id])
    .map((l) => `${l.label}: ${settings[l.id] === 'high' ? 'avoid high' : 'low only'}`).join(', ') || 'Off';
  $('own').hidden = !settings.custom.length;
  $('own').replaceChildren(...settings.custom.map((word) => {
    const button = el('button', { type: 'button', ariaLabel: `Remove ${word}` }, el('span', { textContent: word }), el('i', { textContent: '✕', ariaHidden: 'true' }));
    button.addEventListener('click', () => {
      settings.custom = settings.custom.filter((w) => w !== word);
      save();
    });
    return el('li', {}, button);
  }));
}

// Every tap is saved, so there is no save button.
function save() {
  write(SETTINGS_KEY, settings);
  if (chosenLabels().length) $('setup-error').textContent = '';
  renderHome();
}

function addCustom(words) {
  for (const word of words.map((w) => w.trim()).filter(Boolean)) {
    const food = foodFor(word); // "sulfur" or "gluten" turns on the built-in, which knows more words
    const diet = dietFor(word);
    if (diet) settings.diets = [...new Set([...settings.diets, diet.id])];
    else if (food) settings.foods = [...new Set([...settings.foods, food.id])];
    else if (!settings.custom.some((w) => w.toLowerCase() === word.toLowerCase())) settings.custom = [word, ...settings.custom];
  }
}

function addTyped() {
  addCustom($('custom').value.split(','));
  $('custom').value = '';
  save();
}

function openSetup() {
  stopCamera();
  $('custom').value = '';
  $('setup-error').textContent = '';
  renderHome();
  show('setup');
}

$('limits-toggle').addEventListener('click', () => {
  $('limits').hidden = !$('limits').hidden;
  $('limits-toggle').setAttribute('aria-expanded', !$('limits').hidden);
});
$('add').addEventListener('click', addTyped);
$('form').addEventListener('submit', (e) => { e.preventDefault(); addTyped(); });
$('form').addEventListener('change', ({ target }) => {
  if (target.name === 'foods' || target.name === 'diets') {
    settings[target.name] = settings[target.name].filter((id) => id !== target.value);
    if (target.checked) settings[target.name].push(target.value);
    save();
  } else if (target.name.startsWith('level-')) {
    settings[target.name.slice(6)] = target.value;
    save();
  }
});

// ---------- Scan ----------
const { BarcodeDetector, prepareZXingModule } = window.BarcodeDetectionAPI;
prepareZXingModule({ overrides: { locateFile: (path) => new URL(`vendor/${path}`, document.baseURI).href } });
const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });

function stopCamera() {
  session += 1;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('video').srcObject = null;
}

async function openScan() {
  if (!$('setup').hidden) addTyped(); // include anything typed but not yet added
  if (!chosenLabels().length) {
    openSetup();
    $('setup-error').textContent = 'Choose at least one food or diet first.';
    return;
  }
  stopCamera();
  const mine = session;
  $('avoiding').textContent = `Avoiding: ${chosenLabels().join(', ')}`;
  $('code').value = '';
  $('status').textContent = 'Starting camera…';
  show('scan');
  try {
    if (!navigator.mediaDevices) throw new Error('no camera API');
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (mine !== session) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    $('video').srcObject = s;
    await $('video').play();
  } catch {
    if (mine === session) $('status').textContent = 'Camera not available. Allow camera access, or type the number below.';
    return;
  }
  if (mine !== session) return;
  $('status').textContent = 'Point the camera at the barcode';

  let last = '';
  while (mine === session) {
    try {
      const [hit] = await detector.detect($('video'));
      if (mine !== session) return;
      const codes = hit ? productCodes(hit.rawValue, hit.format) : [];
      // Two matching reads in a row guard against a misread bringing up the wrong product.
      if (codes.length && codes[0] === last) { check(codes); return; }
      if (codes.length) [last] = codes;
    } catch (err) {
      console.error(err);
      if (mine === session) $('status').textContent = 'Scanner is having trouble. You can type the number below.';
      await new Promise((r) => setTimeout(r, 1000));
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

$('manual').addEventListener('submit', (e) => {
  e.preventDefault();
  const codes = productCodes($('code').value);
  if (codes.length) check(codes);
  else $('status').textContent = 'That number isn’t a valid barcode. Check the digits.';
});

// ---------- Lookup ----------
async function lookup(codes) {
  for (const code of codes) {
    const res = await fetch(`${API}${code}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(12000) });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.status === 1 && data.product) return data.product;
  }
  return null;
}

// ---------- USDA branded foods ----------
// The food database has no ingredients for about half of US products, so the USDA's list fills in. It is part of this
// site, split by barcode into small pieces (see tools/build-usda.py), and works without a key or a limit.
const USDA = new URL('usda/', document.baseURI).href;
const USDA_VERSION = '2026-10';
let usdaIndex = null;

async function usdaFile(name) {
  const res = await fetch(`${USDA}${name}?v=${USDA_VERSION}`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`usda ${name} ${res.status}`);
  return res;
}

// "ORGANIC HUMMUS, ORGANIC" -> "Organic Hummus"
function tidyName(name) {
  const parts = name.split(', ').filter((p, i, all) => i === 0 || !all[0].toLowerCase().includes(p.toLowerCase()));
  const text = parts.join(', ');
  return text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s(&/-])\p{L}/gu, (m) => m.toUpperCase()) : text;
}

async function usdaLookup(codes) {
  if (typeof DecompressionStream === 'undefined') return null; // iOS before 16.4
  usdaIndex ??= usdaFile('index.json').then((res) => res.json()).catch((err) => { usdaIndex = null; throw err; });
  const index = await usdaIndex;
  for (const code of codes) {
    const key = code.replace(/^0+/, '');
    const piece = index.findLastIndex((first) => first <= Number(key));
    if (piece < 0) continue;
    const { body } = await usdaFile(`${piece}.gz`);
    const found = (await new Response(body.pipeThrough(new DecompressionStream('gzip'))).json())[key];
    if (!found) continue;
    const [name, brand, text, date, kcal, sugar, sodium, fat, repaired] = found;
    const amounts = { 'energy-kcal_100g': kcal, sugars_100g: sugar, salt_100g: sodium === null ? null : +((sodium * 2.5) / 1000).toFixed(3), fat_100g: fat };
    return {
      code,
      product_name: tidyName(name),
      brands: tidyName(brand),
      ingredients_text_en: text,
      nutriments: Object.fromEntries(Object.entries(amounts).filter(([, v]) => v !== null)),
      usda: date,
      ...(repaired && { unsure: true }), // barcode was incomplete in the USDA's list, so it may be another product
    };
  }
  return null;
}

const PLAIN = new Set(['organic', 'natural', 'original', 'premium', 'classic', 'with', 'and', 'the', 'free', 'style', 'flavored', 'flavor', 'fresh']);

/** Whether two names clearly describe the same product: most of the shorter one's telling words are in the other. */
function sameName(a, b) {
  const words = (t) => new Set((t.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !PLAIN.has(w)).map((w) => w.slice(0, 5)));
  const [few, many] = [words(a), words(b)].sort((x, y) => x.size - y.size);
  return few.size > 0 && [...few].filter((w) => many.has(w)).length > few.size / 2;
}

/** The database's entry, if any, with the ingredients and anything else it lacks from the USDA. */
function withUsda(product, usda) {
  if (!product) return usda;
  return {
    ...product,
    product_name: product.product_name || usda.product_name,
    brands: product.brands || usda.brands,
    ingredients_text_en: usda.ingredients_text_en,
    nutriments: { ...usda.nutriments, ...product.nutriments },
    usda: usda.usda,
  };
}

// Items added from a photo that the database can't name; the person names them.
const isOwn = (p) => Boolean(p?.scanned && (p.scanned.own || p.code?.startsWith(LABEL)));
const ownName = (p) => (p?.product_name === 'Scanned ingredients' ? '' : p?.product_name ?? ''); // that was the old default
const titleOf = (p) => (isOwn(p) ? ownName(p) || `Unnamed: ${p.ingredients_text_en.slice(0, 60)}` : p.product_name?.trim() || 'Unnamed product');
const brandOf = (p) => [p.brands?.split(',')[0].trim(), p.quantity?.trim().replace(/\s+[e℮]$/, '')].filter(Boolean).join(' · ');

// `saved` is the copy kept in History, used when there is no connection.
async function check(codes, { tab = 'scan', saved } = {}) {
  stopCamera();
  const mine = session;
  $('status').textContent = 'Checking…';
  const problem = (title, reason) => showResult({ verdict: 'unknown', title, brand: `Barcode ${codes[0]}`, reasons: [reason], tab });
  const isReadable = (p) => Boolean(p && evaluate(p, settings).readable);
  // Ingredients read from a photo earlier, for when the database has none.
  const past = loadHistory().find((i) => i.code === codes[0])?.product;
  const own = past?.scanned ? past : null;
  let product = null;
  let failed = false;
  if (codes[0].startsWith(LABEL)) product = own;
  else {
    try {
      product = await lookup(codes);
    } catch (err) {
      console.error(err);
      failed = true;
      product = saved ?? null;
    }
    if (mine !== session) return;
    if (!isReadable(product)) {
      if (own) product = own;
      else {
        const usda = await usdaLookup(codes).catch((err) => { console.error(err); return null; });
        if (mine !== session) return;
        const sure = !usda?.unsure || (saved ?? past)?.confirmed || (product?.product_name && sameName(product.product_name, usda.product_name));
        if (usda && sure) product = { ...withUsda(product, usda), unsure: false, confirmed: true };
        else if (usda && !product?.product_name) {
          remember(codes[0], product);
          askFirst(withUsda(product, usda), codes[0], tab);
          return;
        }
      }
    }
    if (!(own && product === own) && (product || !failed)) remember(codes[0], product);
  }
  if (!product && failed) {
    problem('Couldn’t check this item', 'Couldn’t reach the food database. Check your connection and try again.');
    offerPhoto({ code: codes[0] });
    return;
  }
  if (!product) {
    problem('Product not found', 'This product isn’t in the database.');
    offerPhoto({ code: codes[0] });
    return;
  }
  judge(product, codes[0], tab);
}

// The barcode may belong to another product, so the person compares the name first.
let asking = null;
function askFirst(product, code, tab) {
  asking = { product, code, tab };
  showResult({ verdict: 'unknown', title: titleOf(product), brand: brandOf(product), reasons: ['Is this your item? This barcode’s record isn’t certain.'], tab });
  $('footnote').textContent = 'If the name is different, scan the ingredient list instead.';
  offerPhoto({ code });
  $('confirm').hidden = false;
  fitIngredients();
}
$('confirm').addEventListener('click', () => {
  const { code, tab } = asking;
  const product = { ...asking.product, unsure: false, confirmed: true };
  remember(code, product);
  judge(product, code, tab);
});

function judge(product, code, tab) {
  const { readable, verdict, unknown, ingredients, notes, headline } = evaluate(product, settings);
  showResult({
    verdict,
    title: titleOf(product),
    brand: [brandOf(product), !readable && !code.startsWith(LABEL) && `Barcode ${code}`].filter(Boolean).join(' · '),
    headline,
    reasons: verdict === 'unknown' ? grouped(unknown) : notes,
    photo: product.image_front_url,
    code: product.code ?? code,
    ingredients,
    nutriments: product.nutriments,
    grade: product.nutriscore_grade,
    tab,
  });
  if (isOwn(product)) showOwn(product, code);
  if (product.scanned?.other) $('footnote').textContent = 'This isn’t a food label. Kiki’s is made for food, so check the package.';
  else if (product.usda && !product.scanned && readable) {
    const [year, month] = product.usda.split('-');
    const date = new Date(year, month - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    $('footnote').textContent = `Ingredients from the USDA, ${date}. Recipes change, so check the package.`;
  } else if (product.scanned && verdict !== 'unknown') $('footnote').textContent = 'Read from your photo. Compare it with the package.';
  if (!readable || (product.scanned && verdict === 'unknown')) offerPhoto({ code, product });
}

// ---------- Ingredient list from a photo ----------
// Read on the phone with Tesseract; the photo is never uploaded.
const LABEL = 'label-'; // history code for things without a barcode
const TESSERACT = new URL('vendor/tesseract/', document.baseURI).href;
const CLEAR = 60; // below this confidence the text missed ingredients in tests on real labels
const LOAD_MS = 60000;
const MAX_DOUBTFUL = 0.15; // well-read real labels had up to 14% doubtful words, poorly read ones 20% or more
let target = {}; // what the photo is for: { code, product }, or {} without a barcode
let readText = null; // { text, clear } as first read, to tell whether the person corrected it
let photoUrl = '';
let labelFile = null;
const labelPhotos = new Map(); // code -> photo file, to fix a reading later, until the app closes
let thumb = ''; // small copy of the label photo, shown until there is one of the package

function shrink(img, max) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = el('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const thumbnail = (img) => shrink(img, 240).toDataURL('image/jpeg', 0.7);

// Name and package photo for items the database doesn't know. Kept in History on this phone.
let own = null; // { code, product } on screen
function showOwn(product, code) {
  own = { code, product };
  $('product').hidden = true;
  $('own-name').value = ownName(product);
  $('own-name').hidden = false;
  $('own-photo').hidden = false;
  $('own-photo').classList.toggle('empty', !product.scanned.front);
  $('own-image').hidden = !product.scanned.photo;
  if (product.scanned.photo) $('own-image').src = product.scanned.photo;
  fitIngredients();
}

function updateOwn({ code, product }, changes, scanned = {}) {
  Object.assign(product, changes);
  product.scanned = { ...product.scanned, ...scanned };
  write(HISTORY_KEY, loadHistory().map((i) => (i.code === code ? { ...i, product } : i)));
}

$('own-name').addEventListener('input', () => updateOwn(own, { product_name: $('own-name').value.trim() }));
$('own-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('own-photo').addEventListener('click', () => { $('own-file').value = ''; $('own-file').click(); });
$('own-file').addEventListener('change', async ({ target: input }) => {
  const item = own;
  if (!input.files[0]) return;
  const url = URL.createObjectURL(input.files[0]);
  try {
    const img = el('img', { src: url });
    await img.decode();
    updateOwn(item, {}, { photo: thumbnail(img), front: true });
    if (own === item && !$('result').hidden) showOwn(item.product, item.code);
  } catch (err) {
    console.error(err);
    $('footnote').textContent = 'Couldn’t use that photo. Try again.';
  } finally {
    URL.revokeObjectURL(url);
  }
});

function offerPhoto(item) {
  target = item;
  $('read-label').textContent = item.product?.scanned ? 'Fix or retake' : 'Scan the ingredient list';
  $('read-label').hidden = false;
  fitIngredients();
}

function openLabel(item) {
  stopCamera();
  target = item;
  readText = null;
  thumb = '';
  labelFile = null;
  const before = item.product?.scanned ? item.product : null; // reopened to fix the words
  $('label-text').value = before?.ingredients_text_en ?? '';
  const named = item.product && !isOwn(item.product) && item.product.product_name;
  $('label-name').value = named ? '' : ownName(item.product);
  $('label-name').hidden = Boolean(named);
  $('label-frame').hidden = true;
  setBoxing(false);
  if (before) readText = { text: before.ingredients_text_en, clear: before.scanned.clear, other: before.scanned.other };
  $('label-status').textContent = before ? 'Fix the words below, or take a new photo.' : 'Fill the photo with the ingredient list, in good light. Or type it below.';
  $('label-check').disabled = false;
  show('label', '', 'scan');
  $('label-file').value = '';
  const kept = before && labelPhotos.get(item.code);
  if (kept) showLabelPhoto(kept).catch(() => { $('label-frame').hidden = true; });
  if (!before) $('label-file').click();
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = el('script', { src });
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error(`load ${src}`)); };
    document.head.append(script);
  });
}

let reader = null; // promise of the text reader, kept while the label screen is open
function closeReader() {
  reader?.then((worker) => worker.terminate(), () => {});
  reader = null;
}

async function openReader() {
  if (!window.Tesseract) await loadScript(`${TESSERACT}tesseract.min.js`);
  const loading = window.Tesseract.createWorker('eng', 1, {
    workerPath: `${TESSERACT}worker.min.js`,
    corePath: `${TESSERACT}tesseract-core-simd-lstm.wasm.js`,
    langPath: TESSERACT.slice(0, -1),
    workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text' && !$('label').hidden) $('label-status').textContent = `Reading… ${Math.round(m.progress * 100)}%`; },
  });
  // On a weak signal the first download (about 7 MB) can stall without an error.
  return Promise.race([loading, new Promise((_, fail) => { setTimeout(() => fail(new Error('reader timed out')), LOAD_MS); })])
    .catch((err) => { loading.then((w) => w.terminate(), () => {}); throw err; });
}

const linesOf = (data) => (data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).map((l) => l.words.map((w) => [w.text, w.confidence]));

async function readWhole(worker, img) {
  await worker.setParameters({ tessedit_pageseg_mode: '3' });
  const { data } = await worker.recognize(shrink(img, 2000), { rotateAuto: true }, { text: true, blocks: true });
  const text = cleanLabel(data.text);
  const unsure = doubtful(text, linesOf(data).flat());
  return { text, unsure, clear: data.confidence >= CLEAR && unsure.share <= MAX_DOUBTFUL, other: DRUG_LABEL.test(data.text) };
}

// Reads the straightened part twice, cleaned up and as it is, and keeps the surer reading.
async function readBox(worker, img, box) {
  await worker.setParameters({ tessedit_pageseg_mode: '6' });
  const results = [];
  for (const canvas of straighten(img, box)) {
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const lines = tidyLines(linesOf(data));
    const raw = lines.map((line) => line.map(([word]) => word).join(' ')).join('\n');
    const text = cleanLabel(raw);
    const unsure = doubtful(text, lines.flat());
    results.push({ text, unsure, clear: unsure.share <= MAX_DOUBTFUL, other: DRUG_LABEL.test(raw) });
  }
  return results.sort((a, b) => a.unsure.share - b.unsure.share)[0];
}

async function readLabel(box) {
  const mine = session;
  const status = (text) => { if (mine === session) $('label-status').textContent = text; };
  const img = $('label-photo');
  $('label-check').disabled = true;
  setBoxing(false);
  try {
    status(reader ? 'Reading…' : 'Getting ready… The first time can take a minute.');
    reader ??= openReader();
    const worker = await reader;
    if (mine !== session) return;
    const result = box ? await readBox(worker, img, box) : await readWhole(worker, img);
    if (mine !== session) return;
    readText = result;
    $('label-text').value = result.text;
    if (!result.clear && !box) {
      setBoxing(true);
      return;
    }
    const { words } = result.unsure;
    status(!result.text ? 'No words found. Draw the box again, or take a closer photo.'
      : !result.clear ? 'Still hard to read. Draw the box again, take a closer photo, or fix the words below.'
        : words.length ? `Compare this with the package. Not sure about: ${words.slice(0, 4).join(', ')}`
          : 'Compare this with the package and fix any mistakes.');
  } catch (err) {
    console.error(err);
    closeReader();
    status('Couldn’t read the photo. Check your connection and try again, or type the ingredients below.');
  } finally {
    if (mine === session) $('label-check').disabled = false;
  }
}

async function showLabelPhoto(file) {
  URL.revokeObjectURL(photoUrl);
  photoUrl = URL.createObjectURL(file);
  const img = $('label-photo');
  img.src = photoUrl;
  $('label-frame').hidden = false;
  await img.decode();
  thumb = thumbnail(img);
  labelFile = file;
}

async function readPhoto(file) {
  stopCamera();
  setBoxing(false);
  try {
    await showLabelPhoto(file);
  } catch (err) {
    console.error(err);
    $('label-frame').hidden = true;
    $('label-status').textContent = 'Couldn’t open that photo. Try again, or type the ingredients below.';
    return;
  }
  await readLabel();
}

// ---------- Drawing a box around the ingredients ----------
function setBoxing(on) {
  $('label-form').classList.toggle('boxing', on);
  $('label-box').hidden = true;
  $('label-draw').textContent = on ? 'Show the words' : 'Draw a box';
  if (on) $('label-status').textContent = 'Draw a box around just the ingredients with your finger. Include any “Contains” line.';
}

let corner = null; // where the finger went down, as fractions of the photo
const pointIn = (e) => {
  const r = $('label-photo').getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v)));
};
function boxTo(e) {
  const [x, y] = pointIn(e);
  return [Math.min(x, corner[0]), Math.min(y, corner[1]), Math.abs(x - corner[0]), Math.abs(y - corner[1])];
}
$('label-photo').addEventListener('pointerdown', (e) => {
  if (!$('label-form').classList.contains('boxing')) return;
  e.preventDefault();
  corner = pointIn(e);
  $('label-photo').setPointerCapture(e.pointerId);
});
$('label-photo').addEventListener('pointermove', (e) => {
  if (!corner) return;
  const [x, y, w, h] = boxTo(e).map((v) => `${v * 100}%`);
  Object.assign($('label-box').style, { left: x, top: y, width: w, height: h });
  $('label-box').hidden = false;
});
$('label-photo').addEventListener('pointercancel', () => { corner = null; $('label-box').hidden = true; });
$('label-photo').addEventListener('pointerup', (e) => {
  if (!corner) return;
  const box = boxTo(e);
  corner = null;
  if (box[2] < 0.08 || box[3] < 0.02) {
    $('label-box').hidden = true;
    $('label-status').textContent = 'Drag from one corner of the ingredients to the opposite corner.';
    return;
  }
  readLabel(box);
});
$('label-draw').addEventListener('click', () => {
  const on = !$('label-form').classList.contains('boxing');
  setBoxing(on);
  if (!on) $('label-status').textContent = 'Fix the words below, or draw a box to read it again.';
});

$('label-file').addEventListener('change', ({ target: input }) => { if (input.files[0]) readPhoto(input.files[0]); });
$('label-again').addEventListener('click', () => { $('label-file').value = ''; $('label-file').click(); });
$('no-barcode').addEventListener('click', () => openLabel({}));
$('read-label').addEventListener('click', () => openLabel(target));
$('label-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('label-text').value.trim();
  if (!text) {
    $('label-status').textContent = 'Take a photo or type the ingredients first.';
    return;
  }
  const code = target.code ?? `${LABEL}${Date.now()}`;
  const named = target.product && !isOwn(target.product) && target.product.product_name;
  const front = target.product?.scanned?.front;
  const product = {
    ...target.product,
    code,
    product_name: named || $('label-name').value.trim(),
    ingredients_text: '',
    ingredients_text_en: text,
    ingredients_tags: [],
    ingredients_analysis_tags: [],
    // Correcting or typing the words means the person has read them.
    scanned: {
      clear: !readText || readText.clear || text !== readText.text,
      other: Boolean(readText?.other),
      own: !named,
      ...(!named && { front, photo: (front && target.product.scanned.photo) || thumb || target.product?.scanned?.photo }),
    },
  };
  if (labelFile) labelPhotos.set(code, labelFile);
  remember(code, product);
  judge(product, code, 'scan');
});

// "Gluten: no list", "Dairy: no list" -> "Gluten, Dairy: no list"
function grouped(reasons) {
  const byWhy = new Map();
  for (const r of reasons) {
    const cut = r.lastIndexOf(': ');
    const why = r.slice(cut + 2);
    byWhy.set(why, [...(byWhy.get(why) ?? []), r.slice(0, cut)]);
  }
  return [...byWhy].map(([why, names]) => `${names.join(', ')}: ${why}`);
}

// ---------- Result ----------
const SCREENS = {
  go: ['M22 53 L42 73 L79 29', 'None of your avoided foods found', 'Public data can be out of date. Allergy? Read the package.'],
  nogo: ['M26 26 L74 74 M74 26 L26 74', 'Avoid', 'Public data can be out of date.'],
  unknown: ['M33 34 C33 12 69 12 69 35 C69 50 50 50 50 65 M50 83 V83.1', 'Check the label', 'Not enough information. Read the package.'],
};

const NUTRIENTS = [['Calories', 'energy-kcal_100g'], ['Sugar', 'sugars_100g'], ['Salt', 'salt_100g'], ['Fat', 'fat_100g']];

// Nutri-Score, A (best) to E (worst). Neutral colours: it says nothing about the person's own list.
function showScore(grade) {
  const letters = ['a', 'b', 'c', 'd', 'e'];
  const known = letters.includes(grade);
  $('score').setAttribute('aria-label', known ? `Food score ${grade.toUpperCase()}, on a scale from A, best, to E, worst` : 'No food score');
  $('score').replaceChildren(el('span', { textContent: known ? 'Food score' : 'No food score' }),
    ...(known ? letters.map((l) => el('i', { textContent: l.toUpperCase(), className: l === grade ? 'on' : '' })) : []));
  return known;
}

function showNutrition(nutriments = {}, grade = '') {
  const amount = (key) => {
    const v = nutriments[key];
    return v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  };
  const text = (key) => {
    const v = amount(key);
    if (v === null) return '–';
    return key.startsWith('energy') ? `${Math.round(v)}` : `${+v.toFixed(1)} g`;
  };
  $('nutrients').replaceChildren(...NUTRIENTS.map(([label, key]) => el('div', {},
    el('dt', { textContent: label }), el('dd', { textContent: text(key) }))));
  const scored = showScore(grade);
  $('nutrition').hidden = !scored && NUTRIENTS.every(([, key]) => amount(key) === null);
}

const isBad = (pieces) => pieces.some((p) => p.hit);

// No-go ingredients come first so they are always on screen; the rest keep the package order.
function showIngredients(items) {
  $('ingredients').hidden = !items.length;
  $('ingredient-list').classList.remove('all');
  $('ingredient-list').replaceChildren(...[...items.filter(isBad), ...items.filter((i) => !isBad(i))].map((pieces) => {
    const node = el('li', {}, el('span', {}, ...pieces.map((p) => (p.hit ? el('mark', { textContent: p.text }) : p.text))));
    if (isBad(pieces)) {
      node.className = 'bad wide';
      node.append(el('small', { textContent: [...new Set(pieces.flatMap((p) => p.why ?? []))].join(', ') }));
    }
    return node;
  }));
}

// Fits the ingredients into the space left: smaller text first, then a "+N more" button.
function fitIngredients() {
  const list = $('ingredient-list');
  if ($('result').hidden || $('ingredients').hidden || list.classList.contains('all')) return;
  list.querySelector('.more')?.remove();
  const items = [...list.children];
  for (const item of items) item.hidden = false;
  const fits = () => list.scrollHeight <= list.clientHeight + 1;
  for (const size of [1, 0.94, 0.88, 0.82, 0.76]) {
    list.style.fontSize = `max(13px, ${size}em)`;
    // Two columns, but a name that would wrap gets the full width.
    const plain = items.filter((item) => !item.classList.contains('bad'));
    for (const item of plain) item.classList.remove('wide');
    const line = parseFloat(getComputedStyle(list).fontSize) * 1.25;
    const wraps = plain.filter((item) => item.clientHeight > line * 2);
    for (const item of wraps) item.classList.add('wide');
    if (fits()) return;
  }
  const button = el('button', { type: 'button' });
  button.addEventListener('click', () => {
    button.parentElement.remove();
    for (const item of items) item.hidden = false;
    list.classList.add('all');
  });
  list.append(el('li', { className: 'more' }, button));
  for (let shown = items.length - 1; shown >= 1; shown -= 1) {
    items[shown].hidden = true;
    button.textContent = `+${items.length - shown} more`;
    if (fits()) return;
  }
  list.classList.add('all'); // even one item is too tall: let the card scroll
}

// The photo server sometimes fails, so fall back to the database's public photo archive.
let photoJob = 0;
function showPhoto(url, code, title) {
  photoJob += 1;
  const job = photoJob;
  const img = $('photo');
  img.hidden = true; // shown once loaded, so a slow or missing photo never delays the answer
  img.onload = null;
  img.onerror = null;
  img.removeAttribute('src');
  img.alt = `Photo of ${title}`;
  const [, folder, side] = url?.match(/^https:\/\/[^/]+\/images\/products\/([\d/]+)\/(front_\w+)\./) ?? [];
  if (!folder) return;
  let triedArchive = false;
  const archive = async () => {
    if (triedArchive || job !== photoJob) return;
    triedArchive = true;
    try {
      const res = await fetch(`${API}${code}.json?fields=images`, { signal: AbortSignal.timeout(8000) });
      const id = (await res.json()).product?.images?.[side]?.imgid;
      if (id && job === photoJob && img.hidden) img.src = `${PHOTO_ARCHIVE}${folder}/${encodeURIComponent(id)}.400.jpg`;
    } catch { /* no photo */ }
  };
  img.onload = () => { img.hidden = false; fitIngredients(); };
  img.onerror = archive;
  img.src = url;
  setTimeout(() => { if (img.hidden) archive(); }, 3000);
}

function showResult({ verdict, title, brand, headline = [], reasons, photo, code, ingredients = [], nutriments, grade, tab }) {
  const [icon, spoken, note] = SCREENS[verdict];
  $('icon').firstElementChild.setAttribute('d', icon);
  $('verdict').textContent = spoken;
  $('product').textContent = title;
  $('product').hidden = false;
  for (const id of ['own-name', 'own-photo']) $(id).hidden = true;
  $('brand').textContent = brand;
  $('brand').hidden = !brand;
  $('headline').hidden = !headline.length;
  $('headline').replaceChildren(...headline.map((line) => el('span', { textContent: line })));
  $('reasons').hidden = !reasons.length;
  $('reasons').replaceChildren(...reasons.map((r) => el('li', { textContent: r })));
  $('footnote').textContent = note;
  $('read-label').hidden = true;
  $('confirm').hidden = true;
  showNutrition(nutriments, grade);
  showPhoto(photo, code, title);
  showIngredients(ingredients);
  show('result', verdict, tab);
  fitIngredients();
  $('verdict').focus();
  navigator.vibrate?.(verdict === 'go' ? 80 : [200, 100, 200]);
}

// ---------- History ----------
const loadHistory = () => {
  const items = read(HISTORY_KEY, []);
  return Array.isArray(items) ? items : [];
};

// Keeps the product data, not the colour, so History always judges by the current list.
function remember(code, product) {
  const nutriments = Object.fromEntries([...NUTRIENTS.map(([, key]) => key), 'sodium_100g']
    .filter((k) => product?.nutriments?.[k] !== undefined).map((k) => [k, product.nutriments[k]]));
  const item = { code, at: Date.now(), product: product && { ...product, nutriments } };
  write(HISTORY_KEY, [item, ...loadHistory().filter((i) => i.code !== code)].slice(0, HISTORY_MAX));
}

function when(at) {
  const date = new Date(at);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function badge(verdict) {
  const svg = $('icon').cloneNode(true);
  svg.removeAttribute('id');
  svg.firstElementChild.setAttribute('d', SCREENS[verdict][0]);
  return el('span', { className: `badge ${verdict}`, role: 'img', ariaLabel: SCREENS[verdict][1] }, svg);
}

function openHistory() {
  stopCamera();
  const items = loadHistory();
  $('history-list').replaceChildren(...items.map(({ code, at, product }) => {
    const { verdict, headline, readable } = product ? evaluate(product, settings) : { verdict: 'unknown', headline: [] };
    const detail = [headline[0] ?? (readable || code.startsWith(LABEL) ? brandOf(product) : `Barcode ${code}`), when(at)].filter(Boolean).join(' · ');
    const button = el('button', { type: 'button' }, badge(verdict), el('span', { className: 'item' },
      el('b', { textContent: product ? titleOf(product) : 'Product not found' }), el('small', { textContent: detail })));
    button.addEventListener('click', () => {
      button.style.opacity = '.5';
      check([code], { tab: 'history', saved: product });
    });
    return el('li', {}, button);
  }));
  for (const id of ['history-list', 'history-note', 'clear']) $(id).hidden = !items.length;
  $('history-empty').hidden = items.length > 0;
  show('history');
}

$('clear').addEventListener('click', () => {
  if (!confirm('Clear all scan history?')) return;
  write(HISTORY_KEY, []);
  openHistory();
});

// ---------- App ----------
$('tab-setup').addEventListener('click', openSetup);
$('tab-scan').addEventListener('click', openScan);
$('tab-history').addEventListener('click', openHistory);
addEventListener('resize', fitIngredients);

// iPhone Home Screen apps can report a page shorter than the screen, leaving a strip under the tab bar.
// Nothing can be drawn there, but it takes the page's own background, so that gets the bar's colour.
function fillScreen() {
  const typing = document.activeElement?.matches('input, textarea');
  if (!navigator.standalone || typing) return;
  document.documentElement.classList.add('home-app');
  const gap = innerHeight > innerWidth ? screen.height - innerHeight : 0;
  document.documentElement.classList.toggle('short', gap > 0 && gap <= 100);
}
for (const type of ['resize', 'pageshow', 'focusout']) addEventListener(type, () => setTimeout(fillScreen, 50));
document.addEventListener('visibilitychange', fillScreen);
fillScreen();

// Reopening the app lands on the home screen: always from the camera, and from a result
// once it is stale. A quick switch away and back keeps the result on screen.
const STALE_RESULT_MS = 2 * 60 * 1000;
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    if (!$('scan').hidden) openSetup();
  } else if (!$('result').hidden && Date.now() - hiddenAt > STALE_RESULT_MS) openSetup();
});

// Lists saved before a built-in existed (such as "sulfur") move to the built-in.
const typed = [...settings.custom].reverse();
settings.custom = [];
addCustom(typed);
write(SETTINGS_KEY, settings);
try { localStorage.removeItem('share'); } catch { /* private mode */ } // left by a removed feature
openSetup(); // home screen: saved picks are already selected, the camera starts on request
