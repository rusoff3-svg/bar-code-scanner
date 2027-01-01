"""Builds usda/ from USDA FoodData Central branded food downloads (a new release comes every few months).

  python3 tools/build-usda.py usda NEWEST.zip [OLDER.zip ...]

Downloads: https://fdc.nal.usda.gov/download-datasets (Branded, CSV). Older releases only add products the newer ones
dropped. Writes gzipped JSON pieces of 500 products sorted by barcode, and index.json with the first barcode of each,
so the app only fetches the piece it needs. Afterwards, change USDA_VERSION in app.js.
"""
import csv, gzip, io, json, pathlib, re, shutil, sys, zipfile
from concurrent.futures import ProcessPoolExecutor

NUTRIENTS = {'1008': 0, '2000': 1, '1093': 2, '1004': 3}  # kcal, sugar g, sodium mg, fat g; all per 100 g or ml
PER_PIECE = 500
NOT_A_LIST = re.compile(
    r'\W*(ingredients?\W*)?(none|n/?a|not (available|applicable|provided|listed|declared)|no ingredients?.*|unknown|tbd|'
    r'(please )?(see|refer|check).*|na|null|ingredients?|various|assorted)\W*', re.I)
csv.field_size_limit(10**8)


def check_digit(digits):
    return str(-sum(int(d) * (1 if i % 2 else 3) for i, d in enumerate(reversed(digits))) % 10)


def table(source, name):
    archive = zipfile.ZipFile(source)
    path = next(n for n in archive.namelist() if n.rsplit('/', 1)[-1] == name)
    return io.TextIOWrapper(archive.open(path), 'utf-8', errors='replace', newline='')


def entries(source, have):
    best = {}
    for row in csv.DictReader(table(source, 'branded_food.csv')):
        code = re.sub(r'\D', '', row['gtin_upc']).lstrip('0')
        text = ' '.join(row['ingredients'].split())
        # Some entries say "none" or "see package" instead of a list. Those must stay unknown.
        if code in have or len(code) < 6 or not re.search(r'[A-Za-z]{3}', text) or NOT_A_LIST.fullmatch(text):
            continue
        version = (row.get('available_date') or row.get('modified_date') or '', int(row['fdc_id']))
        if code not in best or version > best[code][0]:
            best[code] = (version, row['fdc_id'], text, (row.get('brand_name') or row['brand_owner']).strip())
    return best


def codes_in(source):
    return set(entries(source, ()))


def read(source, have):
    """Newest entry per barcode not in `have`: {code: [name, brand, ingredients, date, kcal, sugar, sodium, fat]}."""
    best = entries(source, have)
    wanted = {b[1] for b in best.values()}
    names = {r['fdc_id']: ' '.join(r['description'].split()) for r in csv.DictReader(table(source, 'food.csv')) if r['fdc_id'] in wanted}
    amounts = {}
    rows = table(source, 'food_nutrient.csv')
    head = next(csv.reader([next(rows)]))
    food, kind, amount = head.index('fdc_id'), head.index('nutrient_id'), head.index('amount')
    for line in rows:
        cells = line.split(',', amount + 1)
        slot = NUTRIENTS.get(cells[kind].strip('"'))
        if slot is not None and (key := cells[food].strip('"')) in wanted:
            amounts.setdefault(key, [None] * 4)[slot] = round(float(cells[amount].strip().strip('"') or 0), 2)
    return {code: [names.get(fdc, ''), brand, text, version[0][:7], *amounts.get(fdc, [None] * 4)]
            for code, (version, fdc, text, brand) in best.items()}


def main(target, *sources):
    data = {}
    with ProcessPoolExecutor(3) as pool:
        codes = list(pool.map(codes_in, sources))
        newer = [set().union(*codes[:i]) for i in range(len(sources))]
        for source, added in zip(sources, pool.map(read, sources, newer)):
            data.update(added)
            print(pathlib.Path(source).name, len(added), flush=True)

    # Some barcodes were entered without their last digit. Put back, about 1 in 17 was a different product, so these
    # carry a mark and the app asks before it uses them.
    repaired = 0
    for code in [c for c in data if len(c) in (10, 11) and check_digit(c[:-1]) != c[-1]]:
        full = code + check_digit(code)
        if full not in data:
            data[full] = [*data[code], 1]
            repaired += 1
        del data[code]

    out = pathlib.Path(target)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    codes = sorted(data, key=int)
    index = []
    for n, start in enumerate(range(0, len(codes), PER_PIECE)):
        piece = codes[start:start + PER_PIECE]
        index.append(int(piece[0]))
        body = json.dumps({c: data[c] for c in piece}, ensure_ascii=False, separators=(',', ':')).encode()
        (out / f'{n}.gz').write_bytes(gzip.compress(body, 9, mtime=0))
    (out / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    print(len(codes), 'products,', repaired, 'repaired,', len(index), 'pieces,',
          round(sum(f.stat().st_size for f in out.iterdir()) / 1e6, 1), 'MB')


main(*sys.argv[1:])
