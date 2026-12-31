import { FOODS, LEVELS, evaluate, productCodes } from './rules.js';

const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = ['product_name', 'brands', 'lang', 'ingredients_text', 'ingredients_text_en', 'ingredients_tags',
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
for (const f of FOODS) {
  $('foods').append(el('label', {}, el('input', { type: 'checkbox', name: 'food', value: f.id }), el('span', { textContent: f.label })));
}
for (const l of LEVELS) {
  $('levels').append(el('label', {}, l.label, el('select', { id: `level-${l.id}` },
    new Option('Don’t check', ''),
    new Option(`Avoid high (over ${l.high.food}%)`, 'high'),
    new Option(`Low only (to ${l.strict.food}%)`, 'strict'))));
}

function openSetup() {
  stopCamera();
  for (const box of document.querySelectorAll('[name=food]')) box.checked = settings.foods.includes(box.value);
  for (const l of LEVELS) $(`level-${l.id}`).value = settings[l.id];
  $('custom').value = settings.custom.join(', ');
  $('setup-error').textContent = '';
  show('setup');
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  settings = {
    foods: [...document.querySelectorAll('[name=food]:checked')].map((b) => b.value),
    custom: $('custom').value.split(',').map((s) => s.trim()).filter(Boolean),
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
  const { verdict, avoid, unknown } = evaluate(product, settings);
  const name = [product.brands?.split(',')[0], product.product_name].filter(Boolean).join(' – ') || `Barcode ${codes[0]}`;
  showResult(verdict, name, verdict === 'go' ? [`Passed: ${chosenLabels().join(', ')}`] : verdict === 'nogo' ? avoid : unknown);
}

const SCREENS = {
  go: ['✓', 'GO', 'Based on public data. Recipes change, so check the package if you have an allergy.'],
  nogo: ['✕', 'NO GO', ''],
  unknown: ['?', 'CHECK LABEL', 'Not enough information for a go or no go. Read the package.'],
};

function showResult(verdict, name, reasons) {
  const [icon, title, note] = SCREENS[verdict];
  $('icon').textContent = icon;
  $('verdict').textContent = title;
  $('product').textContent = name;
  $('reasons').replaceChildren(...reasons.map((r) => el('li', { textContent: r })));
  $('footnote').textContent = note;
  show('result', verdict);
  $('verdict').focus();
  navigator.vibrate?.(verdict === 'go' ? 80 : [200, 100, 200]);
}

$('edit').addEventListener('click', openSetup);
$('next').addEventListener('click', openScan);
document.addEventListener('visibilitychange', () => {
  if ($('scan').hidden) return;
  if (document.hidden) stopCamera(); else openScan();
});

if (chosenLabels().length) openScan(); else openSetup();
