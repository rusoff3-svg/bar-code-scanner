# Kiki's

Phone web app: choose the foods you avoid, scan a barcode, get a full-screen answer.

- **Green ✓:** none of your avoided foods were found
- **Red ✕:** an avoided food is listed, or "may contain" it
- Every result shows the product photo and ingredient list when available, with avoided words highlighted; a written reason appears only when there is nothing to highlight
- **No barcode, or no ingredients on file:** photograph the ingredient list; the words are read on the phone (Tesseract), shown for correction, then checked. Hard photos: draw a box around the ingredients and `photo.js` evens out shine and straightens lines bent by a bottle or can. A poor photo or a word that looks like a misread avoided food is never green. Items the database cannot name get a name field and a package photo, kept in History on the phone
- **USDA fallback:** `usda/` holds ingredients for about 440,000 US barcodes from USDA FoodData Central, used when Open Food Facts has none. Rebuild it from a new download with `tools/build-usda.py`, then change `USDA_VERSION` in `app.js`
- **Hidden ingredients:** if the list leaves out something the product name mentions, or covers only a marinade, the answer is yellow, never green
- **Diets:** kosher and halal are green only with that label on file, red on a clear conflict, otherwise yellow; vegan, vegetarian and pescatarian are judged from the ingredients
- **Food score:** the product's Nutri-Score, A (best) to E (worst), when the database has one; it never changes the color
- **Yellow ?:** product or ingredients missing from the database; never shown as green

## Run

    npm start      # http://localhost:8000
    npm test

- No build step; any static host works
- When `app.js`, `rules.js` or `styles.css` changes, raise the `?v=` number in `index.html` and `app.js` so phones load the new files
- Phones only allow camera use over **https**, so host it on an https site to use it on a phone

## How it works

- `rules.js` – food lists, salt/sugar limits, and the red / yellow / green decision
- `app.js` – screens, camera, product lookup
- `vendor/` – barcode reader (`barcode-detector` 3.2.6, `zxing-wasm` 3.1.9; both MIT)
- `vendor/tesseract/` – photo text reader (`tesseract.js` 7.0.0, `tesseract.js-core` 7, English data `@tesseract.js-data/eng` best_int; Apache-2.0 / MIT), about 7 MB, loaded only when used
- Product data: [Open Food Facts](https://world.openfoodfacts.org), crowd-sourced, ODbL licence
- The avoid list and scan history stay on the phone; only the barcode is sent to Open Food Facts

Not a medical device. With a serious allergy or celiac disease, always read the package.
