import * as THREE from 'three';

/**
 * Deterministic pseudo-random helper so textures look natural and consistent.
 */
function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(canvas, { repeatX = 1, repeatY = 1, isColor = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates agricultural tilled soil textures (albedo + bump + roughness)
 * for BOTH moist dark loam and pale dry cracked soil.
 */
export function createSoilSurfaceTextures() {
  const size = 512;
  const rng = createRng(4021);

  // Albedo canvas (neutral-bright warm base so we can tint wet/dry accurately via material color + blend)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  // Bump canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Base warm loam
  aCtx.fillStyle = '#8b6e52';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle horizontal tillage streaks
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.08) * 14 + (rng() - 0.5) * 10;
    const alpha = 0.08 + rng() * 0.07;
    aCtx.fillStyle = wave > 0 ? `rgba(175, 145, 112, ${alpha})` : `rgba(60, 44, 30, ${alpha})`;
    aCtx.fillRect(0, y, size, 2);
    const bVal = Math.floor(128 + wave * 1.4);
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.16)`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Organic soil clods & crumbs
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.9 + rng() * 4.2;
    const shade = rng();
    if (shade < 0.35) {
      aCtx.fillStyle = `rgba(72, 52, 34, ${0.22 + rng() * 0.3})`;
      bCtx.fillStyle = `rgba(60, 60, 60, ${0.25 + rng() * 0.25})`;
    } else if (shade < 0.78) {
      aCtx.fillStyle = `rgba(138, 110, 82, ${0.2 + rng() * 0.25})`;
      bCtx.fillStyle = `rgba(165, 165, 165, ${0.22 + rng() * 0.25})`;
    } else {
      // Mineral speck / tiny sand pebble
      aCtx.fillStyle = `rgba(182, 162, 134, ${0.25 + rng() * 0.3})`;
      bCtx.fillStyle = `rgba(220, 220, 220, ${0.35 + rng() * 0.25})`;
    }
    aCtx.beginPath();
    aCtx.ellipse(x, y, r, r * (0.65 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.beginPath();
    bCtx.ellipse(x, y, r, r * (0.65 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine organic straw/root flecks
  aCtx.lineWidth = 1;
  for (let i = 0; i < 320; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const ang = rng() * Math.PI * 2;
    const len = 3 + rng() * 9;
    aCtx.strokeStyle = `rgba(165, 140, 98, ${0.25 + rng() * 0.25})`;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    aCtx.stroke();
  }

  // Subtle crack overlay texture for dry soil state (alpha-blended via second mesh or bump)
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = size;
  crackCanvas.height = size;
  const cCtx = crackCanvas.getContext('2d');
  cCtx.clearRect(0, 0, size, size);
  cCtx.strokeStyle = 'rgba(42, 30, 18, 0.72)';
  cCtx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    let x = rng() * size;
    let y = rng() * size;
    let ang = rng() * Math.PI * 2;
    cCtx.lineWidth = 1.1 + rng() * 2.1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    const segs = 4 + Math.floor(rng() * 5);
    for (let s = 0; s < segs; s++) {
      ang += (rng() - 0.5) * 1.1;
      const len = 14 + rng() * 28;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      cCtx.lineTo(x, y);
    }
    cCtx.stroke();
  }

  return {
    albedo: configureTexture(albedoCanvas, { repeatX: 2.5, repeatY: 2.5, isColor: true }),
    bump: configureTexture(bumpCanvas, { repeatX: 2.5, repeatY: 2.5, isColor: false }),
    cracks: configureTexture(crackCanvas, { repeatX: 2, repeatY: 2, isColor: true }),
  };
}

/**
 * Generates stratified underground soil cross-section canvas texture:
 * Topsoil (O/A dark humus), Subsoil (B clay-loam), Regolith (C sandy gravel), Bedrock (R stones).
 */
export function createSoilCrossSectionTexture() {
  const w = 1024;
  const h = 512;
  const rng = createRng(9817);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Bump map for cutaway wall
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Build wavy vertical boundaries between horizons
  const makeBoundary = (baseY, amp, freq) => {
    const arr = new Float32Array(w);
    const phase = rng() * Math.PI * 2;
    for (let x = 0; x < w; x++) {
      const t = x / w;
      arr[x] =
        baseY +
        Math.sin(t * Math.PI * 2 * freq + phase) * amp +
        Math.sin(t * Math.PI * 2 * (freq * 2.3) + 1.4) * (amp * 0.42);
    }
    return arr;
  };

  const b1 = makeBoundary(h * 0.24, 10, 2.0); // Topsoil -> Subsoil
  const b2 = makeBoundary(h * 0.56, 14, 1.5); // Subsoil -> Regolith/Sandy Loam
  const b3 = makeBoundary(h * 0.80, 12, 2.2); // Regolith -> Deep Gravel/Bedrock

  // Paint column by column with smooth organic gradient between strata
  for (let x = 0; x < w; x++) {
    const grad = ctx.createLinearGradient(x, 0, x, h);
    const s1 = clamp01(b1[x] / h);
    const s2 = clamp01(b2[x] / h);
    const s3 = clamp01(b3[x] / h);
    grad.addColorStop(0.0, '#4e3926'); // Rich dark humus topsoil
    grad.addColorStop(clamp01(s1 - 0.04), '#5c432c');
    grad.addColorStop(clamp01(s1 + 0.05), '#7f5737'); // Clay loam subsoil
    grad.addColorStop(clamp01(s2 - 0.04), '#8a603f');
    grad.addColorStop(clamp01(s2 + 0.06), '#9e7c58'); // Sandy regolith
    grad.addColorStop(clamp01(s3 - 0.04), '#997a5a');
    grad.addColorStop(clamp01(s3 + 0.05), '#736559'); // Gravelly parent bedrock
    grad.addColorStop(1.0, '#5a5047');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 1, h);
  }

  // Organic clumps & texture noise across horizons
  for (let i = 0; i < 11000; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const ix = Math.floor(clamp01(x / w) * (w - 1));
    const r = 1.0 + rng() * 3.8;

    if (y < b1[ix]) {
      ctx.fillStyle = rng() < 0.6 ? `rgba(42, 29, 18, ${0.22 + rng() * 0.28})` : `rgba(110, 82, 54, ${0.2 + rng() * 0.2})`;
    } else if (y < b2[ix]) {
      ctx.fillStyle = rng() < 0.55 ? `rgba(98, 62, 36, ${0.2 + rng() * 0.24})` : `rgba(162, 114, 72, ${0.18 + rng() * 0.22})`;
    } else if (y < b3[ix]) {
      ctx.fillStyle = rng() < 0.5 ? `rgba(130, 100, 72, ${0.2 + rng() * 0.24})` : `rgba(196, 170, 136, ${0.2 + rng() * 0.24})`;
    } else {
      ctx.fillStyle = rng() < 0.5 ? `rgba(74, 66, 58, ${0.28 + rng() * 0.3})` : `rgba(148, 136, 122, ${0.22 + rng() * 0.26})`;
    }
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.55 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const bv = Math.floor(70 + rng() * 140);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Scattered rounded pebbles in lower strata (C & R horizons)
  for (let i = 0; i < 360; i++) {
    const x = rng() * w;
    const ix = Math.floor(clamp01(x / w) * (w - 1));
    const minY = b2[ix] - 12;
    const y = minY + rng() * (h - minY - 6);
    const rx = 3 + rng() * (y > b3[ix] ? 13 : 6.5);
    const ry = rx * (0.5 + rng() * 0.4);
    const rot = (rng() - 0.5) * 0.9;
    const tone = Math.floor(110 + rng() * 68);
    ctx.fillStyle = `rgba(${tone + 10}, ${tone + 2}, ${tone - 8}, ${0.55 + rng() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 34, 26, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    bCtx.fillStyle = 'rgba(225,225,225,0.55)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Tiny embedded root hairs & dark organic humus filaments in topsoil
  ctx.lineWidth = 1;
  for (let i = 0; i < 240; i++) {
    let x = rng() * w;
    let y = rng() * (h * 0.25);
    ctx.strokeStyle = `rgba(176, 148, 108, ${0.18 + rng() * 0.22})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 12;
      y += 4 + rng() * 10;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const albedo = configureTexture(canvas, { repeatX: 1, repeatY: 1, isColor: true });
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  const bump = configureTexture(bumpCanvas, { repeatX: 1, repeatY: 1, isColor: false });
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  return { albedo, bump };
}

/**
 * Generates surrounding pasture grass terrain texture.
 */
export function createGrassGroundTextures() {
  const size = 512;
  const rng = createRng(6212);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#536b39';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft patches of olive/dry meadow variation
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 64;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng();
    if (tone < 0.45) {
      g.addColorStop(0, 'rgba(66, 92, 42, 0.25)');
      g.addColorStop(1, 'rgba(66, 92, 42, 0)');
    } else if (tone < 0.8) {
      g.addColorStop(0, 'rgba(112, 126, 58, 0.22)');
      g.addColorStop(1, 'rgba(112, 126, 58, 0)');
    } else {
      g.addColorStop(0, 'rgba(122, 108, 64, 0.16)');
      g.addColorStop(1, 'rgba(122, 108, 64, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blade strokes
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.4;
    const len = 3 + rng() * 8;
    const pick = rng();
    if (pick < 0.4) ctx.strokeStyle = 'rgba(54, 78, 32, 0.45)';
    else if (pick < 0.82) ctx.strokeStyle = 'rgba(92, 118, 52, 0.42)';
    else ctx.strokeStyle = 'rgba(140, 146, 78, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    const bv = Math.floor(100 + rng() * 110);
    bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  return {
    albedo: configureTexture(canvas, { repeatX: 16, repeatY: 16, isColor: true }),
    bump: configureTexture(bumpCanvas, { repeatX: 16, repeatY: 16, isColor: false }),
  };
}

/**
 * Generates weathered natural timber grain texture for raised bed framing, fence posts, and hardware board.
 */
export function createWoodTexture(baseHex = '#6e5034', darkHex = '#49331e') {
  const size = 512;
  const rng = createRng(baseHex.charCodeAt(1) * 997);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.05) * 0.5 + 0.5;
    ctx.fillStyle = darkHex;
    ctx.globalAlpha = 0.08 + wave * 0.14 + rng() * 0.08;
    ctx.fillRect(0, y, size, 1.8);
  }
  ctx.globalAlpha = 1;

  // Fine grain fibers
  for (let i = 0; i < 450; i++) {
    const y = rng() * size;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(42,28,14,0.22)' : 'rgba(182,148,108,0.16)';
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33,
      y + (rng() - 0.5) * 8,
      size * 0.66,
      y + (rng() - 0.5) * 8,
      size,
      y + (rng() - 0.5) * 4
    );
    ctx.stroke();
  }

  // One subtle wood knot
  const kx = size * (0.3 + rng() * 0.4);
  const ky = size * (0.3 + rng() * 0.4);
  const grad = ctx.createRadialGradient(kx, ky, 2, kx, ky, 28);
  grad.addColorStop(0, 'rgba(38,24,12,0.55)');
  grad.addColorStop(0.6, 'rgba(62,40,22,0.22)');
  grad.addColorStop(1, 'rgba(62,40,22,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(kx, ky, 32, 16, 0.1, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(canvas, { repeatX: 2, repeatY: 1, isColor: true });
}

/**
 * Generates realistic veined maize leaf PBR texture pair (albedo + longitudinal vein bump map).
 */
export function createMaizeLeafTexture() {
  const w = 512;
  const h = 1024;
  const rng = createRng(3109);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, w, h);

  // Subtle base-to-tip longitudinal maturity gradient + pale central midrib
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#3a6120');
  grad.addColorStop(0.28, '#4e7b2b');
  grad.addColorStop(0.45, '#5f8f34');
  grad.addColorStop(0.5, '#9dbc61'); // Pale crisp central midrib
  grad.addColorStop(0.55, '#5f8f34');
  grad.addColorStop(0.72, '#4e7b2b');
  grad.addColorStop(1.0, '#365b1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft tip-to-base sun exposure variation
  const lenGrad = ctx.createLinearGradient(0, 0, 0, h);
  lenGrad.addColorStop(0.0, 'rgba(34, 58, 18, 0.22)');
  lenGrad.addColorStop(0.55, 'rgba(130, 165, 68, 0.08)');
  lenGrad.addColorStop(1.0, 'rgba(155, 168, 72, 0.16)');
  ctx.fillStyle = lenGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp parallel longitudinal maize leaf veins (color + matching bump relief)
  for (let x = 0; x < w; x += 4) {
    const distMid = Math.abs(x - w * 0.5) / (w * 0.5);
    const isMid = distMid < 0.05;
    const isMajor = !isMid && x % 16 === 0;
    ctx.strokeStyle = isMid
      ? 'rgba(205, 224, 152, 0.58)'
      : isMajor
      ? 'rgba(132, 168, 72, 0.36)'
      : 'rgba(104, 140, 56, 0.18)';
    ctx.lineWidth = isMid ? 3.0 : isMajor ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();

    bCtx.strokeStyle = isMid ? '#f0f0f0' : isMajor ? '#bcbcbc' : '#969696';
    bCtx.lineWidth = isMid ? 4.0 : isMajor ? 2.0 : 1.0;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();
  }

  // Faint natural chlorophyll mottling flecks
  for (let i = 0; i < 420; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(156, 182, 92, 0.08)' : 'rgba(38, 62, 20, 0.09)';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rng() * 6, 8 + rng() * 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = configureTexture(canvas, { repeatX: 1, repeatY: 1, isColor: true });
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  const bump = configureTexture(bumpCanvas, { repeatX: 1, repeatY: 1, isColor: false });
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  // Return albedo texture directly if callers expect a Texture, and attach .bumpMap helper
  albedo.bump = bump;
  return albedo;
}

/**
 * Generates authentic PCB silkscreen textures for the ESP32 DevKit, Relay module,
 * Capacitive Soil Moisture Sensor v1.2, and DHT11 blue louvered face.
 */
export function createESP32Texture() {
  const w = 256;
  const h = 512;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = w;
  ctx.canvas.height = h;

  // Matte dark charcoal PCB
  ctx.fillStyle = '#1b1f23';
  ctx.fillRect(0, 0, w, h);

  // Copper traces
  ctx.strokeStyle = '#2d3740';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(28, 60 + i * 24);
    ctx.lineTo(70, 60 + i * 24);
    ctx.lineTo(86, 80 + i * 20);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w - 28, 60 + i * 24);
    ctx.lineTo(w - 70, 60 + i * 24);
    ctx.lineTo(w - 86, 80 + i * 20);
    ctx.stroke();
  }

  // PCB Gold header pads
  for (let i = 0; i < 15; i++) {
    const py = 54 + i * 27;
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(20, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 20, py, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#101214';
    ctx.beginPath();
    ctx.arc(20, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 20, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Silkscreen markings
  ctx.fillStyle = '#dfe5ea';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ESP32 DevKit V1', w / 2, 34);
  ctx.font = '12px monospace';
  ctx.fillText('ROOTSENSE NODE', w / 2, h - 54);
  ctx.fillStyle = '#9aa8b4';
  ctx.font = '10px monospace';
  ctx.fillText('EN   USB   BOOT', w / 2, h - 22);

  // PCB meander antenna graphic at top
  ctx.strokeStyle = '#caa24c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(76, 118);
  ctx.lineTo(76, 66);
  ctx.lineTo(100, 66);
  ctx.lineTo(100, 108);
  ctx.lineTo(124, 108);
  ctx.lineTo(124, 66);
  ctx.lineTo(148, 66);
  ctx.lineTo(148, 108);
  ctx.lineTo(174, 108);
  ctx.lineTo(174, 66);
  ctx.stroke();

  return configureTexture(ctx.canvas, { isColor: true });
}

export function createMoistureSensorTexture() {
  const w = 128;
  const h = 512;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = w;
  ctx.canvas.height = h;

  // Classic dark solder-mask black capacitive probe
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, w, h);

  // White edge border & depth line
  ctx.strokeStyle = '#e6e8ea';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 148, w - 16, h - 162);

  ctx.fillStyle = '#e6e8ea';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Capacitive', w / 2, 106);
  ctx.fillText('Soil v1.2', w / 2, 124);

  // Capacitive copper sense plates under dark mask
  ctx.fillStyle = '#25292d';
  ctx.fillRect(18, 174, w / 2 - 24, h - 208);
  ctx.fillRect(w / 2 + 6, 174, w / 2 - 24, h - 208);

  // Gold warning depth line
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(4, 160);
  ctx.lineTo(w - 4, 160);
  ctx.stroke();

  return configureTexture(ctx.canvas, { isColor: true });
}

export function createDHT11FaceTexture() {
  const size = 256;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = size;
  ctx.canvas.height = size;

  ctx.fillStyle = '#2a80b9';
  ctx.fillRect(0, 0, size, size);

  // Perforated louver grid
  ctx.fillStyle = '#163f5d';
  const pad = 28;
  const cols = 7;
  const rows = 8;
  const cellW = (size - pad * 2) / cols;
  const cellH = (size - pad * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(pad + c * cellW + 4, pad + r * cellH + 4, cellW - 8, cellH - 8);
    }
  }

  return configureTexture(ctx.canvas, { isColor: true });
}

/**
 * Generates an authentic 830-point solderless breadboard top surface texture
 * with red (+) and blue (-) power rails, center DIP groove, and socket hole grid.
 */
export function createBreadboardTexture() {
  const w = 1024;
  const h = 420;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = w;
  ctx.canvas.height = h;

  // Classic warm ivory ABS plastic
  ctx.fillStyle = '#ece9df';
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed border frame
  ctx.strokeStyle = '#d4d0c4';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Power rail stripes (Top & Bottom)
  ctx.fillStyle = '#c83e32';
  ctx.fillRect(36, 20, w - 72, 4);
  ctx.fillRect(36, h - 68, w - 72, 4);

  ctx.fillStyle = '#2d68b0';
  ctx.fillRect(36, 70, w - 72, 4);
  ctx.fillRect(36, h - 22, w - 72, 4);

  // Plus/Minus markings
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = '#c83e32';
  ctx.fillText('+', 16, 30);
  ctx.fillText('+', w - 28, 30);
  ctx.fillStyle = '#2d68b0';
  ctx.fillText('-', 16, 78);
  ctx.fillText('-', w - 28, 78);

  // Center DIP IC trench shadow
  ctx.fillStyle = '#d8d4c8';
  ctx.fillRect(28, h * 0.5 - 12, w - 56, 24);
  ctx.fillStyle = '#c7c2b6';
  ctx.fillRect(28, h * 0.5 - 3, w - 56, 6);

  // Terminal socket holes
  const drawHole = (x, y) => {
    ctx.fillStyle = '#32363a';
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = '#8b8f94';
    ctx.fillRect(x - 2, y - 2, 2, 2);
  };

  const cols = 42;
  const startX = 56;
  const stepX = (w - 112) / (cols - 1);

  for (let c = 0; c < cols; c++) {
    const x = startX + c * stepX;
    // Top power rails (grouped gaps)
    if (c % 6 !== 5) {
      drawHole(x, 38);
      drawHole(x, 58);
      drawHole(x, h - 54);
      drawHole(x, h - 34);
    }
    // Main terminal rows (5 above trench, 5 below)
    for (let r = 0; r < 5; r++) {
      drawHole(x, 102 + r * 18);
      drawHole(x, h * 0.5 + 28 + r * 18);
    }
  }

  return configureTexture(ctx.canvas, { isColor: true });
}

/**
 * Generates switching 5V/2A DC Power Supply faceplate texture.
 */
export function createPSUTexture() {
  const w = 512;
  const h = 256;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = w;
  ctx.canvas.height = h;

  ctx.fillStyle = '#25292d';
  ctx.fillRect(0, 0, w, h);

  // Metallic cooling slots
  ctx.fillStyle = '#121518';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(42 + i * 28, 36, 14, 118);
  }

  // Crisp industrial specification sticker
  ctx.fillStyle = '#ece9de';
  ctx.fillRect(280, 32, 200, 128);
  ctx.fillStyle = '#1f2326';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('5V DC · 2A', 300, 74);
  ctx.font = '18px monospace';
  ctx.fillText('REGULATED PSU', 300, 106);
  ctx.fillStyle = '#b84b36';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('+5V  GND  IN', 300, 138);

  // Terminal labels
  ctx.fillStyle = '#c5cbd1';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('AC IN', 54, 212);
  ctx.fillText('DC OUT +5V / GND', 284, 212);

  return configureTexture(ctx.canvas, { isColor: true });
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
