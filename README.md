# bar-code-scanner

Phone web app: choose the foods you avoid, scan a barcode, get a full-screen answer.

- **Green – GO:** none of your avoided foods were found
- **Red – NO GO:** an avoided food is listed, or "may contain" it
- Every result shows the product photo and ingredient list when available, with avoided words highlighted; a written reason appears only when there is nothing to highlight
- **Yellow – CHECK LABEL:** product or ingredients missing from the database; never shown as green

## Run

    npm start      # http://localhost:8000
    npm test

- No build step; any static host works
- Phones only allow camera use over **https**, so host it on an https site to use it on a phone

## How it works

- `rules.js` – food lists, salt/sugar limits, and the go / no-go decision
- `app.js` – screens, camera, product lookup
- `vendor/` – barcode reader (`barcode-detector` 3.2.6, `zxing-wasm` 3.1.9; both MIT)
- Product data: [Open Food Facts](https://world.openfoodfacts.org), crowd-sourced, ODbL licence
- The avoid list stays on the phone; only the barcode is sent to Open Food Facts

Not a medical device. With a serious allergy or celiac disease, always read the package.
