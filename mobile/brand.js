// Replaces Capacitor's default launcher icons and splash screens with Tractor Parts'.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const res = path.join(__dirname, 'android', 'app', 'src', 'main', 'res');
const icon = path.join(__dirname, 'icon-full.png'); // gear logo on steel
const fg = path.join(__dirname, 'icon-foreground.png'); // the logo alone, for adaptive icons
const BG = '#14171B';

async function sizeOf(file) { const m = await sharp(file).metadata(); return [m.width, m.height]; }

async function main() {
  let n = 0;
  for (const dir of fs.readdirSync(res)) {
    const full = path.join(res, dir);
    if (!fs.statSync(full).isDirectory()) continue;
    for (const f of fs.readdirSync(full)) {
      const file = path.join(full, f);
      if (!f.endsWith('.png')) continue;
      const [w, h] = await sizeOf(file);
      let buf;
      if (f === 'ic_launcher.png' || f === 'ic_launcher_round.png') {
        const base = sharp(icon).resize(w, h);
        buf = f === 'ic_launcher_round.png'
          ? await base.composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><circle cx="${w / 2}" cy="${h / 2}" r="${w / 2}"/></svg>`), blend: 'dest-in' }]).png().toBuffer()
          : await base.png().toBuffer();
      } else if (f === 'ic_launcher_foreground.png') {
        // Adaptive icons: the logo is already drawn inside the middle safe area.
        buf = await sharp(fg).resize(w, h).png().toBuffer();
      } else if (f === 'splash.png') {
        const s = Math.round(Math.min(w, h) * 0.55);
        const mark = await sharp(icon).resize(s, s).png().toBuffer();
        buf = await sharp({ create: { width: w, height: h, channels: 4, background: BG } })
          .composite([{ input: mark, left: Math.round((w - s) / 2), top: Math.round((h - s) / 2) }]).png().toBuffer();
      } else continue;
      fs.writeFileSync(file, buf); n++;
    }
  }
  // Steel grey behind the adaptive icon.
  const bgXml = path.join(res, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgXml)) fs.writeFileSync(bgXml, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#14171B</color>\n</resources>\n');
  console.log(`brand: replaced ${n} images`);
}
main().catch(e => { console.error(e); process.exit(1); });
