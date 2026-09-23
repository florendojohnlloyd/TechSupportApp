/**
 * process-logo.js
 * Removes white background from logo, then generates:
 *   assets/brand-logo.png        — transparent PNG (for in-app use on dark bg)
 *   assets/brand-logo-light.png  — same (already works on dark bg since logo is dark/red)
 *   assets/icon.png              — 1024x1024 app icon (black bg + logo centered)
 *   assets/adaptive-icon.png     — 1024x1024 adaptive icon foreground (transparent bg)
 *   assets/splash-icon.png       — 512x512 splash centre image (transparent)
 *   assets/favicon.png           — 48x48
 */
const sharp = require('sharp');
const path  = require('path');
const fs    = require('fs');

const SRC   = path.join(__dirname, '..', 'logo', 'LOGO icon techsupport.png');
const ASSETS = path.join(__dirname, '..', 'assets');

/**
 * Only remove the OUTER white border/canvas around the logo.
 * We do a flood-fill from the 4 corners — only pixels connected to the
 * outer edge that are near-white get made transparent.
 * This preserves all white artwork INSIDE the logo (headset, gear, etc.).
 */
async function removeWhiteBackground(inputPath) {
  const img = sharp(inputPath);
  const { data, info } = await img
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const pixels = new Uint8ClampedArray(data.buffer);
  const TOLERANCE = 40;

  function isNearWhite(idx) {
    return pixels[idx] > 255 - TOLERANCE &&
           pixels[idx + 1] > 255 - TOLERANCE &&
           pixels[idx + 2] > 255 - TOLERANCE;
  }

  const visited = new Uint8Array(width * height);
  const queue = [];

  // Seed flood-fill from all 4 edges
  for (let x = 0; x < width; x++) {
    queue.push(x, 0);               // top row
    queue.push(x, height - 1);      // bottom row
  }
  for (let y = 0; y < height; y++) {
    queue.push(0, y);               // left col
    queue.push(width - 1, y);       // right col
  }

  while (queue.length) {
    const y = queue.pop();
    const x = queue.pop();
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    const pos = y * width + x;
    if (visited[pos]) continue;
    visited[pos] = 1;
    const idx = pos * 4;
    if (!isNearWhite(idx)) continue;
    // Make transparent
    pixels[idx + 3] = 0;
    // Flood to 4 neighbours
    queue.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }

  return sharp(Buffer.from(pixels.buffer), {
    raw: { width, height, channels: 4 }
  }).png();
}

async function gen() {
  console.log('Reading logo from:', SRC);
  if (!fs.existsSync(SRC)) {
    console.error('❌ Source logo not found:', SRC);
    process.exit(1);
  }

  const transparentLogo = await removeWhiteBackground(SRC);

  // brand-logo.png — transparent, used in BrandLogo component
  await transparentLogo.clone()
    .toFile(path.join(ASSETS, 'brand-logo.png'));
  console.log('✓ brand-logo.png');

  // brand-logo-light.png — same transparent PNG (used on dark drawer / splash)
  await transparentLogo.clone()
    .toFile(path.join(ASSETS, 'brand-logo-light.png'));
  console.log('✓ brand-logo-light.png');

  // icon.png — 1024x1024, dark background (#0B1120) with logo centered at 800x800
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 11, g: 17, b: 32, alpha: 1 } }
  })
    .composite([{
      input: await transparentLogo.clone().resize(820, 820, { fit: 'inside' }).toBuffer(),
      gravity: 'centre',
    }])
    .png()
    .toFile(path.join(ASSETS, 'icon.png'));
  console.log('✓ icon.png');

  // adaptive-icon.png — 1024x1024 transparent foreground (Android adaptive icon)
  await transparentLogo.clone()
    .resize(900, 900, { fit: 'inside' })
    .extend({ top: 62, bottom: 62, left: 62, right: 62, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(path.join(ASSETS, 'adaptive-icon.png'));
  console.log('✓ adaptive-icon.png');

  // splash-icon.png — 512x512 transparent
  await transparentLogo.clone()
    .resize(512, 512, { fit: 'inside' })
    .png()
    .toFile(path.join(ASSETS, 'splash-icon.png'));
  console.log('✓ splash-icon.png');

  // favicon.png — 48x48
  await transparentLogo.clone()
    .resize(48, 48, { fit: 'inside' })
    .png()
    .toFile(path.join(ASSETS, 'favicon.png'));
  console.log('✓ favicon.png');

  console.log('\n✅ All assets generated successfully.');
}

gen().catch(err => { console.error('❌ Error:', err.message); process.exit(1); });
