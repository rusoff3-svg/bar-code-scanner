import { FOODS, LEVELS, evaluate, productCodes } from './rules.js?v=2';

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = ['image_front_url', 'product_name', 'quantity', 'brands', 'ingredients_text', 'ingredients_text_en', 'ingredients_tags',
  'allergens_tags', 'traces_tags', 'categories_tags', 'nutriments'].join(',');
const SETTINGS_KEY = 'avoid-settings';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

let settings = load();
let stream = null;
let session = 0; // bumped whenever scanning stops, so stale camera/lookup work is ignored

function load() {
  const empty = { foods: [], custom: [], salt: '', sugar: '' };
  try { return { ...empty, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) }; } catch { return empty; }
}

function chosenLabels() {
  return [
    ...FOODS.filter((f) => settings.foods.includes(f.id)).map((f) => f.label),
    ...LEVELS.filter((l) => settings[l.id]).map((l) => l.label),
    ...settings.custom,
  ];
}

function show(screen, colour = '') {
  for (const id of ['setup', 'scan', 'result']) $(id).hidden = id !== screen;
  document.body.className = colour;
  scrollTo(0, 0);
}

// ---------- Setup ----------
const bubble = (name, value, label) => el('label', {},
  el('input', { type: 'checkbox', name, value }), el('span', { textContent: label }));
for (const f of FOODS) $('foods').append(bubble('food', f.id, f.label));
const MODES = [['', 'Off'], ['high', 'Avoid high'], ['strict', 'Low only']];
for (const l of LEVELS) {
  $('levels').append(el('fieldset', { className: 'level' }, el('legend', { textContent: l.label }),
    el('div', { className: 'segments' }, ...MODES.map(([value, label]) => el('label', {},
      el('input', { type: 'radio', name: `level-${l.id}`, value }), el('span', { textContent: label }))))));
}
const limits = (mode) => LEVELS.map((l) => `${l[mode].food} g ${l.label.toLowerCase()}`).join(' or ');
$('limits-note').textContent = `Avoid high: over ${limits('high')} per 100\u00a0g. `
  + `Low only: up to ${limits('strict')} per 100\u00a0g. Drinks have lower limits.`;

// Turns typed ingredients into selected bubbles, ahead of the built-in ones.
function addCustom(words) {
  for (const word of words.map((w) => w.trim()).filter(Boolean)) {
    const same = [...document.querySelectorAll('#foods label')]
      .find((l) => l.textContent.toLowerCase() === word.toLowerCase());
    const chip = same ?? bubble('custom', word, word);
    if (!same) $('foods').prepend(chip);
    chip.querySelector('input').checked = true;
  }
}

function addTyped() {
  addCustom($('custom').value.split(','));
  $('custom').value = '';
  $('setup-error').textContent = '';
}

$('add').addEventListener('click', addTyped);
$('custom').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  addTyped();
});

function openSetup() {
  stopCamera();
  for (const box of document.querySelectorAll('[name=food]')) box.checked = settings.foods.includes(box.value);
  for (const l of LEVELS) document.querySelector(`[name=level-${l.id}][value="${settings[l.id]}"]`).checked = true;
  for (const box of document.querySelectorAll('[name=custom]')) box.parentElement.remove();
  addCustom([...settings.custom].reverse());
  $('custom').value = '';
  $('setup-error').textContent = '';
  show('setup');
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  addTyped(); // include anything typed but not yet added
  settings = {
    foods: [...document.querySelectorAll('[name=food]:checked')].map((b) => b.value),
    custom: [...document.querySelectorAll('[name=custom]:checked')].map((b) => b.value),
    ...Object.fromEntries(LEVELS.map((l) => [l.id, document.querySelector(`[name=level-${l.id}]:checked`).value])),
  };
  if (!chosenLabels().length) {
    $('setup-error').textContent = 'Choose at least one thing to avoid.';
    return;
  }
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode: keep for this visit */ }
  openScan();
});

$('form').addEventListener('input', () => { $('setup-error').textContent = ''; });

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

// ---------- Lookup and result ----------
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

async function check(codes) {
  stopCamera();
  const mine = session;
  $('status').textContent = 'Checking…';
  let product;
  try {
    product = await lookup(codes);
  } catch {
    if (mine === session) {
      showResult({ verdict: 'unknown', code: codes[0], title: 'Couldn’t check this item',
        reasons: ['Couldn’t reach the food database. Check your connection and try again.'] });
    }
    return;
  }
  if (mine !== session) return;
  if (!product) {
    showResult({ verdict: 'unknown', code: codes[0], title: 'Product not found', reasons: ['This product isn’t in the database.'] });
    return;
  }
  const { verdict, unknown, ingredients, notes } = evaluate(product, settings);
  showResult({
    verdict,
    code: codes[0],
    title: product.product_name?.trim() || 'Unnamed product',
    brand: [product.brands?.split(',')[0].trim(), product.quantity?.trim().replace(/\s+[e℮]$/, '')].filter(Boolean).join(' · '),
    reasons: verdict === 'unknown' ? grouped(unknown) : notes,
    photo: product.image_front_url,
    ingredients,
    nutriments: product.nutriments,
  });
}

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

const SCREENS = {
  go: ['M22 53 L42 73 L79 29', 'None of your avoided foods found', 'Based on public data. Recipes change, so check the package if you have an allergy.'],
  nogo: ['M26 26 L74 74 M74 26 L26 74', 'Avoid', ''],
  unknown: ['M33 34 C33 12 69 12 69 35 C69 50 50 50 50 65 M50 83 V83.1', 'Check the label', 'Not enough information. Read the package.'],
};

const NUTRIENTS = [['Sugar', 'sugars_100g'], ['Salt', 'salt_100g'], ['Fat', 'fat_100g']];

function showNutrition(nutriments = {}) {
  const amount = (key) => {
    const v = nutriments[key];
    return v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  };
  const kcal = amount('energy-kcal_100g');
  $('kcal').hidden = kcal === null;
  $('kcal').textContent = `${Math.round(kcal)} kcal`;
  $('nutrients').replaceChildren(...NUTRIENTS.map(([label, key]) => el('div', {}, el('dt', { textContent: label }),
    el('dd', { textContent: amount(key) === null ? '–' : `${+amount(key).toFixed(1)} g` }))));
  $('nutrition').hidden = kcal === null && NUTRIENTS.every(([, key]) => amount(key) === null);
}

function showResult({ verdict, code, title, brand = '', reasons, photo = '', ingredients = [], nutriments }) {
  const [icon, spoken, note] = SCREENS[verdict];
  $('icon').firstElementChild.setAttribute('d', icon);
  $('verdict').textContent = spoken;
  $('product').textContent = title;
  $('brand').textContent = brand;
  $('brand').hidden = !brand;
  $('barcode').textContent = `Barcode · ${code}`;
  showNutrition(nutriments);
  $('reasons').hidden = !reasons.length;
  $('reasons').replaceChildren(...reasons.map((r) => el('li', { textContent: r })));
  $('footnote').textContent = note;
  $('photo').hidden = true; // shown once loaded, so a slow or missing photo never delays the answer
  $('photo').removeAttribute('src');
  $('photo').alt = `Photo of ${title}`;
  if (photo?.startsWith('https://')) $('photo').src = photo;
  $('ingredients').hidden = !ingredients.length;
  $('ingredient-list').replaceChildren(...ingredients.map((pieces) => el('li',
    { className: pieces.some((p) => p.hit) ? 'bad' : '' },
    ...pieces.map((p) => (p.hit ? el('mark', { textContent: p.text }) : p.text)))));
  show('result', verdict);
  $('verdict').focus();
  navigator.vibrate?.(verdict === 'go' ? 80 : [200, 100, 200]);
}

$('photo').addEventListener('load', () => { $('photo').hidden = false; });
$('edit').addEventListener('click', openSetup);
$('edit-list').addEventListener('click', openSetup);
$('next').addEventListener('click', openScan);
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

openSetup(); // home screen: saved picks are already selected, the camera starts on request
