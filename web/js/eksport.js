// Eksport af kortet: SVG (med indlejrede skrifter), PDF (vektor, A3) og PNG (300 dpi).
export const SKRIFTER = [
  { fam: 'IM Fell English', stil: 'normal', fil: 'fonts/IMFellEnglish-Regular.ttf' },
  { fam: 'IM Fell English', stil: 'italic', fil: 'fonts/IMFellEnglish-Italic.ttf' },
  { fam: 'IM Fell English SC', stil: 'normal', fil: 'fonts/IMFellEnglishSC-Regular.ttf' },
];

const cache = new Map();
async function skriftBase64(fil) {
  if (!cache.has(fil)) {
    const buf = new Uint8Array(await (await fetch(fil)).arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    cache.set(fil, btoa(bin));
  }
  return cache.get(fil);
}

export async function svgMedSkrifter(svg) {
  const css = (await Promise.all(SKRIFTER.map(async s =>
    `@font-face{font-family:'${s.fam}';font-style:${s.stil};src:url(data:font/ttf;base64,${await skriftBase64(s.fil)}) format('truetype');}`))).join('');
  return svg.replace(/(<svg[^>]*>)/, `$1<style>${css}</style>`);
}

export async function lavPNG(svg, papir, dpi = 300) {
  const W = Math.round(papir.w / 25.4 * dpi), H = Math.round(papir.h / 25.4 * dpi);
  const fuld = (await svgMedSkrifter(svg)).replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${W}" height="${H}"`);
  const url = URL.createObjectURL(new Blob([fuld], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(img, 0, 0, W, H);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return saetDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
  } finally { URL.revokeObjectURL(url); }
}

// Indsæt pHYs-chunk (pixels pr. meter) efter IHDR, så programmer ser 300 dpi.
function saetDpi(png, dpi) {
  const ppm = Math.round(dpi / 0.0254);
  const data = new Uint8Array(13); const dv = new DataView(data.buffer);
  dv.setUint32(0, 9); data.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm);
  const chunk = new Uint8Array(21); const cd = new DataView(chunk.buffer);
  cd.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); cd.setUint32(8, ppm); cd.setUint32(12, ppm); chunk[16] = 1;
  cd.setUint32(17, crc32(chunk.subarray(4, 17)));
  const pos = 8 + 25; // signatur + IHDR
  const ud = new Uint8Array(png.length + 21);
  ud.set(png.subarray(0, pos)); ud.set(chunk, pos); ud.set(png.subarray(pos), pos + 21);
  return ud;
}
let crcT;
function crc32(b) {
  crcT ??= Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
}

// jsPDF og svg2pdf hentes først, når der gemmes som PDF (før blev de hentet og kørt ved hver sidevisning)
const scripter = new Map();
function hentScript(src) {
  if (!scripter.has(src)) scripter.set(src, new Promise((ok, nej) => {
    const el = Object.assign(document.createElement('script'), { src: new URL(src, import.meta.url).href });
    el.onload = ok; el.onerror = () => nej(new Error(`${src} kunne ikke hentes`)); document.head.appendChild(el);
  }));
  return scripter.get(src);
}

export async function lavPDF(svg, papir) {
  await hentScript('../vendor/jspdf.umd.min.js');
  await hentScript('../vendor/svg2pdf.umd.min.js');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: papir.w > papir.h ? 'landscape' : 'portrait', unit: 'mm', format: [papir.w, papir.h], compress: true });
  for (const s of SKRIFTER) {
    const navn = s.fil.split('/').pop();
    doc.addFileToVFS(navn, await skriftBase64(s.fil));
    doc.addFont(navn, s.fam, s.stil);
  }
  const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  // <use> skrives ud som almindelige stier: svg2pdf laver ellers Form-XObjects, som ikke alle
  // PDF-læsere og printere viser korrekt.
  for (const u of [...el.querySelectorAll('use')]) {
    const ref = el.querySelector((u.getAttribute('href') ?? u.getAttribute('xlink:href'))?.replace(/^#/, '#') || '_');
    if (!ref) continue;
    const g = el.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    if (u.hasAttribute('transform')) g.setAttribute('transform', u.getAttribute('transform'));
    for (const c of ref.childNodes) g.appendChild(c.cloneNode(true));
    u.replaceWith(g);
  }
  for (const d of [...el.querySelectorAll('defs > g[id^="t-"]')]) d.remove();
  // svg2pdf kræver, at elementet er i dokumentet for at beregne stilarter
  const vaert = document.createElement('div'); vaert.style.cssText = 'position:absolute;left:-99999px;top:0';
  vaert.appendChild(document.importNode(el, true)); document.body.appendChild(vaert);
  try { await doc.svg(vaert.firstChild, { x: 0, y: 0, width: papir.w, height: papir.h }); }
  finally { vaert.remove(); }
  doc.setProperties({ title: 'Erebaltor-kort', creator: 'erebaltor-kort' });
  return new Uint8Array(doc.output('arraybuffer'));
}

export function hent(data, navn, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: navn });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
