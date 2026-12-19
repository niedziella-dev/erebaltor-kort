// Rasterbilleder i kortet (farvelaget og de åbne flader). På siden males de på et <canvas> og kodes straks med toDataURL.
// I arbejderen (Web Worker, se arbejder.js) findes hverken document eller toDataURL: dér males på et OffscreenCanvas,
// SVG'en får en pladsholder, og billedets pixels sendes til siden (tagRastere). Siden lægger dem på et <canvas> med
// putImageData og koder med toDataURL (indsaetRastere), så billedet får de samme bytes som uden arbejder. (I Google Chrome
// koder OffscreenCanvas.convertToBlob PNG anderledes end toDataURL, og et ImageBitmap tegnet på et <canvas> giver en
// anden JPEG end putImageData; målt med tools/test_laasning.py og KANAL=chrome.)
const venter = [];

/** Kan der males rasterbilleder her (siden eller en arbejder med OffscreenCanvas)? */
export const kanRastere = () => typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined';

export function nytLaerred(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}

/** data:-adressen for lærredets billede, eller en pladsholder, når det først kodes på siden (i arbejderen). */
export function billedAdresse(cv, type, kvalitet) {
  if (typeof cv.toDataURL === 'function') return cv.toDataURL(type, kvalitet);
  const p = `@@raster-${venter.length}@@`;
  venter.push({ p, cv, type, kvalitet });
  return p;
}

/** I arbejderen: billederne fra den seneste tegning som ImageData (bufferen overføres, ikke kopieres). */
export function tagRastere() {
  return venter.splice(0).map(({ p, cv, type, kvalitet }) => ({ p, data: cv.getContext('2d').getImageData(0, 0, cv.width, cv.height), type, kvalitet }));
}

/** På siden: koder billederne fra arbejderen og sætter dem ind i stedet for pladsholderne. */
export function indsaetRastere(svg, rastere) {
  for (const { p, data, type, kvalitet } of rastere ?? []) {
    const c = document.createElement('canvas'); c.width = data.width; c.height = data.height;
    c.getContext('2d').putImageData(data, 0, 0);
    const url = c.toDataURL(type, kvalitet);
    svg = svg.replace(p, () => url);
  }
  return svg;
}

/** Glemmer pladsholdere fra en tegning, der fejlede. */
export const glemRastere = () => { venter.length = 0; };
