import * as THREE from 'three';
import { LAYOUT } from './constants.js';
import { createMaizeLeafTexture } from '../textures/procedural.js';

function createRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates an arching, tapered, V-folded maize leaf blade with subtle margin waviness.
 * Rooted at (0, 0, 0) extending outward along +Z.
 */
function createMaizeLeafGeometry(length = 0.96, maxWidth = 0.145, arch = 0.36) {
  const segL = 14;
  const segW = 4;
  const geo = new THREE.PlaneGeometry(maxWidth, length, segW, segL);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length * 0.5);

  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const t = THREE.MathUtils.clamp(z / length, 0, 1);

    const widthProfile = Math.sin(Math.pow(t, 0.7) * Math.PI);
    const nx = x * (0.26 + 0.92 * widthProfile);

    // Classic arching maize blade curve
    const archY = Math.sin(t * Math.PI * 0.9) * arch - t * t * (arch * 0.88);
    // V-folded stiff midrib channel
    const edgeFrac = Math.abs(nx / (maxWidth * 0.5 + 0.001));
    const midribFold = edgeFrac * 0.025 * (1 - t * 0.45);
    // Realistic undulating leaf margin wave
    const marginWave = Math.sin(t * Math.PI * 6.0) * 0.011 * edgeFrac;

    p.setXYZ(i, nx, archY + midribFold + marginWave, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single-crop Maize (Zea mays) field digital twin:
 * - 21 detailed maize plants (3 rows × 7 columns) with realistic growth-stage diversity:
 *     * Vegetative stage (V6–V8): shorter, lush upright bright-green blades
 *     * Tasseling stage (VT): tall full stalks with branching apical panicles
 *     * Reproductive stage (R1–R2): mature stalks with husk-wrapped ears & trailing silk
 * - Above-ground brace/prop roots gripping the soil ridges from the lower stalk nodes
 * - Full multi-tier underground maize root architecture directly beneath EVERY plant:
 *     1. Thick crown / nodal anchor roots
 *     2. Primary seminal & descending nodal roots
 *     3. Secondary branching lateral roots
 *     4. Fine tertiary rootlets penetrating deeper horizons
 * - Smooth water-stress animations (drooping + inward leaf rolling + yellowing) & recovery
 * - Exported exact root curves for animated upward water absorption streams
 */
export function buildCropsAndRoots(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const rng = createRng(9127);
  const maizeLeafTex = createMaizeLeafTexture();

  // Foliage PBR materials with longitudinal vein bump relief & realistic waxy cuticle
  const leafHealthyColor = new THREE.Color(0xffffff);
  const leafStressedColor = new THREE.Color(0xcab460);
  const maizeLeafMat = new THREE.MeshPhysicalMaterial({
    map: maizeLeafTex,
    bumpMap: maizeLeafTex.bump || null,
    bumpScale: 0.016,
    color: leafHealthyColor.clone(),
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    side: THREE.DoubleSide,
  });

  const youngLeafMat = new THREE.MeshPhysicalMaterial({
    map: maizeLeafTex,
    bumpMap: maizeLeafTex.bump || null,
    bumpScale: 0.014,
    color: new THREE.Color(0xdcf5c6),
    roughness: 0.54,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.46,
    side: THREE.DoubleSide,
  });

  // Third slightly deeper chlorophyll mature maize variant for organic canopy depth
  const matureLeafMat = new THREE.MeshPhysicalMaterial({
    map: maizeLeafTex,
    bumpMap: maizeLeafTex.bump || null,
    bumpScale: 0.018,
    color: new THREE.Color(0xe6f2dc),
    roughness: 0.60,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.52,
    side: THREE.DoubleSide,
  });

  const stalkHealthyColor = new THREE.Color(0x5d8534);
  const stalkStressedColor = new THREE.Color(0x9b9250);
  const maizeStalkMat = new THREE.MeshStandardMaterial({
    color: stalkHealthyColor.clone(),
    roughness: 0.76,
  });

  const braceRootMat = new THREE.MeshStandardMaterial({
    color: 0x86744c,
    roughness: 0.85,
  });
  const tasselMat = new THREE.MeshStandardMaterial({
    color: 0xbe9e54,
    roughness: 0.88,
  });
  const huskMat = new THREE.MeshStandardMaterial({
    color: 0x70963d,
    roughness: 0.70,
  });
  const silkMat = new THREE.MeshStandardMaterial({
    color: 0xc9a56d,
    roughness: 0.92,
  });

  // Underground maize root materials (natural cream/tan hierarchy)
  const rootDryColor = new THREE.Color(0xbca480);
  const rootWetColor = new THREE.Color(0xdcd0b6);
  const primaryRootMat = new THREE.MeshStandardMaterial({
    color: rootWetColor.clone(),
    roughness: 0.80,
    emissive: new THREE.Color(0x000000),
  });
  const fineRootMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc5,
    roughness: 0.86,
    emissive: new THREE.Color(0x000000),
  });

  // Subtle muted amber Stage 3 crop stress highlight rings at stalk bases (no neon)
  const stressRingMat = new THREE.MeshBasicMaterial({
    color: 0xd48a2b,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stressRingGeo = new THREE.RingGeometry(0.28, 0.36, 28);
  stressRingGeo.rotateX(-Math.PI / 2);

  // Reusable curved maize leaf geometries
  const leafGeoLg = createMaizeLeafGeometry(0.98, 0.15, 0.36);
  const leafGeoMd = createMaizeLeafGeometry(0.78, 0.13, 0.30);
  const leafGeoSm = createMaizeLeafGeometry(0.58, 0.105, 0.24);

  const maizePlants = [];
  const rootAbsorptionCurves = [];

  // Natural mix of maize growth stages across the 3x7 field
  // 0 = Vegetative (younger), 1 = Tasseling (mid-tall), 2 = Reproductive with full ears (mature)
  const stagePattern = [
    [2, 1, 2, 0, 2, 1, 2],
    [1, 2, 1, 2, 1, 2, 0],
    [2, 2, 0, 2, 2, 1, 2], // Front row prominently showcases all 3 growth stages!
  ];

  LAYOUT.MAIZE_ROWS_Z.forEach((rz, rowIdx) => {
    LAYOUT.MAIZE_COLS_X.forEach((cx, colIdx) => {
      const growthStage = stagePattern[rowIdx][colIdx];
      const px = cx + (rng() - 0.5) * 0.10;
      const pz = rz + (rng() - 0.5) * 0.08;

      const baseHeight = growthStage === 0 ? 1.32 : growthStage === 1 ? 1.88 : 2.28;
      const height = baseHeight + (rng() - 0.5) * 0.24;
      const baseTiltX = (rng() - 0.5) * 0.055;
      const baseTiltZ = (rng() - 0.5) * 0.055;
      const phase = rng() * Math.PI * 2;

      const pGroup = new THREE.Group();
      pGroup.position.set(px, LAYOUT.TOP_Y + 0.05, pz);
      group.add(pGroup);

      const stalkGroup = new THREE.Group();
      stalkGroup.rotation.set(baseTiltX, rng() * Math.PI * 2, baseTiltZ);
      pGroup.add(stalkGroup);

      // Segmented tapering maize stalk with prominent node collars & leaf sheaths
      const segs = growthStage === 0 ? 5 : 7;
      const segH = height / segs;
      const stalkRadius = growthStage === 0 ? 0.036 : 0.046;
      for (let s = 0; s < segs; s++) {
        const rBot = stalkRadius * (1 - s * 0.075);
        const rTop = stalkRadius * (1 - (s + 1) * 0.075);
        const internode = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop, rBot, segH, 10),
          maizeStalkMat
        );
        internode.position.y = s * segH + segH * 0.5;
        internode.castShadow = true;
        internode.receiveShadow = true;
        stalkGroup.add(internode);

        // Raised swollen node ring
        const node = new THREE.Mesh(
          new THREE.CylinderGeometry(rBot * 1.18, rBot * 1.15, 0.028, 10),
          maizeStalkMat
        );
        node.position.y = s * segH;
        stalkGroup.add(node);
      }

      // Authentic above-ground brace/prop roots arching from bottom node into soil ridge
      const braceCount = growthStage === 0 ? 4 : 6;
      for (let br = 0; br < braceCount; br++) {
        const a = (br / braceCount) * Math.PI * 2 + rng() * 0.3;
        const braceCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a) * stalkRadius * 0.85, 0.19, Math.sin(a) * stalkRadius * 0.85),
          new THREE.Vector3(Math.cos(a) * 0.10, 0.09, Math.sin(a) * 0.10),
          new THREE.Vector3(Math.cos(a) * 0.16, -0.06, Math.sin(a) * 0.16),
        ]);
        const brace = new THREE.Mesh(
          new THREE.TubeGeometry(braceCurve, 6, 0.011, 5, false),
          braceRootMat
        );
        brace.castShadow = true;
        stalkGroup.add(brace);
      }

      // Spiral arching maize leaves
      const leaves = [];
      const leafCount = growthStage === 0 ? 8 : growthStage === 1 ? 10 : 12;
      const matForLeaf =
        growthStage === 0 ? youngLeafMat : (rowIdx + colIdx) % 2 === 0 ? matureLeafMat : maizeLeafMat;
      for (let l = 0; l < leafCount; l++) {
        const frac = 0.14 + (l / leafCount) * 0.80;
        const ly = frac * height;
        // Maize alternates nearly opposite sides (~170-185 deg + slight spiral twist)
        const yaw = l * 2.88 + (rng() - 0.5) * 0.38;
        const pivot = new THREE.Group();
        pivot.position.y = ly;
        pivot.rotation.y = yaw;
        const basePitch = -0.34 + frac * 0.14 + (rng() - 0.5) * 0.10;
        pivot.rotation.x = basePitch;

        const geo = frac > 0.74 || frac < 0.22 ? leafGeoSm : growthStage === 0 ? leafGeoMd : leafGeoLg;
        const leafMesh = new THREE.Mesh(geo, matForLeaf);
        const lScale = (growthStage === 0 ? 0.76 : 0.88) + rng() * 0.28;
        leafMesh.scale.set(lScale, 1, lScale);
        leafMesh.castShadow = true;
        leafMesh.receiveShadow = true;
        pivot.add(leafMesh);

        stalkGroup.add(pivot);
        leaves.push({ pivot, basePitch, baseScaleX: lScale });
      }

      // Ears (cobs with overlapping husk tips & golden silk) for mid/mature stages
      if (growthStage >= 1) {
        const earCount = growthStage === 2 ? 2 : 1;
        for (let e = 0; e < earCount; e++) {
          const earY = height * (0.44 + e * 0.12 + rng() * 0.05);
          const earPivot = new THREE.Group();
          earPivot.position.set(0, earY, 0);
          earPivot.rotation.y = e * 2.6 + rng() * 0.6;
          earPivot.rotation.z = -0.46;

          const earSize = growthStage === 2 ? 1.0 : 0.72;
          const cob = new THREE.Mesh(
            new THREE.CylinderGeometry(0.036 * earSize, 0.058 * earSize, 0.30 * earSize, 10),
            huskMat
          );
          cob.position.y = 0.14 * earSize;
          cob.castShadow = true;
          earPivot.add(cob);

          // Delicate golden-brown silk tuft emerging from husk tip
          for (let sk = 0; sk < 3; sk++) {
            const silk = new THREE.Mesh(
              new THREE.ConeGeometry(0.018 * earSize, 0.12 * earSize, 6),
              silkMat
            );
            silk.position.set((sk - 1) * 0.012, 0.30 * earSize, 0);
            silk.rotation.z = 0.18 + (sk - 1) * 0.22;
            earPivot.add(silk);
          }
          stalkGroup.add(earPivot);
        }
      }

      // Multi-branch apical maize tassel (for tasseling & mature stages)
      if (growthStage >= 1) {
        const tasselGroup = new THREE.Group();
        tasselGroup.position.y = height;
        const mainSpike = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.019, 0.36, 6),
          tasselMat
        );
        mainSpike.position.y = 0.17;
        tasselGroup.add(mainSpike);
        const branchTotal = growthStage === 2 ? 6 : 4;
        for (let t = 0; t < branchTotal; t++) {
          const sp = new THREE.Mesh(
            new THREE.CylinderGeometry(0.005, 0.012, 0.24, 5),
            tasselMat
          );
          const a = (t / branchTotal) * Math.PI * 2 + rng() * 0.4;
          sp.position.set(Math.cos(a) * 0.065, 0.13, Math.sin(a) * 0.065);
          sp.rotation.set(Math.sin(a) * 0.58, 0, -Math.cos(a) * 0.58);
          tasselGroup.add(sp);
        }
        stalkGroup.add(tasselGroup);
      }

      // Subtle Stage 3 stress highlight ring at stalk collar
      const ring = new THREE.Mesh(stressRingGeo, stressRingMat);
      ring.position.y = 0.065;
      pGroup.add(ring);

      // --- Rich Multi-Tier Underground Maize Root Architecture ---
      // Deeper & fuller for mature plants, younger shallower fibrous tufts for V6 vegetative plants
      const rootDepthScale = growthStage === 0 ? 0.68 : growthStage === 1 ? 0.92 : 1.08;
      const frontRowBoost = rowIdx === 2 ? 1.0 : rowIdx === 1 ? 0.85 : 0.65;
      const primaryCount = Math.round((rowIdx === 2 ? 12 : rowIdx === 1 ? 8 : 6) * (0.75 + rootDepthScale * 0.25));

      for (let r = 0; r < primaryCount; r++) {
        // Fan roots naturally beneath the stalk while favoring slight visibility near cutaway wall
        const ang = (r / primaryCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        const spread = (0.28 + rng() * 0.52) * rootDepthScale;
        const maxDepth = Math.min(2.38, (1.05 + rng() * 1.15) * rootDepthScale);

        const clampZ = (zVal) => THREE.MathUtils.clamp(zVal, LAYOUT.BACK_Z + 0.18, LAYOUT.FRONT_Z - 0.07);
        const clampX = (xVal) => THREE.MathUtils.clamp(xVal, LAYOUT.FIELD_X_MIN + 0.15, LAYOUT.FIELD_X_MAX - 0.15);

        // Tier 1: Primary descending seminal/nodal root
        const pPts = [
          new THREE.Vector3(px, -0.02, pz),
          new THREE.Vector3(
            clampX(px + Math.cos(ang) * spread * 0.35),
            -maxDepth * 0.20,
            clampZ(pz + Math.sin(ang) * spread * 0.30)
          ),
          new THREE.Vector3(
            clampX(px + Math.cos(ang + (rng() - 0.5) * 0.45) * spread * 0.78),
            -maxDepth * 0.58,
            clampZ(pz + Math.sin(ang) * spread * 0.55)
          ),
          new THREE.Vector3(
            clampX(px + Math.cos(ang + (rng() - 0.5) * 0.75) * spread * 1.05),
            -maxDepth,
            clampZ(pz + Math.sin(ang) * spread * 0.68)
          ),
        ];
        const pCurve = new THREE.CatmullRomCurve3(pPts);
        const pRad = r % 3 === 0 ? 0.022 : 0.013;
        const pMesh = new THREE.Mesh(
          new THREE.TubeGeometry(pCurve, 12, pRad, 5, false),
          primaryRootMat
        );
        group.add(pMesh);

        // Register visible front/mid-row root curves for upward water absorption particles
        if (rowIdx >= 1 && r % 2 === 0) {
          rootAbsorptionCurves.push(pCurve);
        }

        // Tier 2: Secondary lateral branches off primary root
        const secBranches = rowIdx === 2 ? 2 : 1;
        for (let s = 0; s < secBranches; s++) {
          if (rng() > frontRowBoost + 0.2) continue;
          const st = 0.26 + s * 0.34 + rng() * 0.15;
          const bStart = pCurve.getPoint(Math.min(0.85, st));
          const bAng = ang + (rng() > 0.5 ? 0.85 : -0.85) + (rng() - 0.5) * 0.35;
          const bReach = 0.18 + rng() * 0.24;
          const bPts = [
            bStart,
            new THREE.Vector3(
              clampX(bStart.x + Math.cos(bAng) * bReach * 0.55),
              Math.max(LAYOUT.BOTTOM_Y + 0.18, bStart.y - 0.16 - rng() * 0.12),
              clampZ(bStart.z + Math.sin(bAng) * bReach * 0.45)
            ),
            new THREE.Vector3(
              clampX(bStart.x + Math.cos(bAng) * bReach),
              Math.max(LAYOUT.BOTTOM_Y + 0.12, bStart.y - 0.34 - rng() * 0.22),
              clampZ(bStart.z + Math.sin(bAng) * bReach * 0.6)
            ),
          ];
          const bCurve = new THREE.CatmullRomCurve3(bPts);
          const bMesh = new THREE.Mesh(
            new THREE.TubeGeometry(bCurve, 7, 0.0075, 4, false),
            fineRootMat
          );
          group.add(bMesh);

          if (rowIdx === 2 && s === 0 && r % 2 === 0) {
            rootAbsorptionCurves.push(bCurve);
          }

          // Tier 3: Fine delicate tertiary branching rootlets (front cutaway highlight)
          if (rowIdx === 2 && r % 2 === 0) {
            const tStart = bCurve.getPoint(0.55 + rng() * 0.2);
            const tAng = bAng + (rng() - 0.5) * 1.4;
            const tCurve = new THREE.CatmullRomCurve3([
              tStart,
              new THREE.Vector3(
                clampX(tStart.x + Math.cos(tAng) * 0.11),
                Math.max(LAYOUT.BOTTOM_Y + 0.1, tStart.y - 0.14 - rng() * 0.1),
                clampZ(tStart.z + Math.sin(tAng) * 0.09)
              ),
            ]);
            const tMesh = new THREE.Mesh(
              new THREE.TubeGeometry(tCurve, 4, 0.004, 4, false),
              fineRootMat
            );
            group.add(tMesh);
          }
        }
      }

      maizePlants.push({
        stalkGroup,
        baseTiltX,
        baseTiltZ,
        leaves,
        phase,
        colIdx,
      });
    });
  });

  // Reusable temporary colors for natural maize leaf stress shifts
  const youngHealthyColor = new THREE.Color(0xdcf5c6);
  const youngStressedColor = new THREE.Color(0xcab96a);
  const matureHealthyColor = new THREE.Color(0xe6f2dc);
  const matureStressedColor = new THREE.Color(0xc2ac56);

  function update(time, simState) {
    const w = THREE.MathUtils.clamp(simState.wiltLevel, 0, 1);
    const windStrength = simState.rainfallOn ? 0.088 : 0.032;

    // Realistic progressive yellowing & chlorophyll loss under water stress
    maizeLeafMat.color.lerpColors(leafHealthyColor, leafStressedColor, w * 0.88);
    youngLeafMat.color.lerpColors(youngHealthyColor, youngStressedColor, w * 0.85);
    matureLeafMat.color.lerpColors(matureHealthyColor, matureStressedColor, w * 0.88);
    maizeStalkMat.color.lerpColors(stalkHealthyColor, stalkStressedColor, w * 0.65);

    // Animate maize canopy droop, inward leaf rolling, and subtle stalk slump
    for (let i = 0; i < maizePlants.length; i++) {
      const mp = maizePlants[i];
      const sway = Math.sin(time * 1.4 + mp.phase + mp.colIdx * 0.35) * windStrength;
      mp.stalkGroup.rotation.x = mp.baseTiltX + w * 0.085 + sway * 0.38;
      mp.stalkGroup.rotation.z = mp.baseTiltZ + sway;

      for (let j = 0; j < mp.leaves.length; j++) {
        const lf = mp.leaves[j];
        // Leaves bend sharply downward when moisture is deficient
        const droop = w * 0.72 + Math.sin(time * 2.0 + mp.phase + j * 0.65) * (windStrength * 0.62);
        lf.pivot.rotation.x = lf.basePitch + droop;
        // Authentic maize leaf rolling (narrowing width laterally during drought)
        lf.pivot.children[0].scale.x = lf.baseScaleX * (1 - w * 0.34);
      }
    }

    // Root hydration color & gentle cool water uptake sheen during irrigation/recovery
    const mWet = THREE.MathUtils.clamp(simState.moisture / 100, 0, 1);
    primaryRootMat.color.lerpColors(rootDryColor, rootWetColor, mWet);
    fineRootMat.color.lerpColors(new THREE.Color(0xc2ab88), new THREE.Color(0xeae0ca), mWet);
    const sheenPulse = (0.5 + 0.5 * Math.sin(time * 3.8)) * simState.absorptionRate;
    const sheenAmt = (simState.undergroundView ? 0.24 : 0.08) * sheenPulse;
    primaryRootMat.emissive.setRGB(sheenAmt * 0.26, sheenAmt * 0.74, sheenAmt * 0.92);
    fineRootMat.emissive.setRGB(sheenAmt * 0.30, sheenAmt * 0.78, sheenAmt * 0.95);

    // Subtle Stage 3 stress warning rings beneath maize stalks
    const stressTarget = simState.stressAlert ? 0.38 + 0.24 * (0.5 + 0.5 * Math.sin(time * 3.2)) : 0.0;
    stressRingMat.opacity = THREE.MathUtils.lerp(stressRingMat.opacity, stressTarget, 0.1);
  }

  return { group, rootAbsorptionCurves, update };
}
