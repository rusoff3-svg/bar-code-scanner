import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLabel, doubtful, evaluate, expandUpcE, foodFor, misread, productCodes, splitIngredients } from '../rules.js';

const en = (text, extra = {}) => ({ lang: 'en', ingredients_text: text, ...extra });
const verdict = (product, ...foods) => evaluate(product, { foods }).verdict;

test('red when an avoided food is listed', () => {
  assert.equal(verdict(en('Enriched wheat flour, sugar'), 'gluten'), 'nogo');
  assert.equal(verdict(en('Potatoes, WHEY powder'), 'dairy'), 'nogo');
  assert.equal(verdict(en('sugar, gelatin'), 'meat'), 'nogo');
  assert.equal(verdict(en('Peas, _eggs_'), 'eggs'), 'nogo');
});
test('green when none is listed', () => {
  assert.equal(verdict(en('Corn, sunflower oil, salt'), 'gluten', 'dairy', 'meat'), 'go');
});
test('lookalike words do not trigger red', () => {
  assert.equal(verdict(en('Buckwheat, maltodextrin, gluten-free corn'), 'gluten'), 'go');
  assert.equal(verdict(en('Coconut milk, cocoa butter, peanut butter, cream of tartar'), 'dairy'), 'go');
  assert.equal(verdict(en('Coconut, nutmeg, butternut squash'), 'nuts', 'dairy'), 'go');
});
test('an exception does not hide a real match', () => {
  assert.equal(verdict(en('Coconut milk, skim milk'), 'dairy'), 'nogo');
  assert.equal(verdict(en('Lactose-free milk'), 'dairy'), 'nogo');
});
test('allergen and trace tags are red even without text', () => {
  assert.equal(verdict({ allergens_tags: ['en:milk'] }, 'dairy'), 'nogo');
  assert.equal(verdict(en('corn', { traces_tags: ['en:gluten'] }), 'gluten'), 'nogo');
});
test('missing or unreadable data is never green', () => {
  assert.equal(verdict({}, 'gluten'), 'unknown');
  assert.equal(verdict(en('  '), 'gluten'), 'unknown');
  assert.equal(verdict({ lang: 'de', ingredients_text: 'Weizenmehl' }, 'gluten'), 'unknown');
  assert.equal(evaluate(en('corn'), { foods: [], salt: 'high' }).verdict, 'unknown');
  assert.equal(evaluate(en('corn'), { foods: [] }).verdict, 'unknown');
});
test('salt and sugar limits', () => {
  const p = (nutriments, extra) => en('corn', { nutriments, ...extra });
  assert.equal(evaluate(p({ salt_100g: 1.6 }), { salt: 'high' }).verdict, 'nogo');
  assert.equal(evaluate(p({ salt_100g: 1 }), { salt: 'high' }).verdict, 'go');
  assert.equal(evaluate(p({ salt_100g: 1 }), { salt: 'strict' }).verdict, 'nogo');
  assert.equal(evaluate(p({ sodium_100g: 0.8 }), { salt: 'high' }).verdict, 'nogo');
  assert.equal(evaluate(p({ salt_100g: 0 }), { salt: 'strict' }).verdict, 'go');
  assert.equal(evaluate(p({ sugars_100g: 12 }, { categories_tags: ['en:beverages'] }), { sugar: 'high' }).verdict, 'nogo');
});
test('custom ingredients', () => {
  assert.equal(evaluate(en('Sugar, Palm Oil'), { custom: ['palm oil'] }).verdict, 'nogo');
  assert.equal(evaluate(en('Sugar'), { custom: ['c++ (x'] }).verdict, 'go');
});
test('barcodes', () => {
  assert.deepEqual(productCodes('3017620422003'), ['3017620422003']);
  assert.deepEqual(productCodes('3017620422004'), []);
  assert.deepEqual(productCodes('0 36000 29145 2'), ['036000291452']);
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.deepEqual(productCodes('04252614', 'upc_e'), ['042100005264']);
  assert.deepEqual(productCodes('abc'), []);
});
test('text in another language is never green, even if labelled English', () => {
  for (const text of ['Agua carbonatada, azúcar, colorante (E-150d), aromas naturales',
    'Leche entera, sal', 'Farine de blé, sucre, sel', 'Mleko, sól', 'Vetemjöl, salt', 'xyzzy']) {
    assert.equal(verdict(en(text), 'gluten', 'dairy'), 'unknown', text);
  }
  assert.equal(verdict({ lang: 'la', ingredients_text: 'Corn starch, sugar, salt' }, 'gluten'), 'go');
  assert.equal(verdict(en('water'), 'gluten'), 'go');
});
test('ingredient list highlights every avoided word, and only those', () => {
  const p = en('Sugar, cocoa butter, _MILK_ chocolate (sugar, whey), oil 8,5%. Contains: milk.');
  const r = evaluate(p, { foods: ['dairy'] });
  assert.deepEqual(r.ingredients.map((i) => i.map((x) => (x.hit ? `[${x.text}]` : x.text)).join('')),
    ['Sugar', 'cocoa butter', '[MILK] chocolate (sugar, [whey])', 'oil 8,5%', 'Contains: [milk]']);
  assert.deepEqual(r.avoid, ['Dairy: lists “milk”, “whey”']);
  assert.deepEqual(evaluate({}, { foods: ['dairy'] }).ingredients, []);
  assert.deepEqual(splitIngredients('salt, , '), [[{ text: 'salt', hit: false }]]);
});
test('notes keep only the reasons that no highlight shows', () => {
  const notes = (p, s) => evaluate(p, s).notes;
  assert.deepEqual(notes(en('sugar, milk'), { foods: ['dairy'] }), []);
  assert.deepEqual(notes(en('corn'), { foods: ['dairy'] }), []);
  assert.deepEqual(notes(en('corn, milk', { traces_tags: ['en:gluten'], nutriments: { salt_100g: 2 } }),
    { foods: ['dairy', 'gluten'], salt: 'high' }),
  ['Salt: 2 g per 100 (your limit 1.5 g)']);
  assert.deepEqual(notes({ ingredients_text_en: 'sugar, milk', ingredients_text: 'sugar, wheat' }, { foods: ['dairy', 'gluten'] }),
    ['Gluten: lists “wheat”']);
});
test('sulfites cover sulfur, both spellings and E numbers', () => {
  for (const text of ['Apricots, sulfur dioxide', 'corn, sodium metabisulfite', 'corn, potassium metabisulphite', 'corn, sulphites', 'corn, preservative (E220)']) {
    assert.equal(verdict(en(text), 'sulfites'), 'nogo', text);
  }
  assert.equal(verdict(en('corn, calcium sulfate'), 'sulfites'), 'go');
  assert.equal(foodFor('Sulfur').id, 'sulfites');
  assert.equal(foodFor('GLUTEN').id, 'gluten');
  assert.equal(foodFor('palm oil'), undefined);
});
test('a red always names what triggered it', () => {
  const p = en('barley, milk', { traces_tags: ['en:nuts'], nutriments: { salt_100g: 2 } });
  const r = evaluate(p, { foods: ['gluten', 'dairy', 'nuts'], salt: 'high' });
  assert.deepEqual(r.headline, ['Gluten and Dairy found', 'May contain Tree nuts', 'Salt over your limit']);
  assert.deepEqual(r.ingredients.map((i) => i[0].why), [['Gluten'], ['Dairy']]);
  const tagged = evaluate(en('flour blend', { allergens_tags: ['en:gluten'] }), { foods: ['gluten'] });
  assert.deepEqual([tagged.headline, tagged.notes], [['Gluten found'], ['Gluten: on this product’s allergen list']]);
  assert.deepEqual(evaluate(en('corn'), { foods: ['gluten'] }).headline, []);
});
test('oats are their own choice, separate from gluten', () => {
  const plain = en('whole grain oats, sugar');
  assert.equal(verdict(plain, 'oats'), 'nogo');
  assert.deepEqual(evaluate(plain, { foods: ['gluten', 'oats'] }).headline, ['Oats found']);
  const green = evaluate(plain, { foods: ['gluten'] });
  assert.deepEqual([green.verdict, green.notes], ['go', ['Has oats. Look for “gluten-free” on the package.']]);
  assert.deepEqual(evaluate({ ...plain, labels_tags: ['en:no-gluten'] }, { foods: ['gluten'] }).notes, []);
  assert.deepEqual(evaluate(plain, { foods: ['dairy'] }).notes, []);
  // declared gluten: never green, and red as soon as anything but oats could explain it
  assert.equal(verdict({ ...plain, allergens_tags: ['en:gluten'] }, 'gluten'), 'unknown');
  assert.equal(verdict({ ...plain, traces_tags: ['en:gluten'] }, 'gluten'), 'nogo');
  assert.equal(verdict({ ...plain, allergens_tags: ['en:gluten', 'en:wheat'] }, 'gluten'), 'nogo');
  assert.equal(verdict(en('oats, barley malt'), 'gluten'), 'nogo');
  assert.equal(verdict(en('flour blend', { allergens_tags: ['en:gluten'] }), 'gluten'), 'nogo');
  assert.equal(foodFor('oatmeal').id, 'oats');
});
test('diets', () => {
  const diet = (id, text, extra) => evaluate(en(text, extra), { diets: [id] });
  const v = (...a) => diet(...a).verdict;
  // certified diets: only a label is green
  assert.equal(v('kosher', 'corn, salt'), 'unknown');
  assert.equal(v('kosher', 'corn, salt', { labels_tags: ['en:kosher'] }), 'go');
  assert.equal(v('kosher', 'corn, kosher salt'), 'unknown');
  assert.equal(v('kosher', 'pork, salt'), 'nogo');
  assert.equal(v('kosher', 'shrimp'), 'nogo');
  assert.equal(v('kosher', 'beef, gelatin'), 'unknown');
  assert.equal(v('kosher', 'ham, salt', { labels_tags: ['en:orthodox-union-kosher'] }), 'unknown');
  assert.equal(v('halal', 'chicken, white wine'), 'nogo');
  assert.equal(v('halal', 'white wine vinegar, sugar alcohol'), 'unknown');
  assert.equal(v('halal', 'chicken', { labels_tags: ['en:halal'] }), 'go');
  assert.equal(v('halal', 'chicken', { labels_tags: ['en:not-halal'] }), 'unknown');
  // ingredient diets
  assert.equal(v('vegan', 'corn, sunflower oil, salt'), 'go');
  assert.equal(v('vegan', 'corn, honey'), 'nogo');
  assert.equal(v('vegan', 'corn oil, vitamin D3'), 'unknown');
  assert.equal(v('vegan', 'corn', { allergens_tags: ['en:milk'] }), 'nogo');
  assert.equal(v('vegan', 'corn', { traces_tags: ['en:milk'] }), 'go');
  assert.equal(v('vegan', 'corn', { ingredients_analysis_tags: ['en:non-vegan'] }), 'nogo');
  assert.equal(v('vegan', 'corn', { ingredients_analysis_tags: ['en:maybe-vegan'] }), 'unknown');
  assert.equal(v('vegetarian', 'milk, eggs, wheat flour'), 'go');
  assert.equal(v('vegetarian', 'cheese (milk, enzymes)'), 'unknown');
  assert.equal(v('vegetarian', 'tuna, salt'), 'nogo');
  assert.equal(v('pescatarian', 'tuna, salt, fish gelatin'), 'go');
  assert.equal(v('pescatarian', 'chicken, salt'), 'nogo');
  for (const id of ['kosher', 'halal', 'vegan', 'vegetarian', 'pescatarian']) assert.equal(evaluate({}, { diets: [id] }).verdict, 'unknown');
  const both = evaluate(en('milk, pork'), { foods: ['dairy'], diets: ['vegan', 'halal'] });
  assert.deepEqual(both.headline, ['Dairy found', 'Not halal or vegan']);
  assert.deepEqual(both.ingredients.map((i) => i[0].why), [['Dairy', 'Not vegan'], ['Not halal', 'Not vegan']]);
  assert.deepEqual(diet('vegan', 'corn', { allergens_tags: ['en:milk'] }).notes, ['Not vegan: based on the food database']);
});
test('shared-equipment warnings count for avoided foods, not for diets', () => {
  const p = en('corn, salt. May contain milk and egg.');
  assert.equal(verdict(p, 'dairy'), 'nogo');
  assert.equal(evaluate(p, { diets: ['vegan'] }).verdict, 'go');
  assert.equal(evaluate(en('corn, oil (may contain beef fat)'), { diets: ['vegan'] }).verdict, 'nogo');
  assert.equal(evaluate(en('corn. May contain nuts. Contains milk.'), { diets: ['vegan'] }).verdict, 'nogo');
});
test('less common names are recognised', () => {
  assert.equal(verdict(en('sprats, water, salt'), 'fish'), 'nogo');
  assert.equal(verdict(en('unbleached flour, sugar'), 'gluten'), 'nogo');
  assert.equal(verdict(en('unbleached rice flour, sugar'), 'gluten'), 'go');
  assert.equal(verdict(en('kielbasa, salt'), 'meat'), 'nogo');
});
test('text read from a photo', () => {
  assert.equal(cleanLabel('Polar\nINGREDIENTS: carbo-\nnated water,\nnatural flavors.\nDistributed by X'), 'carbonated water, natural flavors.');
  assert.match(cleanLabel('Ingredients: corn. Distributed by X. Contains milk'), /milk/);
  assert.match(cleanLabel('Contains wheat. Ingredients: corn'), /wheat/);
  assert.deepEqual(misread('sugar, whcat flour', ['wheat']), ['whcat', 'wheat']);
  assert.deepEqual(misread('mi1k powder', ['milk']), ['mi1k', 'milk']);
  assert.deepEqual(misread('skirn rnilk', ['milk']), ['rnilk', 'milk']);
  assert.equal(misread('wheat flour, batter, 1000', ['wheat', 'butter']), null);
  const photo = (text, clear = true) => evaluate(en(text, { scanned: { clear } }), { foods: ['gluten', 'dairy'] }).verdict;
  assert.equal(photo('carbonated water, natural flavors'), 'go');
  assert.equal(photo('carbonated water, natural flavors', false), 'unknown');
  assert.equal(photo('sugar, whcat flour'), 'unknown');
  assert.equal(photo('sugar, wheat flour', false), 'nogo');
  assert.equal(photo('peaches, sugar, pectin'), 'go');
});
test('drug-style labels keep only the ingredient lists', () => {
  const raw = 'Active ingredient Sodium monofluorophosphate 0.76% purpose: Anticavity use: Helps protect. Warnings: keep out of reach. '
    + 'Directions: brush. Inactive ingredients: sorbitol, water, hydrated silica, glycerin, flavor. Questions? Call us. Contains milk protein.';
  const text = cleanLabel(raw);
  assert.equal(text, 'Sodium monofluorophosphate 0.76%. sorbitol, water, hydrated silica, glycerin, flavor. Contains milk protein');
  const list = cleanLabel(raw.replace(' Contains milk protein.', ''));
  assert.equal(evaluate(en(list, { scanned: { clear: true } }), { foods: ['meat', 'pork', 'sulfites'] }).verdict, 'go');
});
test('doubtful words from a photo', () => {
  assert.deepEqual(doubtful('sugar, whzx, salt', [['sugar,', 95], ['whzx,', 20], ['salt', 90], ['Warnings', 5]]), { words: ['whzx,'], share: 1 / 3 });
  assert.equal(doubtful('sugar', []).share, 1);
});
test('misread short food words are not missed', () => {
  assert.deepEqual(misread('trace amounts of egy', ['egg']), ['egy', 'egg']);
  assert.deepEqual(misread('eqgs, salt', ['egg']), ['eqgs', 'egg']);
  assert.equal(misread('rye flour, sardines, for the oil, 10g', ['roe', 'cod', 'egg', 'sardine', 'soy']), null);
});
test('food missing from its own ingredient list is never green', () => {
  const check = (name, text, foods, extra = {}) => evaluate(en(text, { product_name: name }), { foods, ...extra }).verdict;
  assert.equal(check('Smoked Ham', 'Cured with: water, salt, brown sugar', ['meat']), 'unknown');
  assert.equal(check('Smoked Ham', 'Cured with: water, salt, brown sugar', ['pork']), 'unknown');
  assert.equal(check('Boneless loin', 'Cured with water, salt, sugar', ['meat']), 'unknown');
  assert.equal(check('Smoked Ham', 'Cured with: water, salt, brown sugar', [], { diets: ['pescatarian'] }), 'unknown');
  assert.equal(check('Smoked Ham', 'Cured with: water, salt, brown sugar', ['gluten']), 'go');
  assert.equal(check('Vegan ham', 'water, soy protein, salt', ['meat']), 'go');
  assert.equal(check('Almond milk', 'water, almonds, salt', ['dairy']), 'go');
  assert.equal(check('Dairy-free cheese style dip', 'water, cashews, salt', ['dairy']), 'go');
  assert.equal(check('Frozen fillets', 'swai, water, salt', ['fish']), 'nogo');
  assert.equal(check('Pie', 'apples, flour, sugar', ['gluten']), 'unknown');
  assert.equal(check('Pie', 'apples, rice flour, sugar', ['gluten']), 'go');
});
