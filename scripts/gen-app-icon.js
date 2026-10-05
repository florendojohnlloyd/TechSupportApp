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
      <stop offset="0%"   stop-color="#CC0000"/>
      <stop offset="100%" stop-color="#7A0000"/>
    </linearGradient>
    <radialGradient id="shine" cx="35%" cy="25%" r="55%">
      <stop offset="0%"   stop-color="#FF6666" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#CC0000" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="rounded">
      <rect x="0" y="0" width="${SIZE}" height="${SIZE}" rx="230" ry="230"/>
    </clipPath>
  </defs>

  <g clip-path="url(#rounded)">
    <!-- Red background full bleed -->
    <rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="url(#bgGrad)"/>
    <rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="url(#shine)"/>

    <!-- ══ LAPTOP — fills most of the icon ══ -->

    <!-- Screen frame (outer) -->
    <rect x="80" y="120" width="864" height="560" rx="48"
      fill="white"/>

    <!-- Screen display area -->
    <rect x="120" y="158" width="784" height="484" rx="24"
      fill="url(#bgGrad)"/>

    <!-- Hinge -->
    <rect x="432" y="680" width="160" height="40" rx="10"
      fill="white" opacity="0.9"/>

    <!-- Base -->
    <path d="M 40 720 Q 40 800 120 800 L 904 800 Q 984 800 984 720 Z"
      fill="white"/>

    <!-- Trackpad -->
    <rect x="412" y="732" width="200" height="50" rx="12"
      fill="url(#bgGrad)" opacity="0.35"/>

    <!-- ══ LARGE GEAR — center of screen ══ -->
    ${Array.from({length: 8}, (_, i) => {
      const a = (i * 45) * Math.PI / 180;
      const cx = 420, cy = 430, r = 160;
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r;
      return `<rect x="${tx-30}" y="${ty-46}" width="60" height="92" rx="14"
        fill="white" transform="rotate(${i*45} ${tx} ${ty})"/>`;
    }).join('\n    ')}
    <circle cx="420" cy="430" r="122" fill="white"/>
    <circle cx="420" cy="430" r="56"  fill="url(#bgGrad)"/>

    <!-- ══ SMALL GEAR — top right overlapping ══ -->
    ${Array.from({length: 8}, (_, i) => {
      const a = (i * 45 + 22.5) * Math.PI / 180;
      const cx = 720, cy = 230, r = 90;
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r;
      return `<rect x="${tx-18}" y="${ty-28}" width="36" height="56" rx="10"
        fill="white" opacity="0.9" transform="rotate(${i*45+22.5} ${tx} ${ty})"/>`;
    }).join('\n    ')}
    <circle cx="720" cy="230" r="68"  fill="white" opacity="0.9"/>
    <circle cx="720" cy="230" r="30"  fill="url(#bgGrad)"/>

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
