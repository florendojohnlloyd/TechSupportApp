/**
 * gen-app-icon.js
 * Generates a 1024x1024 tech-themed app icon for ES Print Technical Support.
 * Design: Dark background + red circuit accents + bold ES letters
 * Run: node scripts/gen-app-icon.js
 */
const sharp = require('sharp');
const path  = require('path');
const fs    = require('fs');

const OUT_DIR = path.join(__dirname, '..', 'assets');
const SIZE    = 1024;

// Build SVG icon
const svg = `
<svg width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%"   stop-color="#E53E3E"/>
      <stop offset="100%" stop-color="#9B0000"/>
    </linearGradient>
    <radialGradient id="shine" cx="35%" cy="28%" r="50%">
      <stop offset="0%"   stop-color="#FF6666" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#FF0000" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="rounded">
      <rect x="0" y="0" width="${SIZE}" height="${SIZE}" rx="230" ry="230"/>
    </clipPath>
  </defs>

  <g clip-path="url(#rounded)">
    <!-- Background -->
    <rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="url(#bgGrad)"/>
    <rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="url(#shine)"/>

    <!-- ── LAPTOP ── -->

    <!-- Screen body -->
    <rect x="212" y="250" width="600" height="380" rx="32" fill="white"/>

    <!-- Screen inner (display area) -->
    <rect x="248" y="282" width="528" height="312" rx="16" fill="url(#bgGrad)"/>

    <!-- Screen content — 3 lines like a UI -->
    <rect x="296" y="330" width="360" height="28" rx="10" fill="white" opacity="0.5"/>
    <rect x="296" y="382" width="280" height="22" rx="8"  fill="white" opacity="0.35"/>
    <rect x="296" y="428" width="320" height="22" rx="8"  fill="white" opacity="0.35"/>

    <!-- Checkmark/tick on screen — support resolved icon -->
    <circle cx="512" cy="480" r="72" fill="white" opacity="0.15"/>
    <polyline points="476,480 504,508 556,452"
      fill="none" stroke="white" stroke-width="22"
      stroke-linecap="round" stroke-linejoin="round"/>

    <!-- Screen hinge/notch -->
    <rect x="488" y="628" width="48" height="16" rx="8" fill="white" opacity="0.5"/>

    <!-- Laptop base/keyboard -->
    <rect x="162" y="644" width="700" height="112" rx="28" fill="white"/>

    <!-- Keyboard rows -->
    <!-- Row 1 -->
    ${Array.from({length: 9}, (_, i) =>
      `<rect x="${230 + i * 66}" y="664" width="50" height="28" rx="6" fill="url(#bgGrad)" opacity="0.35"/>`
    ).join('\n    ')}
    <!-- Row 2 -->
    ${Array.from({length: 8}, (_, i) =>
      `<rect x="${246 + i * 66}" y="702" width="50" height="28" rx="6" fill="url(#bgGrad)" opacity="0.35"/>`
    ).join('\n    ')}

    <!-- Trackpad -->
    <rect x="430" y="716" width="164" height="28" rx="10" fill="url(#bgGrad)" opacity="0.25"/>

    <!-- Base shadow line -->
    <rect x="162" y="750" width="700" height="6" rx="3" fill="url(#bgGrad)" opacity="0.2"/>

  </g>
</svg>
`;

async function generate() {
  const buf = Buffer.from(svg);

  // icon.png — 1024x1024
  await sharp(buf).resize(1024, 1024).png().toFile(path.join(OUT_DIR, 'icon.png'));
  console.log('✓ icon.png (1024x1024)');

  // adaptive-icon.png — 1024x1024 (no rounded clip for Android adaptive)
  await sharp(buf).resize(1024, 1024).png().toFile(path.join(OUT_DIR, 'adaptive-icon.png'));
  console.log('✓ adaptive-icon.png (1024x1024)');

  // favicon.png — 48x48
  await sharp(buf).resize(48, 48).png().toFile(path.join(OUT_DIR, 'favicon.png'));
  console.log('✓ favicon.png (48x48)');

  console.log('\n✅ All icons generated successfully!');
}

generate().catch(console.error);
