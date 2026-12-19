// Rasterbilleder i kortet (farvelaget og de åbne flader). På siden males de på et <canvas> og kodes straks med toDataURL.
// I arbejderen (Web Worker, se arbejder.js) findes hverken document eller toDataURL: dér males på et OffscreenCanvas,
// og SVG'en får en pladsholder, som udfyldRastere() bagefter erstatter med billedet (convertToBlob er asynkron).
const venter = [];

/** Kan der males rasterbilleder her (siden eller en arbejder med OffscreenCanvas)? */
export const kanRastere = () => typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined';

export function nytLaerred(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}

/** data:-adressen for lærredets billede, eller en pladsholder, når det først kan kodes bagefter (i arbejderen). */
export function billedAdresse(cv, type, kvalitet) {
  if (typeof cv.toDataURL === 'function') return cv.toDataURL(type, kvalitet);
  const p = `@@raster-${venter.length}@@`;
  venter.push({ p, cv, type, kvalitet });
  return p;
}

/** Erstatter pladsholderne i svg med de færdigkodede billeder. */
export async function udfyldRastere(svg) {
  const liste = venter.splice(0);
  for (const { p, cv, type, kvalitet } of liste) {
    const blob = await cv.convertToBlob(kvalitet === undefined ? { type } : { type, quality: kvalitet });
    const url = new FileReaderSync().readAsDataURL(blob);
    svg = svg.replace(p, () => url);
  }
  return svg;
}

/** Glemmer pladsholdere fra en tegning, der fejlede. */
export const glemRastere = () => { venter.length = 0; };
