import { FOODS, LEVELS, evaluate, productCodes } from './rules.js';

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = ['image_front_url', 'product_name', 'brands', 'ingredients_text', 'ingredients_text_en', 'ingredients_tags',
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
for (const l of LEVELS) {
  $('levels').append(el('label', {}, l.label, el('select', { id: `level-${l.id}` },
    new Option('Don’t check', ''),
    new Option(`Avoid over ${l.high.food}%`, 'high'),
    new Option(`Avoid over ${l.strict.food}%`, 'strict'))));
}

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
  for (const l of LEVELS) $(`level-${l.id}`).value = settings[l.id];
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
    ...Object.fromEntries(LEVELS.map((l) => [l.id, $(`level-${l.id}`).value])),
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
    if (mine === session) showResult('unknown', `Barcode ${codes[0]}`, ['Couldn’t reach the food database. Check your connection and try again.']);
    return;
  }
  if (mine !== session) return;
  if (!product) {
    showResult('unknown', `Barcode ${codes[0]}`, ['This product isn’t in the database.']);
    return;
  }
  const { verdict, unknown, ingredients, notes } = evaluate(product, settings);
  const title = product.product_name?.trim() ?? '';
  const brand = product.brands?.split(',')[0].trim() ?? '';
  const repeated = title.toLowerCase().includes(brand.toLowerCase());
  const name = [repeated ? '' : brand, title].filter(Boolean).join(' – ') || `Barcode ${codes[0]}`;
  showResult(verdict, name, verdict === 'unknown' ? unknown : notes, product.image_front_url, ingredients);
}

const SCREENS = {
  go: ['✓', 'None of your avoided foods found', 'Based on public data. Recipes change, so check the package if you have an allergy.'],
  nogo: ['✕', 'Avoid', ''],
  unknown: ['?', 'Check the label', 'Not enough information. Read the package.'],
};

function showResult(verdict, name, reasons, photo = '', ingredients = []) {
  const [icon, title, note] = SCREENS[verdict];
  $('icon').textContent = icon;
  $('verdict').textContent = title;
  $('product').textContent = name;
  $('reasons').hidden = !reasons.length;
  $('reasons').replaceChildren(...reasons.map((r) => el('li', { textContent: r })));
  $('footnote').textContent = note;
  $('photo').hidden = true; // shown once loaded, so a slow or missing photo never delays the answer
  $('photo').removeAttribute('src');
  $('photo').alt = `Photo of ${name}`;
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
$('next').addEventListener('click', openScan);
document.addEventListener('visibilitychange', () => {
  if ($('scan').hidden) return;
  if (document.hidden) stopCamera(); else openScan();
});

if (chosenLabels().length) openScan(); else openSetup();
