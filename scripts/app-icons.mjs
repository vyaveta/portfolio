// Draws the site's app icon and writes every file browsers and phones ask for.
// The output is checked in; run `npm run icons` again only after changing the artwork below.
//
//   app/icon.svg              the browser tab icon (rounded, like an iOS app icon)
//   app/favicon.ico           the same at 16, 32 and 48 px, for browsers that skip the SVG
//   app/apple-icon.png        iPhone Home Screen. Square: iOS rounds the corners itself
//   public/app-icon/*.png     Android Home Screen (the manifest). "maskable" is square too
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const root = new URL("../", import.meta.url);

// An "A" on a blue-to-violet gradient. corner = 0 fills the whole square, for systems that cut their own shape;
// stroke thickens the letter for tiny sizes, and glyph shrinks it to keep clear of a circular crop.
const art = (corner, { stroke = 44, glyph = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#40aaff"/>
      <stop offset="0.5" stop-color="#3a66f2"/>
      <stop offset="1" stop-color="#5b3fd8"/>
    </linearGradient>
    <radialGradient id="shine" cx="0.3" cy="0.08" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${corner}" fill="url(#fill)"/>
  <rect width="512" height="512" rx="${corner}" fill="url(#shine)"/>
  <path d="M156 384 256 128 356 384M190 300h132" fill="none" stroke="#ffffff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"${glyph === 1 ? "" : ` transform="translate(256 256) scale(${glyph}) translate(-256 -256)"`}/>
</svg>
`;

// iOS's corner is about 22.5% of the icon's width.
const rounded = art(115);
const square = art(0);
const tiny = art(115, { stroke: 54 });
// Android may crop the maskable icon to a circle 80% as wide as the image.
const maskable = art(0, { glyph: 0.84 });

const png = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

// An .ico is a small directory followed by the images; modern browsers read PNGs stored inside it.
function ico(images) {
  const head = Buffer.alloc(6 + images.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    head.writeUInt8(size >= 256 ? 0 : size, entry);
    head.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    head.writeUInt8(0, entry + 2);
    head.writeUInt8(0, entry + 3);
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(data.length, entry + 8);
    head.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map(({ data }) => data)]);
}

const write = async (path, data) => {
  const url = new URL(path, root);
  await mkdir(new URL("./", url), { recursive: true });
  await writeFile(url, data);
  console.log(`wrote ${path}`);
};

const favicons = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(size < 48 ? tiny : rounded, size) })));

await write("app/icon.svg", rounded);
await write("app/favicon.ico", ico(favicons));
await write("app/apple-icon.png", await png(square, 180));
await write("public/app-icon/192.png", await png(rounded, 192));
await write("public/app-icon/512.png", await png(rounded, 512));
await write("public/app-icon/maskable-512.png", await png(maskable, 512));
