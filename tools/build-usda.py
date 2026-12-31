"""Builds usda/ from the USDA FoodData Central branded food download (new release every few months).

  python3 tools/build-usda.py FoodData_Central_branded_food_csv_YYYY-MM-DD.zip usda

Download: https://fdc.nal.usda.gov/download-datasets (Branded, CSV). Writes gzipped JSON pieces of 500 products
sorted by barcode, and index.json with the first barcode of each, so the app only fetches the piece it needs.
"""
import csv, gzip, io, json, pathlib, re, shutil, sys, zipfile

NUTRIENTS = {'1008': 0, '2000': 1, '1093': 2, '1004': 3}  # kcal, sugar g, sodium mg, fat g; all per 100 g or ml
PER_PIECE = 500
csv.field_size_limit(10**8)


def main(source, target):
    archive = zipfile.ZipFile(source)

    def lines(name):
        path = next(n for n in archive.namelist() if n.endswith('/' + name))
        return io.TextIOWrapper(archive.open(path), 'utf-8', errors='replace', newline='')

    best = {}
    for row in csv.DictReader(lines('branded_food.csv')):
        code = re.sub(r'\D', '', row['gtin_upc']).lstrip('0')
        text = ' '.join(row['ingredients'].split())
        # Some entries say "none" or "see package" instead of a list. Those must stay unknown.
        if len(code) < 6 or not re.search(r'[A-Za-z]{3}', text):
            continue
        if re.fullmatch(r'\W*(ingredients?\W*)?(none|n/?a|not (available|applicable|provided|listed|declared)|no ingredients?.*|unknown|tbd|'
                        r'(please )?(see|refer|check).*|na|null|ingredients?|various|assorted)\W*', text, re.I):
            continue
        version = (row['available_date'] or row['modified_date'], int(row['fdc_id']))
        if code not in best or version > best[code][0]:
            best[code] = (version, row['fdc_id'], text, (row['brand_name'] or row['brand_owner']).strip())
    wanted = {b[1] for b in best.values()}

    names = {r['fdc_id']: ' '.join(r['description'].split()) for r in csv.DictReader(lines('food.csv')) if r['fdc_id'] in wanted}
    amounts = {}
    table = lines('food_nutrient.csv')
    head = next(csv.reader([next(table)]))
    food, kind, amount = head.index('fdc_id'), head.index('nutrient_id'), head.index('amount')
    for line in table:
        cells = line.split(',', amount + 1)
        slot = NUTRIENTS.get(cells[kind].strip('"'))
        if slot is not None and (key := cells[food].strip('"')) in wanted:
            amounts.setdefault(key, [None] * 4)[slot] = round(float(cells[amount].strip('"') or 0), 2)

    out = pathlib.Path(target)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    codes = sorted(best, key=int)
    index = []
    for n, start in enumerate(range(0, len(codes), PER_PIECE)):
        piece = codes[start:start + PER_PIECE]
        index.append(int(piece[0]))
        data = {}
        for code in piece:
            version, fdc, text, brand = best[code]
            data[code] = [names.get(fdc, ''), brand, text, version[0][:7], *amounts.get(fdc, [None] * 4)]
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
        (out / f'{n}.gz').write_bytes(gzip.compress(body, 9, mtime=0))
    (out / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    print(len(codes), 'products,', len(index), 'pieces,', round(sum(f.stat().st_size for f in out.iterdir()) / 1e6, 1), 'MB')


main(*sys.argv[1:])
