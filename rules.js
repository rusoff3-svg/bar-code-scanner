// Decides whether a product is OK for the chosen "avoid" list.
// Safety rule: missing data is never reported as "go".

// `tags`   - Open Food Facts allergen/ingredient tags that mean a match
// `words`  - English ingredient words that mean a match (plurals are automatic)
// `except` - phrases removed before looking for `words`
export const FOODS = [
  {
    id: 'gluten', label: 'Gluten',
    tags: ['en:gluten', 'en:wheat', 'en:barley', 'en:rye', 'en:spelt'],
    words: ['gluten', 'wheat', 'wholewheat', 'barley', 'rye', 'malt', 'malted', 'spelt', 'semolina', 'durum',
      'farro', 'kamut', 'einkorn', 'emmer', 'triticale', 'couscous', 'bulgur', 'seitan', 'graham flour',
      'enriched flour', 'bread crumb', 'breadcrumb', 'panko', "brewer's yeast", 'graham', 'matzo', 'matzah', 'orzo', 'udon', 'freekeh',
      'bleached flour', 'unbleached flour', 'all-purpose flour', 'all purpose flour', 'white flour', 'cake flour', 'pastry flour'],
    except: ['gluten[- ]free', 'wheat[- ]free'],
    // As an ingredient on their own these are nearly always wheat.
    maybe: ['flour', 'pasta', 'macaroni', 'spaghetti', 'noodle', 'bread', 'crust', 'dough', 'cookie', 'cracker', 'pretzel', 'biscuit', 'wafer'],
  },
  {
    id: 'oats', label: 'Oats', tags: ['en:oats', 'en:oat'], aliases: ['oat', 'oatmeal'],
    words: ['oat', 'oatmeal'], except: ['oat[- ]free'],
  },
  {
    id: 'dairy', label: 'Dairy',
    tags: ['en:milk', 'en:dairy'],
    words: ['milk', 'skimmed milk', 'buttermilk', 'milkfat', 'butter', 'butterfat', 'butteroil', 'cream', 'cheese',
      'whey', 'casein', 'caseinate', 'lactose', 'lactalbumin', 'yogurt', 'yoghurt', 'ghee', 'curd', 'kefir',
      'custard', 'cheddar', 'mozzarella', 'parmesan', 'ricotta', 'mascarpone', 'dairy', 'feta', 'gouda',
      'provolone', 'brie', 'asiago', 'pecorino', 'paneer', 'quark', 'skyr', 'dulce de leche', 'lactoglobulin',
      'romano', 'havarti', 'gruyere', 'manchego', 'camembert', 'gorgonzola', 'burrata', 'monterey jack', 'colby', 'labneh', 'half and half', 'half & half', 'gelato'],
    except: ['(?:non[- ]dairy|dairy[- ]free|milk[- ]free|lactose[- ]free)',
      '(?:coconut|almond|soy|soya|oat|rice|cashew|hemp|flax|nut|pea|macadamia|plant) ?(?:milk|cream|butter|yogurt|yoghurt)s?',
      '(?:peanut|cocoa|shea|nut|seed|sunflower|apple|mango|kokum) ?butter',
      'cream of tartar', 'cream of (?:wheat|rice|coconut)', 'cream soda', 'butter ?beans?', 'butter lettuce', 'milk thistle', 'bean curd'],
  },
  {
    id: 'eggs', label: 'Eggs', tags: ['en:eggs', 'en:egg'],
    words: ['egg', 'albumen', 'albumin', 'ovalbumin', 'mayonnaise', 'meringue', 'aioli', 'lysozyme', 'eggnog'],
    except: ['egg[- ]free'],
  },
  {
    id: 'peanuts', label: 'Peanuts', tags: ['en:peanuts', 'en:peanut'],
    words: ['peanut', 'groundnut', 'arachis'], except: ['peanut[- ]free'],
  },
  {
    id: 'nuts', label: 'Tree nuts', tags: ['en:nuts', 'en:nut', 'en:tree-nuts'],
    words: ['nut', 'tree nut', 'almond', 'cashew', 'walnut', 'pecan', 'hazelnut', 'filbert', 'pistachio',
      'macadamia', 'brazil nut', 'pine nut', 'praline', 'marzipan', 'gianduja'],
    except: ['nut[- ]free'],
  },
  {
    id: 'soy', label: 'Soy', tags: ['en:soybeans', 'en:soya', 'en:soy'],
    words: ['soy', 'soya', 'soybean', 'tofu', 'edamame', 'tempeh', 'miso', 'tamari', 'shoyu', 'natto', 'okara', 'yuba',
      'textured vegetable protein'],
    except: ['soya?[- ]free'],
  },
  {
    id: 'fish', label: 'Fish', tags: ['en:fish'],
    words: ['fish', 'anchovy', 'anchovies', 'salmon', 'tuna', 'cod', 'haddock', 'pollock', 'tilapia', 'sardine',
      'mackerel', 'herring', 'trout', 'halibut', 'sprat', 'bass', 'snapper', 'grouper', 'flounder', 'perch', 'mahi mahi',
      'catfish', 'swordfish', 'whitefish', 'monkfish', 'eel', 'bonito', 'caviar', 'roe', 'surimi',
      'swai', 'basa', 'pangasius', 'sole', 'steelhead', 'cobia', 'redfish', 'red drum', 'rockfish', 'codfish', 'pollack', 'saury', 'sauries', 'milkfish',
      'barramundi', 'walleye', 'mullet', 'smelt', 'kipper', 'albacore', 'skipjack', 'sailfish', 'whiting', 'sturgeon', 'kingfish', 'yellowtail', 'shark',
      'hake', 'hoki', 'turbot', 'arctic char', 'lingcod', 'sablefish', 'amberjack', 'marlin', 'pompano', 'wahoo', 'branzino', 'saithe', 'orange roughy',
      'mahi-mahi', 'mahi', 'ahi', 'unagi', 'hamachi', 'tobiko', 'masago', 'ikura', 'katsuobushi', 'dashi', 'croaker', 'scad', 'jellyfish', 'nam pla', 'sunfish', 'corvina', 'threadfin', 'warehou', 'filefish'],
    except: ['sole (?:ingredient|source)'],
  },
  {
    id: 'shellfish', label: 'Shellfish', tags: ['en:crustaceans', 'en:molluscs', 'en:shellfish'],
    words: ['shellfish', 'crustacean', 'mollusc', 'mollusk', 'shrimp', 'prawn', 'crab', 'lobster', 'crayfish',
      'krill', 'clam', 'mussel', 'oyster', 'scallop', 'squid', 'octopus',
      'calamari', 'cuttlefish', 'langoustine', 'abalone', 'conch',
      'crabmeat', 'crawfish', 'cephalopod', 'cockle', 'whelk', 'escargot', 'snail', 'scampi', 'sea urchin', 'sea cucumber'],
    except: ['oyster mushrooms?'],
  },
  {
    id: 'sesame', label: 'Sesame', tags: ['en:sesame-seeds', 'en:sesame'],
    words: ['sesame', 'tahini', 'benne', 'gingelly'], except: ['sesame[- ]free'],
  },
  {
    id: 'meat', label: 'Meat', tags: ['en:meat', 'en:poultry', 'en:beef', 'en:pork', 'en:chicken'],
    words: ['meat', 'beef', 'pork', 'chicken', 'turkey', 'poultry', 'lamb', 'mutton', 'veal', 'ham', 'bacon',
      'sausage', 'duck', 'goose', 'venison', 'bison', 'pepperoni', 'salami', 'prosciutto', 'pancetta', 'chorizo',
      'liver', 'lard', 'tallow', 'suet', 'gelatin', 'gelatine', 'collagen', 'bone broth', 'brisket', 'pastrami', 'bologna',
      'mortadella', 'bratwurst', 'kielbasa', 'andouille', 'bresaola', 'rabbit', 'animal fat',
      'hog', 'steak', 'sparerib', 'spare rib', 'jerky', 'capocollo', 'capicola', 'soppressata', 'salame', 'guanciale', 'hen', 'quail', 'elk', 'ostrich', 'oxtail', 'tripe',
      'chitterling', 'bovine', 'porcine', 'foie gras', 'frankfurter', 'wiener', 'hot dog', 'hotdog', 'meatball', 'carnitas', 'boar', 'goat meat'],
    except: ['(?:vegan|vegetarian|veggie|plant[- ]based|meatless|imitation) (?:meat|beef|pork|chicken|turkey|ham|bacon|sausage|steak|meatball|jerky|hot ?dog)s?',
      'meat[- ]free', 'steak (?:sauce|seasoning|rub|fries|fry)', 'hen[- ]of[- ]the[- ]woods', 'beefsteak tomato(?:es)?'],
  },
  {
    id: 'pork', label: 'Pork', tags: ['en:pork'],
    words: ['pork', 'ham', 'bacon', 'lard', 'prosciutto', 'pancetta', 'pepperoni', 'salami', 'chorizo',
      'gelatin', 'gelatine', 'hog', 'sparerib', 'spare rib', 'capocollo', 'capicola', 'soppressata', 'salame', 'guanciale', 'carnitas', 'chitterling', 'porcine', 'boar'],
    except: ['(?:vegan|vegetarian|veggie|plant[- ]based|turkey|beef) (?:ham|bacon|pepperoni|salami)', '(?:beef|fish) gelatine?'],
  },
  {
    id: 'sulfites', label: 'Sulfites', tags: ['en:sulphur-dioxide-and-sulphites'], aliases: ['sulfur', 'sulphur', 'sulfite', 'sulphite', 'sulphites'],
    words: ['sulfur', 'sulphur', 'sulfur dioxide', 'sulphur dioxide', 'sulfite', 'sulphite', 'bisulfite', 'bisulphite',
      'metabisulfite', 'metabisulphite', 'hydrosulfite', 'e220', 'e221', 'e222', 'e223', 'e224', 'e225', 'e226', 'e227', 'e228'],
    except: ['(?:sulfite|sulphite|sulfur|sulphur)[- ]free'],
  },
];

// The order here is the reading order on screen.
const ORDER = ['gluten', 'oats', 'dairy', 'eggs', 'peanuts', 'nuts', 'sesame', 'soy', 'fish', 'shellfish', 'meat', 'pork', 'sulfites'];
FOODS.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

/** The built-in food a typed word stands for, if any. */
export const foodFor = (word) => FOODS.find((f) => [f.label.toLowerCase(), ...(f.aliases ?? [])].includes(word.toLowerCase()));

// ---------- Diets ----------
// `no`    - rules it out: { words, tags, except }
// `maybe` - words for ingredients that can be animal-based or not
// `labels`- package labels on file that confirm it
// `certified` diets are never confirmed by ingredients alone, only by a label.
const food = (id) => FOODS.find((f) => f.id === id);
const MEAT = food('meat');
const meat = {
  words: [...MEAT.words, 'pepsin'],
  tags: MEAT.tags,
  except: [...MEAT.except, 'fish gelatine?'],
};
const seafood = {
  words: [...food('fish').words, ...food('shellfish').words, 'isinglass', 'fish gelatin', 'fish gelatine'],
  tags: [...food('fish').tags, ...food('shellfish').tags],
  except: food('shellfish').except,
};
const insects = { words: ['carmine', 'cochineal', 'e120'], tags: [], except: [] };
const pork = {
  words: ['pork', 'ham', 'bacon', 'lard', 'prosciutto', 'pancetta', 'hog', 'porcine', 'capocollo', 'capicola', 'soppressata', 'guanciale', 'carnitas', 'chitterling', 'boar'], tags: ['en:pork'], except: food('pork').except,
};
const RENNET = ['rennet', 'enzyme', 'l-cysteine', 'worcestershire sauce'];
const SYMBOL = 'no label on file. Look for the symbol on the package.';
export const DIETS = [
  { id: 'kosher', label: 'Kosher', certified: true, labels: /^en:(?!no-|non-|not-).*kosher/,
    no: [pork, food('shellfish'), { words: ['rabbit', 'catfish', 'eel'], tags: [], except: [] }] },
  { id: 'halal', label: 'Halal', certified: true, labels: /^en:(?!no-|non-|not-).*halal/,
    no: [pork, {
      words: ['alcohol', 'wine', 'beer', 'rum', 'brandy', 'whiskey', 'whisky', 'bourbon', 'vodka', 'liqueur', 'cognac', 'sherry', 'marsala', 'sake', 'mirin'],
      tags: ['en:alcohol', 'en:wine', 'en:beer'],
      except: ['(?:red |white |rice )?wine vinegars?', '(?:sherry|beer) vinegar', '(?:sugar|cetyl|cetearyl|stearyl) alcohols?', 'alcohol[- ]free', 'non[- ]alcoholic',
        '(?:root|ginger|birch) beer'],
    }] },
  { id: 'vegan', label: 'Vegan', labels: /^en:(certified-)?vegan$/, analysis: 'vegan',
    no: [meat, seafood, insects, food('dairy'), food('eggs'),
      { words: ['honey', 'beeswax', 'royal jelly', 'shellac', "confectioner's glaze", 'lanolin'], tags: [], except: [] }],
    maybe: [...RENNET, 'vitamin d3', 'cholecalciferol', 'monoglyceride', 'diglyceride', 'glycerin', 'glycerine', 'stearic acid'] },
  { id: 'vegetarian', label: 'Vegetarian', labels: /^en:((certified-)?vegan|vegetarian)$/, analysis: 'vegetarian',
    no: [meat, seafood, insects], maybe: RENNET },
  { id: 'pescatarian', label: 'Pescatarian', labels: /^en:((certified-)?vegan|vegetarian|pescatarian)$/, no: [meat],
    maybe: RENNET.slice(0, 3) },
];
export const dietFor = (word) => DIETS.find((d) => d.label.toLowerCase() === word.toLowerCase());

// Blanks "may contain ..." sentences: shared equipment does not break a diet.
// Inside brackets the phrase names real alternatives ("oil (may contain beef fat)"), so that stays.
const withoutTraces = (text) => text.replace(
  /(?:may (?:also )?contain|(?:made|produced|processed|manufactured|packaged) (?:in|on)\b)[^.;]*/gi,
  (m, at) => {
    const before = text.slice(0, at);
    const open = (before.match(/[([]/g) ?? []).length > (before.match(/[)\]]/g) ?? []).length;
    return open ? m : ';'.repeat(m.length);
  },
);

const unreadable = (product, texts) => (product.scanned ? 'can’t read these ingredients'
  : texts.length ? 'can’t read the ingredient list on file' : 'no ingredient list on file');

/** One diet against one product: { no: ranges per text, tagged } or { unknown } or {} when it fits. */
function checkDiet(diet, { texts: full, tags, allergens, product, readable }) {
  const texts = full.map(withoutTraces);
  const labelled = (product.labels_tags ?? []).some((t) => diet.labels.test(t));
  const analysis = product.ingredients_analysis_tags ?? [];
  const ranges = texts.map((t) => diet.no.flatMap((n) => findMatches(t, n.words, n.except)));
  const listed = ranges.some((r) => r.length);
  const tagged = diet.no.some((n) => n.tags.some((t) => tags.includes(t) || allergens.includes(t)))
    || (diet.analysis && analysis.includes(`en:non-${diet.analysis}`));
  if (labelled) {
    if (!listed) return {};
    const i = ranges.findIndex((r) => r.length);
    return { unknown: `labeled ${diet.label.toLowerCase()}, but lists “${texts[i].slice(...ranges[i][0]).toLowerCase()}”` };
  }
  if (listed || tagged) return { ranges, listed };
  if (diet.certified) return { unknown: SYMBOL };
  if (diet.analysis && analysis.includes(`en:${diet.analysis}`)) return {};
  if (!readable) return { unknown: unreadable(product, texts) };
  for (const t of texts) {
    const [m] = findMatches(t, diet.maybe);
    if (m) return { unknown: `“${t.slice(...m).toLowerCase()}” can come from animals` };
  }
  if (diet.analysis && analysis.includes(`en:maybe-${diet.analysis}`)) return { unknown: 'an ingredient can come from animals' };
  return {};
}

// Packaged meat often lists only what was added to it ("Cured with: water, salt"), never the meat.
const PARTIAL = /^[^a-z]*(?:(?:hardwood |naturally )?(?:cured?|curing|basted|rubbed|seasoned|marinated|coated|injected|enhanced) ?(?:with|in|nte|ingredients)|contain(?:s|ing)? up to|(?:marinade|solution|brine|seasoning|rub|cure) ingredients|tenderness)/i;
const ANIMAL_FREE = /\b(?:vegan|vegetarian|veggie|plant[- ]based|meatless|meat[- ]free|meatfree|dairy[- ]free|non[- ]dairy|imitation|tofu|seitan)\b/i;

/** Why the ingredient list may leave this food out, or null: the product's name says so, or the list is only the marinade. */
function hidden({ words, except }, name, texts, animal) {
  const plain = name.replace(/\b(?:no|non|without|zero)[- ]\p{L}+/giu, ' ').replace(/\p{L}+[- ](?:free|less)\b/giu, ' ');
  const [m] = animal && ANIMAL_FREE.test(name) ? [] : findMatches(plain, words, except);
  if (m) return `not in the ingredients, but the name says “${plain.slice(...m).toLowerCase()}”`;
  if (animal && texts.length && texts.every((t) => PARTIAL.test(t))) return 'the list covers only what was added to it';
  return null;
}

// Limits per 100 g (or 100 ml for drinks), from the UK front-of-pack label bands.
export const LEVELS = [
  { id: 'salt', label: 'Salt', strict: { food: 0.3, drink: 0.3 }, high: { food: 1.5, drink: 0.75 } },
  { id: 'sugar', label: 'Sugar', strict: { food: 5, drink: 2.5 }, high: { food: 22.5, drink: 11.25 } },
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Drops the _ and * marks the database uses for allergens and footnotes.
const clean = (text) => text.replace(/[_*]/g, '').replace(/[’`]/g, "'").trim();

/** Every match in `text` as [start, end]. Exceptions are masked, keeping positions unchanged. */
function findMatches(text, words, except = []) {
  let t = text;
  for (const e of except) {
    t = t.replace(new RegExp(`(?<![\\p{L}])${e}(?![\\p{L}])`, 'giu'), (m) => ';'.repeat(m.length));
  }
  const re = new RegExp(`(?<![\\p{L}])(?:${words.map(escapeRe).join('|')})(?:s|es)?(?![\\p{L}])`, 'giu');
  return [...t.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
}

/** Splits an ingredient text into items, each a list of { text, hit, why } pieces for display.
 * `ranges` are [start, end, food label]; `why` names the foods behind a highlighted piece. */
export function splitIngredients(text, ranges = []) {
  const items = [];
  let depth = 0;
  let start = 0;
  const push = (end) => {
    const pieces = [];
    for (let i = start; i < end; i += 1) {
      const hit = ranges.some(([a, b]) => i >= a && i < b);
      if (pieces.at(-1)?.hit === hit) pieces.at(-1).text += text[i];
      else pieces.push({ text: text[i], hit });
      if (hit) {
        const labels = ranges.filter(([a, b]) => i >= a && i < b).map((r) => r[2]);
        pieces.at(-1).why = [...new Set([...(pieces.at(-1).why ?? []), ...labels])];
      }
    }
    if (pieces.length) {
      pieces[0].text = pieces[0].text.trimStart();
      pieces.at(-1).text = pieces.at(-1).text.replace(/[\s.]+$/, '');
    }
    const kept = pieces.filter((p) => p.text);
    if (kept.length) items.push(kept);
  };
  for (let i = 0; i < text.length; i += 1) {
    if ('([{'.includes(text[i])) depth += 1;
    else if (')]}'.includes(text[i])) depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const decimal = text[i] === ',' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '');
      const sentence = text[i] === '.' && /^\s+\p{L}/u.test(text.slice(i + 1));
      if ((',;\n'.includes(text[i]) && !decimal) || sentence) { push(i); start = i + 1; }
    }
  }
  push(text.length);
  return items;
}

// The database's language field is often wrong, so the text itself has to look English.
// Words spelled the same in other languages (salt, water, natural...) are neutral, not proof.
const set = (s) => new Set(s.trim().split(/\s+/));
const NEUTRAL = set('salt water natural chocolate vanilla butter malt palm soda gluten and');
const ENGLISH = set(`sugar corn oil flour starch syrup acid flavor flavors flavour flavours flavoring flavouring
  color colour colors colours yeast rice beans bean oats oat wheat milk egg eggs juice powder spices spice seed seeds
  onion garlic pepper vinegar tomato tomatoes potato potatoes apple apples sunflower soybean canola rapeseed coconut
  contains less than with from organic whole grain enriched modified concentrate extract baking gum raising
  preservative preservatives sweetener sweeteners emulsifier emulsifiers stabilizer antioxidant carbonated filtered
  cocoa honey peanuts peanut almonds almond cashews walnuts pecans hazelnuts nuts peas pea chickpeas lentils carrots
  carrot spinach mushrooms cabbage cucumbers strawberries blueberries raisins dates oranges lemon lime ginger
  peach peaches pear pears plum plums cherry cherries grape grapes fig figs cranberry cranberries strawberry blueberry
  raspberry raspberries blackberry blackberries pectin basil oregano dill thyme rosemary parsley cilantro mustard herbs
  peppers chili chilies jalapeno jalapenos cucumber squash pumpkin beets kale maple sea black white red green brown sweet
  the if than more keep away children help use each per day glycerin sorbitol cellulose hydrated wax
  shrimp broccoli cauliflower pineapple asparagus lettuce popcorn greens olives moisture retain purified spring sprouts added yellow wild farm
  raised ripe cooked raw pure distilled mineral dioxide chloride bicarbonate watermelon celery fillet fillets steak osmosis smoke turnip zucchini
  apricots soy soybeans protein pecan pistachios bananas seaweed ground ingredients blend unsweetened
  cinnamon chicken beef pork turkey fish cheese cream dried roasted vegetable vegetables fruit leaves tea coffee`);
const FOREIGN = set(`de del la las el los y con sin sal agua azúcar azucar aceite harina trigo leche huevo huevos maíz
  du des le les et avec sans sel eau sucre huile farine blé lait oeuf oeufs œuf œufs poudre
  und mit ohne salz wasser zucker öl mehl weizen weizenmehl milch ei eier pulver aus
  di e con senza sale acqua zucchero olio farina frumento latte uova
  en van met zout suiker olie tarwe tarwebloem melk eieren
  da do dos das com sem água açúcar óleo farinha leite ovos
  och med socker vatten olja vetemjöl mjölk ägg og sukker vann hvetemel mælk melk æg i z cukier sól woda mleko`);

export function looksEnglish(text) {
  const words = text?.toLowerCase().match(/\p{L}+/gu) ?? [];
  const english = words.filter((w) => ENGLISH.has(w)).length;
  const foreign = words.filter((w) => FOREIGN.has(w)).length;
  if (!words.length) return false;
  return english > foreign || words.every((w) => NEUTRAL.has(w));
}

// ---------- Text read from a photo ----------
export const DRUG_LABEL = /\binactive ingredients?\b\s*[:;.]?\s*/i;

/** Turns the raw text of a label photo into an ingredient list. */
export function cleanLabel(raw) {
  let text = raw.replace(/[-‐­]\s*\n\s*(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim();
  // Toothpaste, vitamins, medicine: keep the two ingredient lists, drop directions and warnings.
  const inactive = text.match(DRUG_LABEL);
  if (inactive) {
    const before = text.slice(0, inactive.index);
    const active = before.match(/active ingredients?[^a-z]*(.*?)(?=\b(?:purposes?|uses?|warnings?|directions)\b|$)/i)?.[1] ?? '';
    const after = text.slice(inactive.index + inactive[0].length);
    const end = after.search(/\b(?:questions|directions|warnings|other information|distributed by|dist\. by|manufactured|made in)\b/i);
    const list = end > 0 ? after.slice(0, end) : after;
    const dropped = before + (end > 0 ? after.slice(end) : '');
    const contains = dropped.match(/\bcontains\b[^.]*/gi) ?? []; // never drop an allergen statement
    return [active, list, ...contains].map((t) => t.replace(/[\s.,;]+$/, '').trim()).filter(Boolean).join('. ');
  }
  const allergens = /contain|allergen/i;
  const start = text.match(/ingredients?\b\s*[:;.]?\s*/i);
  if (start && !allergens.test(text.slice(0, start.index))) text = text.slice(start.index + start[0].length);
  const end = text.match(/\b(?:nutrition facts|distributed by|manufactured (?:by|for)|best (?:by|before)|net w(?:t|eight))\b/i);
  if (end?.index > 0 && !allergens.test(text.slice(end.index))) text = text.slice(0, end.index);
  return text.trim();
}

/** Words of the cleaned text the reader was unsure of. `read` is [[word, confidence 0-100], ...]. */
export function doubtful(text, read) {
  const parts = (t) => t.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const kept = new Set(parts(text));
  const used = read.filter(([word]) => parts(word).some((p) => kept.has(p)));
  const words = used.filter(([, confidence]) => confidence < 60).map(([word]) => word);
  return { words: [...new Set(words)], share: used.length ? words.length / used.length : 1 };
}

// Real words one letter away from a food word, so not a sign of misreading.
const LOOKALIKES = set(`batter bitter better butler muscle bases basis basic beans creamy cheesy buttery nutty salty wheats lambs hams
  lactase lactone casei bream salted daily cows pods grill tamarin lever allow oliver`);
const SHORT = set(`rye roe cow cob and the for may not per oil gum red raw dry low fat hot old new all any are can has one two non net use tea bay fig pea
  yam sea day ice box bag cup its our you was who out add set mix gmo usa inc llc com www mct msg bha bht dha epa fos ltd est etc via way say
  jam but cut eat oak eye dye try boy son sow age ago air art bad bar bee big bit buy car corn dip due end far few fit fry get got gel had her
  him his hop how key kid kit lab lay led let lid lot man men met mix mud nib now odd off own pan pat pie pin pop pot put ran ray rub run sat
  see she shy sip sit six sky sun tab tag tan tap ten tin tip too top tub van war wax wet why win yes yet zip apo org gal lbs mcg avg var ref
  uht pdo aoc fda bio nat vit pre pro sub dextrin que con sin sel sal los las del des les una`);
const oneApart = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
};
const FIXES = [[/[1|!]/g, 'l'], [/[1|!]/g, 'i'], [/rn/g, 'm'], [/vv/g, 'w'], [/ii/g, 'u'], [/cl/g, 'd']];

/** A word in photo text that is probably a misread `words` entry, as [seen, meant]. */
export function misread(text, words) {
  const targets = words.filter((w) => /^\p{L}{4,}$/u.test(w));
  const short = words.filter((w) => /^\p{L}{3}$/u.test(w)); // egg, soy, oat, nut, cod...
  for (const seen of text.toLowerCase().match(/[\p{L}\d|!]{3,}/gu) ?? []) {
    const stem = seen.length === 4 && seen.endsWith('s') ? seen.slice(0, 3) : seen;
    if (stem.length === 3 && /\p{L}/u.test(stem) && !/^\d+(?:g|m|k|l|b|t)?/.test(stem) && !short.includes(stem) && !SHORT.has(stem) && !ENGLISH.has(seen)) {
      const near = short.find((w) => [...w].filter((c, i) => c !== stem[i]).length === 1);
      if (near) return [seen, near];
    }
    if (seen.length < 4) continue;
    if (/^[\d|!]+$/.test(seen) || [/s$/, /es$/].some((end) => targets.includes(seen.replace(end, ''))) || ENGLISH.has(seen) || LOOKALIKES.has(seen)) continue;
    const plain = seen.replace(/0/g, 'o').replace(/5/g, 's').replace(/8/g, 'b').replace(/6/g, 'g');
    const readings = [plain, ...FIXES.map(([from, to]) => plain.replace(from, to))];
    const meant = targets.find((w) => readings.some((r) => r === w || r === `${w}s`))
      ?? targets.find((w) => w.length >= 5 && seen.length >= 5 && oneApart(plain, w));
    if (meant && meant !== seen) return [seen, meant];
  }
  return null;
}

const number = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

function nutrient(product, id) {
  const n = product.nutriments ?? {};
  if (id === 'sugar') return number(n.sugars_100g);
  const sodium = number(n.sodium_100g);
  return number(n.salt_100g) ?? (sodium === null ? null : sodium * 2.5);
}

/**
 * product.scanned: { clear: boolean } when the ingredients came from a photo or were typed in.
 * settings: { foods: string[], diets: string[], salt: ''|'strict'|'high', sugar: ''|'strict'|'high', custom: string[] }
 * returns:  { verdict: 'go'|'nogo'|'unknown', avoid: string[], unknown: string[],
 *             ingredients: { text, hit, why }[][], notes: string[], headline: string[] }
 * `headline` names what triggered a red, such as "Gluten found".
 * `notes` are the `avoid` reasons that no highlighted ingredient shows, plus any advice.
 */
export function evaluate(product, settings) {
  const avoid = [];
  const found = { yes: [], traces: [], limits: [], diets: [] };
  const unknown = [];
  const advice = [];
  const texts = [product.ingredients_text_en, product.ingredients_text].map((t) => clean(t ?? '')).filter(Boolean);
  const hits = texts.map(() => []);
  const listed = []; // { reason, inTexts } for reasons that come from ingredient words
  // Word lists are English, so "nothing found" only means something for English text.
  const readable = texts.some(looksEnglish);
  const allergens = product.allergens_tags ?? [];
  const traces = product.traces_tags ?? [];
  const ingredientTags = product.ingredients_tags ?? [];
  const missing = unreadable(product, texts);
  const name = clean(product.product_name ?? '');

  // Oats are often tagged as gluten just for being oats, and often have traces of it unless labeled gluten-free.
  const oats = FOODS.find((f) => f.id === 'oats');
  const hasOats = texts.some((t) => findMatches(t, oats.words, oats.except).length);

  const checks = [
    ...FOODS.filter((f) => settings.foods?.includes(f.id)),
    ...(settings.custom ?? []).map((w) => ({ label: w, tags: [], words: [w.toLowerCase()], except: [] })),
  ];
  for (const check of checks) {
    const { id, label, tags, words, except } = check;
    const before = avoid.length + unknown.length;
    const matched = new Set();
    const inTexts = new Set();
    texts.forEach((t, i) => {
      for (const range of findMatches(t, words, except)) {
        hits[i].push([...range, label]);
        inTexts.add(i);
        matched.add(t.slice(...range).toLowerCase());
      }
    });
    if (matched.size) {
      const reason = `${label}: lists ${[...matched].map((w) => `“${w}”`).join(', ')}`;
      avoid.push(reason);
      found.yes.push(label);
      listed.push({ reason, inTexts });
    } else if (id === 'gluten' && readable && hasOats
      && !tags.some((t) => ingredientTags.includes(t) || traces.includes(t) || (t !== 'en:gluten' && allergens.includes(t)))) {
      // Oats are the only visible source: never red for that alone, and never green if gluten is declared.
      if (allergens.includes('en:gluten')) unknown.push(`${label}: listed as an allergen, maybe only for the oats`);
      else if (!settings.foods.includes('oats') && !product.labels_tags?.includes('en:no-gluten')) {
        advice.push('Has oats. Look for “gluten-free” on the package.');
      }
    } else if (tags.some((t) => allergens.includes(t) || ingredientTags.includes(t))) {
      avoid.push(`${label}: on this product’s allergen list`);
      found.yes.push(label);
    }
    else if (tags.some((t) => traces.includes(t))) {
      const reason = `${label}: may contain traces`;
      avoid.push(reason);
      found.traces.push(label);
      listed.push({ reason, inTexts: null }); // the headline already says it
    }
    else if (!readable) unknown.push(`${label}: ${missing}`);

    if (readable && avoid.length + unknown.length === before) {
      const why = hidden(check, name, texts, ['meat', 'pork', 'fish', 'shellfish', 'dairy', 'eggs'].includes(id));
      const vague = check.maybe && !(product.labels_tags ?? []).includes('en:no-gluten') && !/gluten[- ]free/i.test(`${name} ${texts.join(' ')}`)
        && texts.map((t) => t.match(new RegExp(`(?:^|[,;:.([]\\s*)(?:organic |enriched |unbleached |bleached |cooked )*(${check.maybe.join('|')})s?(?=\\s*(?:[,;:.()[\\]]|$))`, 'iu'))?.[1]).find(Boolean);
      if (why) unknown.push(`${label}: ${why}`);
      else if (vague) unknown.push(`${label}: “${vague.toLowerCase()}” is usually wheat`);
    }
  }

  const diets = DIETS.filter((d) => settings.diets?.includes(d.id));
  for (const diet of diets) {
    const result = checkDiet(diet, { texts, tags: ingredientTags, allergens, product, readable });
    if (result.unknown) unknown.push(`${diet.label}: ${result.unknown}`);
    else if (!result.ranges && readable && !(product.labels_tags ?? []).some((t) => diet.labels.test(t))) {
      const why = diet.no.map((n) => hidden(n, name, texts, true)).find(Boolean);
      if (why) unknown.push(`${diet.label}: ${why}`);
    }
    if (!result.ranges) continue;
    const label = `Not ${diet.label.toLowerCase()}`;
    const reason = `${label}: based on the food database`;
    const inTexts = new Set();
    result.ranges.forEach((r, i) => r.forEach((range) => { hits[i].push([...range, label]); inTexts.add(i); }));
    avoid.push(reason);
    found.diets.push(diet.label.toLowerCase());
    if (result.listed) listed.push({ reason, inTexts });
  }

  // A misread letter must not hide an ingredient, so near misses and poor photos are never green.
  if (product.scanned) {
    const wanted = [...checks, ...diets.flatMap((d) => d.no.map((n) => ({ label: d.label, words: n.words })))];
    for (const { label, words } of wanted) {
      const [seen, meant] = texts.map((t) => misread(t, words)).find(Boolean) ?? [];
      if (seen) unknown.push(`${label}: “${seen}” may be “${meant}”`);
    }
    if (!product.scanned.clear) unknown.push('Photo: hard to read. Take it again or check the package.');
  }

  const kind = (product.categories_tags ?? []).includes('en:beverages') ? 'drink' : 'food';
  for (const level of LEVELS) {
    const mode = settings[level.id];
    if (!mode) continue;
    const amount = nutrient(product, level.id);
    if (amount === null) unknown.push(`${level.label}: amount not on file`);
    else if (amount > level[mode][kind]) {
      avoid.push(`${level.label}: ${+amount.toFixed(2)} g per 100 (your limit ${level[mode][kind]} g)`);
      found.limits.push(level.label);
    }
  }

  const chosen = checks.length || diets.length || LEVELS.some((l) => settings[l.id]);
  const verdict = avoid.length ? 'nogo' : unknown.length || !chosen ? 'unknown' : 'go';
  // Show the text that explains the answer: one with matches, else one in English, else whatever exists.
  const shown = [hits.findIndex((h) => h.length), texts.findIndex(looksEnglish), 0].find((i) => i >= 0);
  const ingredients = texts.length ? splitIngredients(texts[shown], hits[shown]) : [];
  const highlighted = new Set(listed.filter((l) => !l.inTexts || l.inTexts.has(shown)).map((l) => l.reason));
  const notes = [...avoid.filter((r) => !highlighted.has(r)), ...advice];
  const names = (list, and = 'and') => (list.length > 1 ? `${list.slice(0, -1).join(', ')} ${and} ${list.at(-1)}` : list[0]);
  const headline = [
    found.yes.length && `${names(found.yes)} found`,
    found.diets.length && `Not ${names(found.diets, 'or')}`,
    found.traces.length && `May contain ${names(found.traces)}`,
    found.limits.length && `${names(found.limits)} over your limit`,
  ].filter(Boolean);
  return { verdict, avoid, unknown, ingredients, notes, headline, readable };
}

export function validCheckDigit(code) {
  const d = [...code].map(Number);
  const check = d.pop();
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// Short UPC-E codes (small packages) -> the full 12-digit UPC-A.
export function expandUpcE(code) {
  const [ns, a, b, c, d, e, f, check] = code;
  const body = f <= '2' ? `${a}${b}${f}0000${c}${d}${e}`
    : f === '3' ? `${a}${b}${c}00000${d}${e}`
      : f === '4' ? `${a}${b}${c}${d}00000${e}`
        : `${a}${b}${c}${d}${e}0000${f}`;
  return ns + body + check;
}

/** Returns the product codes worth looking up; empty if the barcode is not valid. */
export function productCodes(raw, format = '') {
  const code = raw.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return [];
  if (code.length > 8) return validCheckDigit(code) ? [code] : [];
  const out = [];
  if (format !== 'upc_e' && validCheckDigit(code)) out.push(code);
  if (format !== 'ean_8' && /^[01]/.test(code) && validCheckDigit(expandUpcE(code))) out.push(expandUpcE(code));
  return out;
}
