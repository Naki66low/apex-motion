import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class PartViewer3D {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 380;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    this.camera.position.set(1.9, 1.05, 2.85);

    const isMobile = window.innerWidth < 768;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.75;
    pmremGenerator.dispose();

    // Lighting Rig
    this.hemi = new THREE.HemisphereLight(0xf5f7f2, 0x161816, 1.15);
    this.scene.add(this.hemi);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    this.keyLight.position.set(4.5, 6.5, 5);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x9fb4c7, 0.9);
    this.fillLight.position.set(-5, 1.5, 4);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xd6ff3f, 1.6);
    this.rimLight.position.set(-3.2, 3.2, -5.2);
    this.scene.add(this.rimLight);

    // Stage Grid, Precision Outer Ring & Reflective Floor
    this.grid = new THREE.PolarGridHelper(1.72, 16, 8, 64, 0x353935, 0x242724);
    this.grid.position.y = -0.96;
    this.scene.add(this.grid);

    const ringGeo = new THREE.RingGeometry(1.70, 1.73, 72);
    this.stageRingMat = new THREE.MeshBasicMaterial({ color: 0xd6ff3f, side: THREE.DoubleSide, transparent: true, opacity: 0.42 });
    this.stageRing = new THREE.Mesh(ringGeo, this.stageRingMat);
    this.stageRing.rotation.x = -Math.PI / 2;
    this.stageRing.position.y = -0.955;
    this.scene.add(this.stageRing);

    const floorGeo = new THREE.CircleGeometry(1.72, 64);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x121312,
      metalness: 0.82,
      roughness: 0.22,
      transparent: true,
      opacity: 0.55
    });
    this.floor = new THREE.Mesh(floorGeo, this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.97;
    this.scene.add(this.floor);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.65;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 6.5;

    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(draco);

    this.currentObject = null;
    this.explodableParts = [];
    this.isExploded = false;
    this.explodeProgress = 0;
    this.isWireframe = false;
    this.envMode = 'garage';
    this.accentHex = '#d6ff3f';
    this.camAnim = null;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this.animate();
  }

  setAccentColor(hexString) {
    this.accentHex = hexString;
    if (this.rimLight) this.rimLight.color.set(hexString);
    if (this.stageRingMat) this.stageRingMat.color.set(hexString);
    if (this.currentObject) {
      this.currentObject.traverse(child => {
        if (child.isMesh && child.userData.isAccentMat && child.material) {
          child.material.color.set(hexString);
          if (child.material.emissive) child.material.emissive.set(hexString);
        }
      });
    }
  }

  setEnvironment(mode) {
    this.envMode = mode;
    if (mode === 'studio') {
      this.scene.environmentIntensity = 1.05;
      this.hemi.color.set(0xffffff);
      this.hemi.groundColor.set(0x3a3d3a);
      this.hemi.intensity = 1.75;
      this.keyLight.color.set(0xffffff);
      this.keyLight.intensity = 2.8;
      this.fillLight.color.set(0xdde8f5);
      this.fillLight.intensity = 1.35;
      this.rimLight.color.set(this.accentHex);
      this.rimLight.intensity = 1.25;
      this.renderer.toneMappingExposure = 1.28;
      this.floorMat.color.set(0x282b28);
      this.floorMat.opacity = 0.68;
    } else if (mode === 'night') {
      this.scene.environmentIntensity = 0.42;
      this.hemi.color.set(0x38bdf8);
      this.hemi.groundColor.set(0x090a0c);
      this.hemi.intensity = 0.75;
      this.keyLight.color.set(0x93c5fd);
      this.keyLight.intensity = 1.45;
      this.fillLight.color.set(0xff6b35);
      this.fillLight.intensity = 1.05;
      this.rimLight.color.set(this.accentHex);
      this.rimLight.intensity = 2.75;
      this.renderer.toneMappingExposure = 1.08;
      this.floorMat.color.set(0x0b0d10);
      this.floorMat.opacity = 0.78;
    } else {
      this.scene.environmentIntensity = 0.75;
      this.hemi.color.set(0xf5f7f2);
      this.hemi.groundColor.set(0x161816);
      this.hemi.intensity = 1.15;
      this.keyLight.color.set(0xffffff);
      this.keyLight.intensity = 2.35;
      this.fillLight.color.set(0x9fb4c7);
      this.fillLight.intensity = 0.9;
      this.rimLight.color.set(this.accentHex);
      this.rimLight.intensity = 1.6;
      this.renderer.toneMappingExposure = 1.18;
      this.floorMat.color.set(0x121312);
      this.floorMat.opacity = 0.55;
    }
  }

  setExploded(flag) {
    this.isExploded = Boolean(flag);
  }

  setWireframe(flag) {
    this.isWireframe = Boolean(flag);
    if (!this.currentObject) return;
    this.currentObject.traverse(child => {
      if (child.isMesh && child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(m => { m.wireframe = this.isWireframe; });
        } else {
          child.material.wireframe = this.isWireframe;
        }
      }
    });
  }

  setCameraPreset(preset) {
    let targetPos;
    if (preset === 'front') {
      targetPos = new THREE.Vector3(0, 0.14, 3.35);
    } else if (preset === 'top') {
      targetPos = new THREE.Vector3(0, 3.3, 0.35);
    } else {
      targetPos = new THREE.Vector3(1.9, 1.05, 2.85);
    }
    this.camAnim = {
      toPos: targetPos,
      toTarget: new THREE.Vector3(0, 0, 0)
    };
  }

  clearModel() {
    if (this.currentObject) {
      this.scene.remove(this.currentObject);
      this.currentObject = null;
    }
    this.explodableParts = [];
    this.explodeProgress = 0;
  }

  _registerExplodable(mesh, offsetVec) {
    this.explodableParts.push({
      mesh,
      basePos: mesh.position.clone(),
      offset: new THREE.Vector3(...offsetVec)
    });
  }

  async loadPart(product) {
    this.clearModel();

    if (product.modelUrl) {
      try {
        const gltf = await this._loadGLB(product.modelUrl);
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        const center = box.getCenter(new THREE.Vector3());

        model.position.sub(center);
        model.scale.setScalar(2.25 / size);

        model.children.forEach((child, idx) => {
          const dir = idx % 2 === 0 ? 1 : -1;
          this._registerExplodable(child, [dir * 0.25, idx * 0.12, dir * 0.3]);
        });

        this.currentObject = model;
        this.scene.add(model);
        this.setWireframe(this.isWireframe);
        this.resetCamera();
        return { source: 'glb', url: product.modelUrl };
      } catch {
        // Fall through to precision procedural CAD assembly
      }
    }

    const procedural = this.buildProceduralPart(product);
    this.currentObject = procedural;
    this.scene.add(procedural);
    this.setWireframe(this.isWireframe);
    this.resetCamera();
    return { source: 'procedural' };
  }

  async _loadGLB(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('GLB not found');
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) throw new Error('SPA HTML fallback');
    const buffer = await res.arrayBuffer();
    return new Promise((resolve, reject) => {
      this.loader.parse(buffer, '', resolve, reject);
    });
  }

  resetCamera() {
    this.camAnim = null;
    this.camera.position.set(1.9, 1.05, 2.85);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  _createLatheWheelBarrel(material) {
    const pts = [
      new THREE.Vector2(0.84, -0.32),
      new THREE.Vector2(0.95, -0.32),
      new THREE.Vector2(0.98, -0.29),
      new THREE.Vector2(0.98, -0.24),
      new THREE.Vector2(0.91, -0.20),
      new THREE.Vector2(0.88, -0.04),
      new THREE.Vector2(0.88, 0.12),
      new THREE.Vector2(0.94, 0.18),
      new THREE.Vector2(0.98, 0.23),
      new THREE.Vector2(0.98, 0.30),
      new THREE.Vector2(0.95, 0.32),
      new THREE.Vector2(0.88, 0.32),
      new THREE.Vector2(0.85, 0.23),
      new THREE.Vector2(0.83, -0.23),
      new THREE.Vector2(0.84, -0.32)
    ];
    const geo = new THREE.LatheGeometry(pts, 72);
    geo.rotateX(Math.PI / 2);
    return new THREE.Mesh(geo, material);
  }

  _createBeveledExtrude(shape, depth, bevelSize, bevelThickness, material) {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize,
      bevelThickness,
      curveSegments: 28
    });
    geo.center();
    return new THREE.Mesh(geo, material);
  }

  _createSolidRing(rIn, rOut, thickness, radialSegs, material) {
    const pts = [
      new THREE.Vector2(rIn, -thickness / 2),
      new THREE.Vector2(rOut, -thickness / 2),
      new THREE.Vector2(rOut, thickness / 2),
      new THREE.Vector2(rIn, thickness / 2),
      new THREE.Vector2(rIn, -thickness / 2)
    ];
    const geo = new THREE.LatheGeometry(pts, radialSegs);
    geo.rotateX(Math.PI / 2);
    return new THREE.Mesh(geo, material);
  }

  // Procedural CanvasTexture for the CAN-Bus OLED telemetry screen (tachometer bar, speedo, boost, oil temp)
  _createOledGaugeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    // Deep OLED black background + subtle grid
    ctx.fillStyle = '#070908';
    ctx.fillRect(0, 0, 512, 320);

    ctx.strokeStyle = 'rgba(214, 255, 63, 0.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 320); ctx.stroke();
    }
    for (let y = 0; y < 320; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }

    // Top Sequential RPM Bar Graph (1k - 9k RPM)
    const segCount = 24;
    for (let i = 0; i < segCount; i++) {
      const sx = 24 + i * 19.5;
      const sh = 24 + Math.min(i, 16) * 1.6;
      const sy = 64 - sh;
      if (i < 14) ctx.fillStyle = '#d6ff3f';
      else if (i < 19) ctx.fillStyle = '#ff9f1c';
      else ctx.fillStyle = '#ff3b30';
      ctx.fillRect(sx, sy, 14, sh);
    }

    ctx.fillStyle = '#9aa19a';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('RPM x1000   1   2   3   4   5   6   7   8   9K', 24, 82);

    // Center Digital Speedometer + Gear Indicator
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 92px sans-serif';
    ctx.fillText('248', 30, 186);

    ctx.fillStyle = '#d6ff3f';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('KM/H', 208, 184);

    // Gear Box
    ctx.strokeStyle = '#d6ff3f';
    ctx.lineWidth = 3;
    ctx.strokeRect(365, 102, 114, 96);
    ctx.fillStyle = '#d6ff3f';
    ctx.font = 'bold 74px sans-serif';
    ctx.fillText('5', 402, 174);
    ctx.font = 'bold 12px monospace';
    ctx.fillText('GEAR', 406, 192);

    // Bottom Telemetry Strip (BOOST, OIL TEMP, AFR)
    const drawCell = (x, label, val, unit, color) => {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, 218, 148, 78);
      ctx.fillStyle = '#8b928b';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(label, x + 12, 238);
      ctx.fillStyle = color;
      ctx.font = 'bold 30px monospace';
      ctx.fillText(val, x + 12, 274);
      ctx.fillStyle = '#b5bbb5';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(unit, x + 104, 274);
    };

    drawCell(24, 'BOOST PRESS', '1.65', 'BAR', '#38bdf8');
    drawCell(182, 'OIL TEMP', '98', '°C', '#d6ff3f');
    drawCell(340, 'WIDEBAND', '11.8', 'AFR', '#ffb020');

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Procedural CanvasTexture for Semi-Slick Tire Sidewall Lettering & Tread
  _createTireSidewallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);

    ctx.save();
    ctx.translate(512, 512);

    // Subtle molded rubber sidewall ring & concentric bead/shoulder ribs
    ctx.strokeStyle = 'rgba(42, 45, 48, 0.85)';
    ctx.lineWidth = 5;
    [332, 356, 466].forEach(r => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Radial sidewall tread-shoulder hash marks
    ctx.strokeStyle = 'rgba(48, 52, 56, 0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 442, Math.sin(a) * 442);
      ctx.lineTo(Math.cos(a) * 464, Math.sin(a) * 464);
      ctx.stroke();
    }

    // Crisp curved sidewall lettering (correctly mapped to RingGeometry UVs)
    const drawArcText = (str, radius, startAngle, step, color, font = '900 36px sans-serif') => {
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < str.length; i++) {
        const a = startAngle + i * step;
        ctx.save();
        ctx.rotate(a);
        ctx.fillText(str[i], 0, -radius);
        ctx.restore();
      }
    };

    drawArcText('APEX//MOTION  GRIPFORCE R-SPEC', 404, -1.02, 0.072, '#f0f3f0');
    drawArcText('265/35ZR18  97Y  200TW  TRACK', 404, 1.38, 0.070, '#d6ff3f');
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  buildProceduralPart(product) {
    const group = new THREE.Group();

    const darkAnodized = new THREE.MeshPhysicalMaterial({
      color: 0x222522,
      metalness: 0.86,
      roughness: 0.26,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25
    });

    const billetSteel = new THREE.MeshPhysicalMaterial({
      color: 0xd8dcd6,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.4,
      clearcoatRoughness: 0.15
    });

    const bronzeForged = new THREE.MeshPhysicalMaterial({
      color: 0xc98849,
      metalness: 0.9,
      roughness: 0.22,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2
    });

    const gunmetalForged = new THREE.MeshPhysicalMaterial({
      color: 0x52575c,
      metalness: 0.92,
      roughness: 0.20,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18
    });

    const burntTitanium = new THREE.MeshPhysicalMaterial({
      color: 0x5a78c7,
      metalness: 0.94,
      roughness: 0.15,
      clearcoat: 0.75,
      clearcoatRoughness: 0.1,
      iridescence: 0.9,
      iridescenceIOR: 1.4
    });

    const clearcoatCarbon = new THREE.MeshPhysicalMaterial({
      color: 0x151715,
      metalness: 0.28,
      roughness: 0.24,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08
    });

    const alcantaraMat = new THREE.MeshStandardMaterial({
      color: 0x1b1c1b,
      metalness: 0.05,
      roughness: 0.88
    });

    const rubberTireMat = new THREE.MeshStandardMaterial({
      color: 0x171819,
      metalness: 0.06,
      roughness: 0.78
    });

    const clearLensMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.05,
      roughness: 0.08,
      transmission: 0.72,
      transparent: true,
      opacity: 0.55,
      ior: 1.48
    });

    const accentMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(this.accentHex),
      metalness: 0.45,
      roughness: 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color(this.accentHex),
      emissiveIntensity: 0.18
    });

    const subType = product.renderKey || '';

    // ------------------------------------------------------------------
    // 1. WHEELS, SEMI-SLICK TIRE, LUG NUTS & SPACERS
    // ------------------------------------------------------------------
    if (subType === 'tire') {
      // Smooth high-segment Lathe tire profile + non-overlapping sidewall lettering + semi-slick tread blocks
      const tirePts = [
        new THREE.Vector2(0.62, -0.34),
        new THREE.Vector2(0.76, -0.37),
        new THREE.Vector2(0.90, -0.36),
        new THREE.Vector2(0.96, -0.31),
        new THREE.Vector2(0.985, -0.22),
        new THREE.Vector2(0.985, 0.22),
        new THREE.Vector2(0.96, 0.31),
        new THREE.Vector2(0.90, 0.36),
        new THREE.Vector2(0.76, 0.37),
        new THREE.Vector2(0.62, 0.34),
        new THREE.Vector2(0.62, -0.34)
      ];
      const tireGeo = new THREE.LatheGeometry(tirePts, 96);
      tireGeo.rotateX(Math.PI / 2);
      const carcass = new THREE.Mesh(tireGeo, rubberTireMat);
      this._registerExplodable(carcass, [0, 0, -0.22]);

      // Sidewall branding plates positioned strictly outside the ±0.370 sidewall crown so they NEVER clip or overlap
      const sidewallTex = this._createTireSidewallTexture();
      const sidewallMat = new THREE.MeshStandardMaterial({
        map: sidewallTex,
        roughness: 0.68,
        metalness: 0.08,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const sideRingGeo = new THREE.RingGeometry(0.635, 0.925, 96);
      const sideF = new THREE.Mesh(sideRingGeo, sidewallMat);
      sideF.position.z = 0.376;

      const sideB = new THREE.Mesh(sideRingGeo, sidewallMat);
      sideB.rotation.y = Math.PI;
      sideB.position.z = -0.376;

      this._registerExplodable(sideF, [0, 0, 0.36]);
      this._registerExplodable(sideB, [0, 0, -0.46]);

      // 3 Circumferential Drainage Channels + 44 Asymmetric Semi-Slick Tread Blocks
      const treadGroup = new THREE.Group();
      [-0.14, 0, 0.14].forEach(zCh => {
        const channel = new THREE.Mesh(new THREE.TorusGeometry(0.986, 0.011, 10, 96), darkAnodized);
        channel.position.z = zCh;
        treadGroup.add(channel);
      });

      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        const blockL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.16), rubberTireMat);
        blockL.position.set(Math.cos(a) * 0.986, Math.sin(a) * 0.986, 0.22);
        blockL.rotation.z = a;
        blockL.rotation.y = 0.38;

        const blockR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.16), rubberTireMat);
        blockR.position.set(Math.cos(a + 0.06) * 0.986, Math.sin(a + 0.06) * 0.986, -0.22);
        blockR.rotation.z = a + 0.06;
        blockR.rotation.y = -0.38;
        treadGroup.add(blockL, blockR);
      }
      this._registerExplodable(treadGroup, [0, 0, 0.18]);

      const redStripe = new THREE.Mesh(new THREE.TorusGeometry(0.875, 0.0065, 12, 96), accentMat);
      redStripe.position.z = 0.379;
      redStripe.userData.isAccentMat = true;
      this._registerExplodable(redStripe, [0, 0, 0.48]);

      group.add(carcass, sideF, sideB, treadGroup, redStripe);

    } else if (subType === 'lugnuts') {
      const lugCluster = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const row = Math.floor(i / 5);
        const col = i % 5;
        const nut = new THREE.Group();
        const hexBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.36, 6), burntTitanium);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.072, 0.07, 24), billetSteel);
        collar.position.y = -0.21;
        const tipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.06, 24), accentMat);
        tipCap.position.y = 0.20;
        tipCap.userData.isAccentMat = true;
        nut.add(hexBody, collar, tipCap);
        nut.position.set((col - 2) * 0.34, 0, (row - 0.5) * 0.45);
        nut.rotation.x = 0.15;
        this._registerExplodable(nut, [(col - 2) * 0.1, 0.25 + row * 0.15, (row - 0.5) * 0.2]);
        lugCluster.add(nut);
      }
      group.add(lugCluster);

    } else if (subType === 'spacers') {
      const disc = this._createSolidRing(0.32, 0.78, 0.14, 64, billetSteel);
      this._registerExplodable(disc, [0, 0, -0.25]);

      const hubLip = this._createSolidRing(0.32, 0.37, 0.09, 64, accentMat);
      hubLip.position.z = 0.11;
      hubLip.userData.isAccentMat = true;
      this._registerExplodable(hubLip, [0, 0, 0.35]);

      const studsGroup = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 20), darkAnodized);
        stud.rotation.x = Math.PI / 2;
        stud.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.10);
        studsGroup.add(stud);
      }
      this._registerExplodable(studsGroup, [0, 0, 0.55]);
      group.add(disc, hubLip, studsGroup);

    } else if (product.cat === 'wheels') {
      if (subType === 'wheel_3pc') {
        // RS-3 Forged 3-Piece Modular Step-Lip Wheel (Inner Barrel + Mirror-Polished Stepped Outer Lip + Forged Mesh Face + 40 Titanium Hardware Bolts)
        const innerBarrelPts = [
          new THREE.Vector2(0.84, -0.34),
          new THREE.Vector2(0.96, -0.34),
          new THREE.Vector2(0.98, -0.30),
          new THREE.Vector2(0.98, -0.25),
          new THREE.Vector2(0.89, -0.20),
          new THREE.Vector2(0.85, 0.02),
          new THREE.Vector2(0.84, 0.10),
          new THREE.Vector2(0.84, -0.34)
        ];
        const innerBarrelGeo = new THREE.LatheGeometry(innerBarrelPts, 80);
        innerBarrelGeo.rotateX(Math.PI / 2);
        const innerBarrel = new THREE.Mesh(innerBarrelGeo, darkAnodized);
        this._registerExplodable(innerBarrel, [0, 0, -0.42]);

        // Mirror-Polished Multi-Step Outer Lip Barrel (LatheGeometry with distinct two-tier step-lip profile!)
        const stepLipPts = [
          new THREE.Vector2(0.835, 0.08),
          new THREE.Vector2(0.865, 0.10),
          new THREE.Vector2(0.865, 0.16), // mounting register flange
          new THREE.Vector2(0.915, 0.18), // inner step riser
          new THREE.Vector2(0.925, 0.25), // flat step shelf
          new THREE.Vector2(0.975, 0.28), // outer step riser
          new THREE.Vector2(0.985, 0.33), // outer bead lip
          new THREE.Vector2(0.955, 0.345),
          new THREE.Vector2(0.945, 0.30),
          new THREE.Vector2(0.895, 0.26),
          new THREE.Vector2(0.845, 0.17),
          new THREE.Vector2(0.835, 0.08)
        ];
        const stepLipGeo = new THREE.LatheGeometry(stepLipPts, 88);
        stepLipGeo.rotateX(Math.PI / 2);
        const stepLip = new THREE.Mesh(stepLipGeo, billetSteel);
        this._registerExplodable(stepLip, [0, 0, 0.62]);

        // 36 Perimeter 12-Point Titanium Assembly Bolts + Valve Stem
        const boltsGroup = new THREE.Group();
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const boltHead = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6), billetSteel);
          boltHead.rotation.x = Math.PI / 2;
          boltHead.position.set(Math.cos(a) * 0.855, Math.sin(a) * 0.855, 0.175);
          boltsGroup.add(boltHead);
        }
        // Angled racing valve stem on outer step shelf
        const valveStem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.065, 12), accentMat);
        valveStem.position.set(0.91, 0, 0.25);
        valveStem.rotation.z = -0.35;
        valveStem.userData.isAccentMat = true;
        boltsGroup.add(valveStem);
        this._registerExplodable(boltsGroup, [0, 0, 0.44]);

        // Forged 8-Y-Spoke Motorsport Cross-Mesh Center Face (Bronze/Gold)
        const faceGroup = new THREE.Group();
        const outerRegisterRing = new THREE.Mesh(new THREE.TorusGeometry(0.835, 0.022, 16, 72), bronzeForged);
        outerRegisterRing.position.z = 0.14;
        faceGroup.add(outerRegisterRing);

        const ySpokeShape = new THREE.Shape();
        ySpokeShape.moveTo(-0.036, 0);
        ySpokeShape.lineTo(-0.020, 0.34);
        ySpokeShape.lineTo(-0.085, 0.63);
        ySpokeShape.lineTo(-0.048, 0.64);
        ySpokeShape.lineTo(0, 0.42);
        ySpokeShape.lineTo(0.048, 0.64);
        ySpokeShape.lineTo(0.085, 0.63);
        ySpokeShape.lineTo(0.020, 0.34);
        ySpokeShape.lineTo(0.036, 0);
        ySpokeShape.closePath();

        const ySpokeGeo = new THREE.ExtrudeGeometry(ySpokeShape, {
          depth: 0.032,
          bevelEnabled: true,
          bevelSegments: 4,
          bevelSize: 0.008,
          bevelThickness: 0.010,
          curveSegments: 16
        });
        ySpokeGeo.translate(0, 0, -0.016);

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const spokeMesh = new THREE.Mesh(ySpokeGeo, bronzeForged);
          spokeMesh.rotation.z = ang;
          spokeMesh.position.set(Math.cos(ang + Math.PI / 2) * 0.19, Math.sin(ang + Math.PI / 2) * 0.19, 0.13);
          faceGroup.add(spokeMesh);
        }
        this._registerExplodable(faceGroup, [0, 0, 0.22]);

        // Machined Center Hub + Hex Center-Lock Nut + Accent Cap
        const hubGroup = new THREE.Group();
        const hubDish = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.11, 48), bronzeForged);
        hubDish.rotation.x = Math.PI / 2;
        hubDish.position.z = 0.11;
        hubGroup.add(hubDish);

        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          const lugPocket = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 16), darkAnodized);
          lugPocket.rotation.x = Math.PI / 2;
          lugPocket.position.set(Math.cos(a) * 0.155, Math.sin(a) * 0.155, 0.15);
          hubGroup.add(lugPocket);
        }
        this._registerExplodable(hubGroup, [0, 0, 0.36]);

        const hexCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.048, 6), billetSteel);
        hexCap.rotation.x = Math.PI / 2;
        hexCap.position.z = 0.175;
        const centerEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.052, 32), accentMat);
        centerEmblem.rotation.x = Math.PI / 2;
        centerEmblem.position.z = 0.178;
        centerEmblem.userData.isAccentMat = true;
        const capAssembly = new THREE.Group();
        capAssembly.add(hexCap, centerEmblem);
        this._registerExplodable(capAssembly, [0, 0, 0.84]);

        group.add(innerBarrel, stepLip, boltsGroup, faceGroup, hubGroup, capAssembly);

      } else {
        // Monoblock 1-Piece Forged Wheel (APEX-01 Split 5-Spoke / 10-Spoke Deep Concave)
        const wheelMat = subType === 'wheel_gunmetal' ? gunmetalForged : bronzeForged;
        const barrel = this._createLatheWheelBarrel(wheelMat);
        this._registerExplodable(barrel, [0, 0, -0.35]);

        const lipRing = new THREE.Mesh(new THREE.TorusGeometry(0.955, 0.026, 24, 72), wheelMat);
        lipRing.position.z = 0.275;
        this._registerExplodable(lipRing, [0, 0, 0.58]);

        const spokeCluster = new THREE.Group();
        const spokeLength = 0.67;
        const spokeShape = new THREE.Shape();
        spokeShape.moveTo(-0.044, 0);
        spokeShape.lineTo(-0.022, spokeLength);
        spokeShape.quadraticCurveTo(0, spokeLength + 0.022, 0.022, spokeLength);
        spokeShape.lineTo(0.044, 0);
        spokeShape.closePath();

        const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
          depth: 0.036,
          bevelEnabled: true,
          bevelSegments: 4,
          steps: 1,
          bevelSize: 0.010,
          bevelThickness: 0.012,
          curveSegments: 16
        });
        spokeGeo.translate(0, 0, -0.018);

        for (let i = 0; i < 5; i++) {
          const baseAngle = (i / 5) * Math.PI * 2;
          [-0.20, 0.20].forEach(spread => {
            const armPivot = new THREE.Group();
            armPivot.rotation.z = baseAngle + spread;
            const arm = new THREE.Mesh(spokeGeo, wheelMat);
            arm.position.set(0, 0.20, 0.11);
            arm.rotation.x = -0.165;
            armPivot.add(arm);
            spokeCluster.add(armPivot);
          });
        }
        this._registerExplodable(spokeCluster, [0, 0, 0.24]);

        const hubGroup = new THREE.Group();
        const hubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 48), darkAnodized);
        hubBody.rotation.x = Math.PI / 2;
        hubBody.position.z = 0.09;
        hubGroup.add(hubBody);

        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.07, 14), billetSteel);
          lug.rotation.x = Math.PI / 2;
          lug.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.165);
          hubGroup.add(lug);
        }
        this._registerExplodable(hubGroup, [0, 0, 0.45]);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.102, 0.055, 36), accentMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.z = 0.18;
        cap.userData.isAccentMat = true;
        this._registerExplodable(cap, [0, 0, 0.82]);

        group.add(barrel, lipRing, spokeCluster, hubGroup, cap);
      }

    // ------------------------------------------------------------------
    // 2. EXTERIOR AERO, CARBON HOOD, MIRROR CAPS & PORSCHE 911 HEADLIGHT
    // ------------------------------------------------------------------
    } else if (subType === 'splitter') {
      // Sculpted Dry-Carbon Front Bumper Lip with Canard Winglets, Undertray & Turnbuckle Tie-Rods
      const lipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.12, -0.12, -0.28),
        new THREE.Vector3(-0.92, -0.13, 0.14),
        new THREE.Vector3(-0.46, -0.14, 0.36),
        new THREE.Vector3(0, -0.14, 0.42),
        new THREE.Vector3(0.46, -0.14, 0.36),
        new THREE.Vector3(0.92, -0.13, 0.14),
        new THREE.Vector3(1.12, -0.12, -0.28)
      ]);
      const lipMain = new THREE.Mesh(new THREE.TubeGeometry(lipCurve, 64, 0.052, 16, false), clearcoatCarbon);
      lipMain.scale.set(1, 0.42, 1.8);
      this._registerExplodable(lipMain, [0, -0.18, 0.34]);

      const accentStrip = new THREE.Mesh(new THREE.TubeGeometry(lipCurve, 64, 0.014, 12, false), accentMat);
      accentStrip.position.set(0, -0.01, 0.065);
      accentStrip.userData.isAccentMat = true;
      this._registerExplodable(accentStrip, [0, -0.12, 0.54]);

      // Undertray aerodynamic belly pan
      const trayShape = new THREE.Shape();
      trayShape.moveTo(-1.05, -0.26);
      trayShape.quadraticCurveTo(0, 0.44, 1.05, -0.26);
      trayShape.lineTo(0.85, -0.45);
      trayShape.lineTo(-0.85, -0.45);
      trayShape.closePath();
      const tray = this._createBeveledExtrude(trayShape, 0.016, 0.005, 0.005, darkAnodized);
      tray.rotation.x = -Math.PI / 2;
      tray.position.set(0, -0.145, -0.02);
      this._registerExplodable(tray, [0, -0.34, -0.12]);

      // Side dive-plane endplate winglets
      const canardShape = new THREE.Shape();
      canardShape.moveTo(0, 0);
      canardShape.lineTo(0.32, 0);
      canardShape.lineTo(0.24, 0.18);
      canardShape.quadraticCurveTo(0.08, 0.16, 0, 0);
      const canardL = this._createBeveledExtrude(canardShape, 0.014, 0.004, 0.004, clearcoatCarbon);
      canardL.rotation.y = Math.PI / 2;
      canardL.position.set(-1.12, -0.04, -0.14);
      this._registerExplodable(canardL, [-0.36, 0.14, 0.2]);

      const canardR = canardL.clone();
      canardR.position.x = 1.12;
      this._registerExplodable(canardR, [0.36, 0.14, 0.2]);

      // CNC Billet Adjustable Tie-Rods with Clevis Joints
      const rodsGroup = new THREE.Group();
      [-0.44, 0.44].forEach(xPos => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 16), billetSteel);
        rod.position.set(xPos, 0.06, 0.25);
        rod.rotation.x = -0.36;
        const turnbuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.10, 6), accentMat);
        turnbuckle.position.set(xPos, 0.06, 0.25);
        turnbuckle.rotation.x = -0.36;
        turnbuckle.userData.isAccentMat = true;
        rodsGroup.add(rod, turnbuckle);
      });
      this._registerExplodable(rodsGroup, [0, 0.34, 0.26]);

      group.add(lipMain, accentStrip, tray, canardL, canardR, rodsGroup);

    } else if (subType === 'hood') {
      // Vented GTS Carbon Fiber Hood with Power Dome & Twin Heat-Extractor Louvers
      const hoodShell = new THREE.Group();
      const mainPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.032, 1.44), clearcoatCarbon);
      mainPanel.rotation.x = 0.08;
      hoodShell.add(mainPanel);

      // Sculpted center power-dome bulge
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 1.12), clearcoatCarbon);
      dome.position.set(0, 0.035, -0.04);
      dome.rotation.x = 0.08;
      hoodShell.add(dome);

      // Side fender crease ribs
      [-0.64, 0.64].forEach(xR => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 1.32), clearcoatCarbon);
        rib.position.set(xR, 0.018, 0);
        rib.rotation.x = 0.08;
        hoodShell.add(rib);
      });
      this._registerExplodable(hoodShell, [0, 0.12, 0]);

      // Twin Heat-Extractor Louver Vents + Accent Trim
      const ventsGroup = new THREE.Group();
      [-0.44, 0.44].forEach(xV => {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.46), darkAnodized);
        bezel.position.set(xV, 0.032, 0.14);
        bezel.rotation.x = 0.08;
        ventsGroup.add(bezel);
        for (let s = -2; s <= 2; s++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.036), accentMat);
          slat.position.set(xV, 0.044, 0.14 + s * 0.075);
          slat.rotation.x = 0.45;
          slat.userData.isAccentMat = true;
          ventsGroup.add(slat);
        }
      });
      this._registerExplodable(ventsGroup, [0, 0.42, 0.18]);

      // Aerocatch Flush Hood Pins
      const pinsGroup = new THREE.Group();
      [-0.58, 0.58].forEach(xP => {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.16), billetSteel);
        pin.position.set(xP, -0.01, 0.58);
        pin.rotation.x = 0.08;
        pinsGroup.add(pin);
      });
      this._registerExplodable(pinsGroup, [0, 0.28, 0.42]);

      group.add(hoodShell, ventsGroup, pinsGroup);

    } else if (subType === 'mirrors') {
      // M-Style Dry Carbon Mirror Cap Pair with Double-Sided Shell, Inner Backing Frame & Retaining Clips
      const doubleSidedCarbon = clearcoatCarbon.clone();
      doubleSidedCarbon.side = THREE.DoubleSide;

      const buildMirrorCap = (sideSign) => {
        const capG = new THREE.Group();

        // Outer aerodynamic carbon shell (double-sided so interior wall never culls)
        const shellGeo = new THREE.SphereGeometry(0.33, 40, 30, 0, Math.PI * 1.12, 0.14, Math.PI * 0.72);
        const shell = new THREE.Mesh(shellGeo, doubleSidedCarbon);
        shell.scale.set(1.26 * sideSign, 0.78, 0.92);
        capG.add(shell);

        // Inner molded ABS/carbon structural backing plate & perimeter rim lip
        const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.020, 16, 44), darkAnodized);
        innerRim.scale.set(1.22, 0.75, 1.0);
        innerRim.position.set(0.02 * sideSign, 0, -0.02);
        capG.add(innerRim);

        const innerBacking = new THREE.Mesh(new THREE.CircleGeometry(0.275, 40), darkAnodized);
        innerBacking.scale.set(1.20, 0.74, 1);
        innerBacking.rotation.y = Math.PI;
        innerBacking.position.set(0.02 * sideSign, 0, -0.022);
        capG.add(innerBacking);

        // Internal OEM snap-fit mounting tabs & reinforcement ribs
        [
          [-0.14, 0.08],
          [0.14, 0.08],
          [-0.12, -0.09],
          [0.12, -0.09]
        ].forEach(([cx, cy]) => {
          const clip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.055), billetSteel);
          clip.position.set(cx * sideSign, cy, -0.045);
          capG.add(clip);
        });

        // Signature M-Performance top aero horn winglet
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.35 * sideSign, -0.07, 0.05),
          new THREE.Vector3(-0.24 * sideSign, 0.19, 0.03),
          new THREE.Vector3(0.10 * sideSign, 0.25, -0.01)
        ]);
        const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 28, 0.028, 14, false), doubleSidedCarbon);
        capG.add(horn);

        // Integrated dynamic LED turn-signal light strip along leading edge
        const signalBlade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.018, 0.026), accentMat);
        signalBlade.position.set(0.04 * sideSign, -0.02, 0.285);
        signalBlade.rotation.y = 0.22 * sideSign;
        signalBlade.userData.isAccentMat = true;
        capG.add(signalBlade);

        return capG;
      };

      const leftCap = buildMirrorCap(-1);
      leftCap.position.set(-0.56, 0.04, 0);
      leftCap.rotation.y = 0.26;
      this._registerExplodable(leftCap, [-0.36, 0.14, 0.22]);

      const rightCap = buildMirrorCap(1);
      rightCap.position.set(0.56, 0.04, 0);
      rightCap.rotation.y = -0.26;
      this._registerExplodable(rightCap, [0.36, 0.14, 0.22]);

      group.add(leftCap, rightCap);

    } else if (subType === 'headlight') {
      // Porsche 911 (991/992) Style Oval PDLS+ Projector Headlamp with Hollow Pan/Bowl Reflector Housing
      const housingGroup = new THREE.Group();
      housingGroup.rotation.x = -0.26;

      // Hollow Rear Pan/Bowl Bucket (open front hemisphere via phiLength=Math.PI, double-sided so interior bowl is cleanly recessed!)
      const panMat = darkAnodized.clone();
      panMat.side = THREE.DoubleSide;
      const bowlGeo = new THREE.SphereGeometry(0.62, 56, 36, Math.PI, Math.PI, 0, Math.PI);
      const bowlMesh = new THREE.Mesh(bowlGeo, panMat);
      bowlMesh.scale.set(1.06, 0.85, 0.56);
      housingGroup.add(bowlMesh);

      // Rear aluminum heatsink fins & ballast module on the back of the pan
      const ballastBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.08), billetSteel);
      ballastBox.position.set(0, -0.06, -0.35);
      housingGroup.add(ballastBox);
      for (let f = -3; f <= 3; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.18, 0.05), billetSteel);
        fin.position.set(f * 0.038, -0.06, -0.39);
        housingGroup.add(fin);
      }

      // Chrome/Satin Outer Rim Lip Framing the Open Pan Edge
      const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.605, 0.024, 20, 64), billetSteel);
      outerBezel.scale.set(1.06, 0.85, 1.0);
      outerBezel.position.set(0, 0, 0.01);
      housingGroup.add(outerBezel);

      // Inner Stepped Satin Black Reflector Bezel Mask inside the Pan
      const innerMask = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.58, 56), darkAnodized);
      innerMask.scale.set(1.05, 0.84, 1.0);
      innerMask.position.set(0, 0, -0.06);
      housingGroup.add(innerMask);
      this._registerExplodable(housingGroup, [0, 0, -0.34]);

      // Central Bi-LED Main Projector Barrel, Convex Glass Lens & 4-Point Porsche Signature DRL Satellites (sitting cleanly in front of the hollow pan!)
      const opticsGroup = new THREE.Group();
      opticsGroup.rotation.x = -0.26;
      opticsGroup.position.set(0, 0, 0.02);

      const projectorBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.22, 40), billetSteel);
      projectorBarrel.rotation.x = Math.PI / 2;
      projectorBarrel.position.z = -0.04;

      const mainShroud = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.028, 20, 48), billetSteel);
      mainShroud.position.z = 0.06;

      const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.08, 32), darkAnodized);
      innerCore.rotation.x = Math.PI / 2;
      innerCore.position.z = 0.03;

      const mainLens = new THREE.Mesh(
        new THREE.SphereGeometry(0.185, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.48),
        clearLensMat
      );
      mainLens.rotation.x = Math.PI / 2;
      mainLens.position.z = 0.055;
      opticsGroup.add(projectorBarrel, mainShroud, innerCore, mainLens);

      // Iconic 4-Point PDLS+ LED DRL Capsules + Chrome Bezels
      [
        [-0.31, 0.17, 0.44],
        [0.31, 0.17, -0.44],
        [-0.29, -0.17, -0.44],
        [0.29, -0.17, 0.44]
      ].forEach(([px, py, rotZ]) => {
        const podHolder = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.072, 0.06), billetSteel);
        podHolder.position.set(px, py, 0.01);
        podHolder.rotation.z = rotZ;

        const podGlow = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.048, 0.04), accentMat);
        podGlow.position.set(px, py, 0.032);
        podGlow.rotation.z = rotZ;
        podGlow.userData.isAccentMat = true;
        opticsGroup.add(podHolder, podGlow);
      });
      this._registerExplodable(opticsGroup, [0, 0.06, 0.34]);

      // Clear Polycarbonate Aerodynamic Outer Dome Lens (front hemisphere phiLength=Math.PI)
      const coverDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.61, 56, 36, 0, Math.PI, 0, Math.PI),
        clearLensMat
      );
      coverDome.scale.set(1.06, 0.85, 0.42);
      coverDome.rotation.x = -0.26;
      coverDome.position.set(0, 0, 0.02);
      this._registerExplodable(coverDome, [0, 0.14, 0.72]);

      group.add(housingGroup, opticsGroup, coverDome);

    } else if (subType === 'diffuser') {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.026, 0.68), clearcoatCarbon);
      tray.rotation.x = -0.14;
      this._registerExplodable(tray, [0, -0.22, -0.2]);

      const finsGroup = new THREE.Group();
      [-0.68, -0.23, 0.23, 0.68].forEach(xPos => {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.66), clearcoatCarbon);
        fin.position.set(xPos, -0.10, 0);
        fin.rotation.x = -0.14;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.66), accentMat);
        trim.position.set(xPos, -0.21, 0);
        trim.rotation.x = -0.14;
        trim.userData.isAccentMat = true;
        finsGroup.add(fin, trim);
      });
      this._registerExplodable(finsGroup, [0, -0.45, 0.2]);
      group.add(tray, finsGroup);

    } else if (product.cat === 'exterior') {
      // High-Detail Dual-Element GT3 Swan-Neck Carbon Wing with Adjustable Flap, Vortex Strakes & CNC Billet Pylons
      const foilGroup = new THREE.Group();

      // Primary 3D-cambered carbon airfoil mainplane
      const foilShape = new THREE.Shape();
      foilShape.moveTo(-0.27, 0.015);
      foilShape.bezierCurveTo(-0.14, 0.068, 0.08, 0.048, 0.26, -0.015);
      foilShape.bezierCurveTo(0.08, -0.024, -0.14, -0.018, -0.27, 0.015);

      const foilGeo = new THREE.ExtrudeGeometry(foilShape, {
        depth: 2.12,
        bevelEnabled: true,
        bevelSegments: 5,
        bevelSize: 0.008,
        bevelThickness: 0.016,
        curveSegments: 36
      });
      foilGeo.center();
      foilGeo.rotateY(Math.PI / 2);
      const mainFoil = new THREE.Mesh(foilGeo, clearcoatCarbon);
      mainFoil.position.set(0, 0.40, 0.02);
      foilGroup.add(mainFoil);

      // Secondary upper adjustable DRS/angle-of-attack carbon flap + accent Gurney lip
      const flap = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.016, 0.11), clearcoatCarbon);
      flap.position.set(0, 0.455, -0.21);
      flap.rotation.x = 0.26;
      foilGroup.add(flap);

      const gurney = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.026, 0.016), accentMat);
      gurney.position.set(0, 0.478, -0.26);
      gurney.userData.isAccentMat = true;
      foilGroup.add(gurney);

      // 6 Under-wing aerodynamic vortex generator strakes
      [-0.82, -0.56, -0.26, 0.26, 0.56, 0.82].forEach(xV => {
        const strake = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.036, 0.22), darkAnodized);
        strake.position.set(xV, 0.375, -0.04);
        foilGroup.add(strake);
      });
      this._registerExplodable(foilGroup, [0, 0.48, 0]);

      // Sculpted Carbon Endplates with 3 Aerodynamic Louver Vents & Titanium Bolts
      const buildEndplate = (sideSign) => {
        const epGroup = new THREE.Group();
        const plateShape = new THREE.Shape();
        plateShape.moveTo(-0.32, -0.15);
        plateShape.lineTo(0.28, -0.11);
        plateShape.quadraticCurveTo(0.34, -0.09, 0.32, 0.16);
        plateShape.lineTo(-0.24, 0.21);
        plateShape.quadraticCurveTo(-0.31, 0.18, -0.32, -0.15);

        const plate = this._createBeveledExtrude(plateShape, 0.018, 0.006, 0.006, clearcoatCarbon);
        plate.rotation.y = Math.PI / 2;
        epGroup.add(plate);

        // Accent edge trim + 3 louver gills + 4 countersunk titanium bolts
        const edgeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.58), accentMat);
        edgeAccent.position.set(0, -0.125, -0.02);
        edgeAccent.rotation.x = 0.07;
        edgeAccent.userData.isAccentMat = true;
        epGroup.add(edgeAccent);

        [-0.06, 0.02, 0.10].forEach(zG => {
          const gill = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.024), darkAnodized);
          gill.position.set(0, 0.08, zG);
          gill.rotation.x = -0.35;
          epGroup.add(gill);
        });

        [
          [-0.08, 0.05],
          [0.08, 0.02],
          [-0.14, -0.05]
        ].forEach(([bz, by]) => {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.026, 12), billetSteel);
          bolt.rotation.z = Math.PI / 2;
          bolt.position.set(0, by, bz);
          epGroup.add(bolt);
        });

        epGroup.position.set(1.08 * sideSign, 0.42, -0.02);
        return epGroup;
      };

      const endL = buildEndplate(-1);
      this._registerExplodable(endL, [-0.58, 0.35, 0]);
      const endR = buildEndplate(1);
      this._registerExplodable(endR, [0.58, 0.35, 0]);

      // CNC Billet Swan-Neck Uprights with Top Clamping Clevises & Trunk Deck Mounting Feet
      const buildPylon = (xPos) => {
        const pyGroup = new THREE.Group();
        const swanCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.46, 0.10),
          new THREE.Vector3(0, -0.04, 0.16),
          new THREE.Vector3(0, 0.42, 0.21),
          new THREE.Vector3(0, 0.49, 0.06)
        ]);
        const strutGeo = new THREE.TubeGeometry(swanCurve, 36, 0.032, 16, false);
        strutGeo.scale(0.52, 1, 1.65);
        const strut = new THREE.Mesh(strutGeo, billetSteel);
        pyGroup.add(strut);

        // Top swan-neck saddle clamp bracket gripping the wing top surface
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.045, 0.18), darkAnodized);
        saddle.position.set(0, 0.455, 0.03);
        pyGroup.add(saddle);

        // Lower angled trunk-lid mounting footplate with 4 hardware bolts
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.26), darkAnodized);
        foot.position.set(0, -0.47, 0.10);
        pyGroup.add(foot);

        [-0.09, 0.09].forEach(zB => {
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.032, 12), billetSteel);
          b.position.set(0, -0.465, 0.10 + zB);
          pyGroup.add(b);
        });

        pyGroup.position.x = xPos;
        return pyGroup;
      };

      const strutL = buildPylon(-0.48);
      this._registerExplodable(strutL, [-0.22, -0.24, 0.18]);
      const strutR = buildPylon(0.48);
      this._registerExplodable(strutR, [0.22, -0.24, 0.18]);

      group.add(foilGroup, endL, endR, strutL, strutR);
    // ------------------------------------------------------------------
    // 3. INTERIOR: RECTANGULAR CAN-BUS OLED DISPLAY, SEAT, SHIFTER, HARNESS, TRIM, STEERING
    // ------------------------------------------------------------------
    } else if (subType === 'gauge') {
      // Rectangular Motorsport CAN-Bus OLED Telemetry Display + Sequential Top Shift LEDs + Billet Visor
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.24), clearcoatCarbon);
      this._registerExplodable(housing, [0, 0, -0.28]);

      // Anti-glare carbon hood brow visor
      const hoodVisor = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.04, 0.34), clearcoatCarbon);
      hoodVisor.position.set(0, 0.43, 0.05);
      this._registerExplodable(hoodVisor, [0, 0.32, 0.18]);

      // CNC Billet Faceplate Frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.78, 0.04), billetSteel);
      frame.position.z = 0.12;
      this._registerExplodable(frame, [0, 0, 0.22]);

      // Live Rendered OLED Telemetry Screen (Speedo, RPM Bar, Gear, Boost, Oil Temp, AFR)
      const oledTex = this._createOledGaugeTexture();
      const screenMat = new THREE.MeshBasicMaterial({ map: oledTex });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 0.72), screenMat);
      screen.position.z = 0.145;
      this._registerExplodable(screen, [0, 0, 0.42]);

      // Top 10 Sequential Shift LEDs + Rotary Encoder Knobs
      const ledsGroup = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.026, 0.025), accentMat);
        led.position.set(-0.45 + i * 0.10, 0.39, 0.145);
        led.userData.isAccentMat = true;
        ledsGroup.add(led);
      }
      [-0.54, 0.54].forEach(xKnob => {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.05, 20), billetSteel);
        knob.rotation.x = Math.PI / 2;
        knob.position.set(xKnob, -0.32, 0.15);
        ledsGroup.add(knob);
      });
      this._registerExplodable(ledsGroup, [0, 0.24, 0.56]);

      // Rear Deutsch Motorsport Autosport Connector
      const rearPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 20), darkAnodized);
      rearPlug.rotation.x = Math.PI / 2;
      rearPlug.position.set(0.36, 0, -0.18);
      this._registerExplodable(rearPlug, [0, 0, -0.52]);

      group.add(housing, hoodVisor, frame, screen, ledsGroup, rearPlug);

    } else if (subType === 'seat') {
      // Sculpted FIA Carbon-Kevlar Racing Bucket Seat with Real Twin Shoulder Harness Pass-Through Grommets, Halo Headrest & Side Mounts
      const shellGroup = new THREE.Group();
      const doubleCarbon = clearcoatCarbon.clone();
      doubleCarbon.side = THREE.DoubleSide;

      // Smooth contoured anatomical backrest shell using Shape with real cut-out harness pass-through holes!
      const backShape = new THREE.Shape();
      backShape.moveTo(-0.26, -0.50);
      backShape.quadraticCurveTo(-0.34, -0.18, -0.35, 0.08);
      backShape.quadraticCurveTo(-0.37, 0.28, -0.25, 0.48);
      backShape.quadraticCurveTo(-0.15, 0.62, 0, 0.63);
      backShape.quadraticCurveTo(0.15, 0.62, 0.25, 0.48);
      backShape.quadraticCurveTo(0.37, 0.28, 0.35, 0.08);
      backShape.quadraticCurveTo(0.34, -0.18, 0.26, -0.50);
      backShape.quadraticCurveTo(0, -0.54, -0.26, -0.50);

      // Left & Right real pass-through harness holes in the backrest!
      [-0.125, 0.125].forEach(hx => {
        const hole = new THREE.Path();
        hole.absellipse(hx, 0.33, 0.056, 0.036, 0, Math.PI * 2, false, 0);
        backShape.holes.push(hole);
      });

      const backGeo = new THREE.ExtrudeGeometry(backShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSegments: 6,
        bevelSize: 0.018,
        bevelThickness: 0.022,
        curveSegments: 36
      });
      backGeo.center();
      const seatBack = new THREE.Mesh(backGeo, doubleCarbon);
      seatBack.position.set(0, 0.08, -0.20);
      seatBack.rotation.x = -0.20;
      shellGroup.add(seatBack);

      // Satin Silver/Titanium Harness Grommet Bezels framing the two pass-through holes
      [-0.125, 0.125].forEach(hx => {
        const grommet = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.009, 14, 32), billetSteel);
        grommet.scale.set(1.12, 0.74, 1.0);
        grommet.position.set(hx, 0.40, -0.265);
        grommet.rotation.x = -0.20;
        shellGroup.add(grommet);
      });

      // Smooth curved carbon seat pan / base tub
      const panShape = new THREE.Shape();
      panShape.moveTo(-0.26, -0.34);
      panShape.lineTo(0.26, -0.34);
      panShape.quadraticCurveTo(0.31, 0, 0.28, 0.34);
      panShape.quadraticCurveTo(0, 0.38, -0.28, 0.34);
      panShape.quadraticCurveTo(-0.31, 0, -0.26, -0.34);
      const seatPan = this._createBeveledExtrude(panShape, 0.045, 0.018, 0.020, doubleCarbon);
      seatPan.rotation.x = Math.PI / 2 - 0.14;
      seatPan.position.set(0, -0.44, 0.12);
      shellGroup.add(seatPan);

      // Smooth Capsule-Contoured Alcantara Rib, Shoulder & Thigh Bolsters
      [-1, 1].forEach(side => {
        // Rib & shoulder bolster
        const ribBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.72, 16, 24), alcantaraMat);
        ribBolster.position.set(side * 0.31, 0.02, -0.10);
        ribBolster.rotation.x = -0.20;
        ribBolster.rotation.z = -side * 0.04;

        // Upper HANS/head restraint winglet
        const headWing = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 14, 20), alcantaraMat);
        headWing.position.set(side * 0.23, 0.54, -0.19);
        headWing.rotation.x = 0.28;
        headWing.rotation.z = -side * 0.18;

        // Thigh bolster
        const thighBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.52, 16, 24), alcantaraMat);
        thighBolster.rotation.x = Math.PI / 2 - 0.16;
        thighBolster.position.set(side * 0.28, -0.39, 0.15);

        shellGroup.add(ribBolster, headWing, thighBolster);
      });

      // Segmented Lumbar Cushion, Split Thigh Pads (with Sub-Belt Pass-Through Slot) & Headrest Pad
      const lumbarPad = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.26, 16, 24), alcantaraMat);
      lumbarPad.scale.set(1.25, 1.0, 0.38);
      lumbarPad.position.set(0, -0.08, -0.14);
      lumbarPad.rotation.x = -0.20;

      const headrestPad = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 16, 24), alcantaraMat);
      headrestPad.scale.set(1.3, 0.85, 0.36);
      headrestPad.position.set(0, 0.54, -0.26);
      headrestPad.rotation.x = -0.20;

      [-0.11, 0.11].forEach(tx => {
        const thighPad = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.36, 16, 24), alcantaraMat);
        thighPad.rotation.x = Math.PI / 2 - 0.14;
        thighPad.scale.set(1.05, 1.0, 0.42);
        thighPad.position.set(tx, -0.39, 0.16);
        shellGroup.add(thighPad);
      });

      // Accent Stitching Piping along Headrest & Bolster Edge
      const accentPiping = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.010, 12, 32, Math.PI), accentMat);
      accentPiping.position.set(0, 0.54, -0.23);
      accentPiping.rotation.x = -0.20;
      accentPiping.userData.isAccentMat = true;

      shellGroup.add(lumbarPad, headrestPad, accentPiping);
      this._registerExplodable(shellGroup, [0, 0.12, 0]);

      // FIA Steel Side-Mount L-Brackets with Multi-Height Adjustment Slots & Bolts
      [-1, 1].forEach(side => {
        const railGroup = new THREE.Group();
        const sidePlate = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.17, 0.64), darkAnodized);
        sidePlate.position.set(side * 0.34, -0.50, 0.10);
        const baseFlange = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.64), darkAnodized);
        baseFlange.position.set(side * 0.32, -0.58, 0.10);
        railGroup.add(sidePlate, baseFlange);

        [-0.16, 0.18].forEach(bz => {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.036, 12), billetSteel);
          bolt.rotation.z = Math.PI / 2;
          bolt.position.set(side * 0.34, -0.46, 0.10 + bz);
          railGroup.add(bolt);
        });

        this._registerExplodable(railGroup, [side * 0.30, -0.26, 0]);
        group.add(railGroup);
      });

      group.add(shellGroup);

    } else if (subType === 'shifter') {
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.54), darkAnodized);
      basePlate.position.y = -0.58;
      this._registerExplodable(basePlate, [0, -0.25, 0]);

      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 24), billetSteel);
      cage.position.y = -0.40;
      this._registerExplodable(cage, [0, -0.1, 0]);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.96, 24), billetSteel);
      shaft.position.y = 0.12;
      shaft.rotation.x = -0.08;
      this._registerExplodable(shaft, [0, 0.22, 0]);

      const lockout = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.12, 24), accentMat);
      lockout.position.set(0, 0.34, -0.018);
      lockout.rotation.x = -0.08;
      lockout.userData.isAccentMat = true;
      this._registerExplodable(lockout, [0, 0.38, 0.2]);

      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.18, 32), clearcoatCarbon);
      knob.position.set(0, 0.62, -0.04);
      knob.rotation.x = -0.08;
      this._registerExplodable(knob, [0, 0.62, 0]);

      group.add(basePlate, cage, shaft, lockout, knob);

    } else if (subType === 'harness') {
      // 6-Point FIA Camlock Racing Harness with Curved Contoured Straps, Shoulder Pads, CNC Adjusters & Snap Hooks
      const buckleGroup = new THREE.Group();
      const buckleHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.056, 40), darkAnodized);
      buckleHousing.rotation.x = Math.PI / 2;
      const buckleBezel = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 14, 40), billetSteel);
      buckleBezel.position.z = 0.025;
      const releaseDial = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.068, 36), accentMat);
      releaseDial.rotation.x = Math.PI / 2;
      releaseDial.position.z = 0.012;
      releaseDial.userData.isAccentMat = true;
      buckleGroup.add(buckleHousing, buckleBezel, releaseDial);
      this._registerExplodable(buckleGroup, [0, 0, 0.45]);

      const strapsGroup = new THREE.Group();

      // Helper to extrude a realistic 3-inch wide curved ribbon strap along a 3D CatmullRomCurve3
      const buildStrap = (pts, width, thickness, mat) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 36, width * 0.5, 8, false);
        geo.scale(1.0, 1.0, thickness / width);
        return new THREE.Mesh(geo, mat);
      };

      // Left & Right 3D Shoulder Straps + Embroidered Shoulder Pads + Aluminum Tilt Adjusters + Roll-Cage Loop Ends
      [-1, 1].forEach(side => {
        const shPts = [
          new THREE.Vector3(side * 0.08, 0.11, 0.01),
          new THREE.Vector3(side * 0.22, 0.48, 0.04),
          new THREE.Vector3(side * 0.25, 0.78, -0.08),
          new THREE.Vector3(side * 0.23, 0.92, -0.34)
        ];
        const shoulderStrap = buildStrap(shPts, 0.125, 0.018, alcantaraMat);
        strapsGroup.add(shoulderStrap);

        // Thick cushioned HANS shoulder pad sleeve with accent piping
        const padPts = [
          new THREE.Vector3(side * 0.17, 0.36, 0.035),
          new THREE.Vector3(side * 0.23, 0.58, 0.025),
          new THREE.Vector3(side * 0.25, 0.74, -0.05)
        ];
        const shoulderPad = buildStrap(padPts, 0.155, 0.040, accentMat);
        shoulderPad.userData.isAccentMat = true;
        strapsGroup.add(shoulderPad);

        // CNC Billet Steel Quick-Release Tilt Adjuster Buckle on each shoulder strap
        const adjuster = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.052, 0.026), billetSteel);
        adjuster.position.set(side * 0.14, 0.24, 0.025);
        adjuster.rotation.z = -side * 0.34;
        strapsGroup.add(adjuster);

        // Left & Right 3-Inch Lap Belts with Steel Tongue Plates & Chassis Snap-Hook Eyelets
        const lapPts = [
          new THREE.Vector3(side * 0.13, -0.02, 0.01),
          new THREE.Vector3(side * 0.42, -0.10, -0.02),
          new THREE.Vector3(side * 0.68, -0.18, -0.18)
        ];
        const lapStrap = buildStrap(lapPts, 0.125, 0.018, alcantaraMat);
        const lapTongue = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.014), billetSteel);
        lapTongue.position.set(side * 0.15, -0.02, 0.01);
        const snapHook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 10, 20), billetSteel);
        snapHook.position.set(side * 0.71, -0.19, -0.20);
        strapsGroup.add(lapStrap, lapTongue, snapHook);

        // Twin Anti-Submarine Crotch Straps (making it a true 6-point FIA harness!)
        const subPts = [
          new THREE.Vector3(side * 0.05, -0.12, 0.005),
          new THREE.Vector3(side * 0.10, -0.38, -0.03),
          new THREE.Vector3(side * 0.13, -0.58, -0.14)
        ];
        const subStrap = buildStrap(subPts, 0.085, 0.016, alcantaraMat);
        const subHook = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 10, 18), billetSteel);
        subHook.position.set(side * 0.13, -0.61, -0.15);
        strapsGroup.add(subStrap, subHook);
      });

      this._registerExplodable(strapsGroup, [0, 0.10, -0.26]);
      group.add(buckleGroup, strapsGroup);

    } else if (subType === 'trim') {
      // 8-Piece Sculpted Dry Carbon Interior Trim Kit (Instrument Binnacle Hood, Passenger Dash Fascia with Air Vent Bezels, Center Console Surround with Shift Boot Ring, Door Spear Blades & Steering Wheel Trim)
      const dashGroup = new THREE.Group();

      // Contoured passenger dashboard fascia plate with beveled edges
      const dashShape = new THREE.Shape();
      dashShape.moveTo(-0.82, -0.07);
      dashShape.lineTo(0.82, -0.05);
      dashShape.quadraticCurveTo(0.86, 0.02, 0.80, 0.08);
      dashShape.lineTo(-0.78, 0.09);
      dashShape.quadraticCurveTo(-0.86, 0.01, -0.82, -0.07);
      const dashFascia = this._createBeveledExtrude(dashShape, 0.022, 0.008, 0.008, clearcoatCarbon);
      dashFascia.position.set(0, 0.42, 0);
      dashGroup.add(dashFascia);

      // Dual CNC Satin-Chrome HVAC Air Vent Bezels embedded in the dash trim
      [-0.58, 0.58].forEach(vx => {
        const ventRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 14, 32), billetSteel);
        ventRing.scale.set(1.25, 0.85, 1.0);
        ventRing.position.set(vx, 0.43, 0.018);
        const ventCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 24), darkAnodized);
        ventCore.rotation.x = Math.PI / 2;
        ventCore.scale.set(1.25, 1.0, 0.85);
        ventCore.position.set(vx, 0.43, 0.014);
        dashGroup.add(ventRing, ventCore);
      });

      // Lower accent pinstripe trim bar
      const accentLine = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.012, 0.028), accentMat);
      accentLine.position.set(0, 0.352, 0.006);
      accentLine.userData.isAccentMat = true;
      dashGroup.add(accentLine);
      this._registerExplodable(dashGroup, [0, 0.36, 0.22]);

      // Sculpted Center Console Carbon Surround with Machined Shifter Gaiter Ring & Cupholder/iDrive Bezel
      const consoleGroup = new THREE.Group();
      const consoleShape = new THREE.Shape();
      consoleShape.moveTo(-0.24, -0.34);
      consoleShape.lineTo(0.24, -0.34);
      consoleShape.lineTo(0.28, 0.34);
      consoleShape.lineTo(-0.28, 0.34);
      consoleShape.closePath();

      // Cutout for shifter surround
      const shiftCut = new THREE.Path();
      shiftCut.absarc(0, 0.11, 0.11, 0, Math.PI * 2, false);
      consoleShape.holes.push(shiftCut);

      const consolePlate = this._createBeveledExtrude(consoleShape, 0.022, 0.008, 0.008, clearcoatCarbon);
      consolePlate.position.set(0, -0.14, 0.05);
      consolePlate.rotation.x = -0.24;
      consoleGroup.add(consolePlate);

      // Machined aluminum shifter bezel ring + rotary controller dial
      const shiftRing = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.012, 16, 36), billetSteel);
      shiftRing.position.set(0, -0.03, 0.088);
      shiftRing.rotation.x = -0.24;

      const rotaryDial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.060, 0.028, 32), darkAnodized);
      rotaryDial.rotation.x = Math.PI / 2 - 0.24;
      rotaryDial.position.set(0, -0.24, 0.035);
      const rotaryRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.006, 12, 32), accentMat);
      rotaryRing.position.set(0, -0.24, 0.048);
      rotaryRing.rotation.x = -0.24;
      rotaryRing.userData.isAccentMat = true;

      consoleGroup.add(shiftRing, rotaryDial, rotaryRing);
      this._registerExplodable(consoleGroup, [0, -0.16, 0.42]);

      // Sculpted Left & Right Door Card Carbon Spears + Speaker/Handle Accent Trim
      const doorBlades = new THREE.Group();
      [-1, 1].forEach(side => {
        const spearShape = new THREE.Shape();
        spearShape.moveTo(-0.32, -0.032);
        spearShape.lineTo(0.32, -0.018);
        spearShape.lineTo(0.30, 0.038);
        spearShape.lineTo(-0.30, 0.046);
        spearShape.closePath();

        const blade = this._createBeveledExtrude(spearShape, 0.018, 0.006, 0.006, clearcoatCarbon);
        blade.position.set(side * 0.68, -0.16, -0.12);
        blade.rotation.z = side * 0.14;

        const doorPipe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.009, 0.022), accentMat);
        doorPipe.position.set(side * 0.68, -0.195, -0.115);
        doorPipe.rotation.z = side * 0.14;
        doorPipe.userData.isAccentMat = true;

        doorBlades.add(blade, doorPipe);
      });
      this._registerExplodable(doorBlades, [0, -0.08, -0.38]);

      group.add(dashGroup, consoleGroup, doorBlades);

    } else if (product.cat === 'interior') {
      // Motorsport D-Shaped Alcantara & Dry Carbon Steering Wheel with 10-LED Shift Light Bar, Ergonomic 10-and-2 Thumb Grips, Carbon Paddle Shifters & Quick-Release Hub
      const rimGroup = new THREE.Group();

      // Ergonomic D-shaped rim with sculpted 10-and-2 thumb swells
      const rimPts = [];
      const segs = 96;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2;
        let r = 0.84;
        // Subtle ergonomic thumb bulges at ~10 o'clock (2.55 rad) and ~2 o'clock (0.59 rad)
        const dRight = Math.exp(-Math.pow((t - 0.56) / 0.18, 2));
        const dLeft = Math.exp(-Math.pow((t - (Math.PI - 0.56)) / 0.18, 2));
        r -= (dRight + dLeft) * 0.024;

        const x = Math.cos(t) * r;
        let y = Math.sin(t) * 0.84;
        if (y < -0.64) y = -0.64 + (y + 0.64) * 0.20;
        rimPts.push(new THREE.Vector3(x, y, 0));
      }
      const rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
      const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 120, 0.074, 28, true), alcantaraMat);
      rimGroup.add(rim);

      // Gloss Dry Carbon Top & Flat-Bottom Wheel Inserts + 12-O'Clock Accent Center Stripe
      const topCarbonPts = [];
      for (let i = 0; i <= 24; i++) {
        const t = Math.PI / 2 - 0.34 + (i / 24) * 0.68;
        topCarbonPts.push(new THREE.Vector3(Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0));
      }
      const topCarbonInsert = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topCarbonPts), 28, 0.076, 24, false),
        clearcoatCarbon
      );
      rimGroup.add(topCarbonInsert);

      const markerPts = [];
      for (let i = 0; i <= 12; i++) {
        const t = Math.PI / 2 - 0.055 + (i / 12) * 0.11;
        markerPts.push(new THREE.Vector3(Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0));
      }
      const marker = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(markerPts), 16, 0.0785, 20, false),
        accentMat
      );
      marker.userData.isAccentMat = true;
      rimGroup.add(marker);

      // 10-LED Telemetry Shift-Light Strip integrated into top rim crown
      for (let led = 0; led < 10; led++) {
        const frac = (led / 9) - 0.5;
        const ang = Math.PI / 2 - frac * 0.42;
        const ledColor = led < 4 ? 0x22ff66 : (led < 7 ? 0xffb020 : 0xff2a3c);
        const ledMat = new THREE.MeshStandardMaterial({
          color: ledColor,
          emissive: ledColor,
          emissiveIntensity: 1.5,
          roughness: 0.2
        });
        const ledDot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), ledMat);
        ledDot.position.set(Math.cos(ang) * 0.84, Math.sin(ang) * 0.84, 0.074);
        rimGroup.add(ledDot);
      }
      this._registerExplodable(rimGroup, [0, 0, 0.36]);

      // CNC Brushed Aluminum & Carbon 3-Spoke Skeleton Frame with Lightening Cutouts & Rotary Thumb Encoders
      const spokeGroup = new THREE.Group();
      const spokeFrameShape = new THREE.Shape();
      spokeFrameShape.moveTo(-0.74, 0.05);
      spokeFrameShape.lineTo(-0.22, 0.12);
      spokeFrameShape.lineTo(0.22, 0.12);
      spokeFrameShape.lineTo(0.74, 0.05);
      spokeFrameShape.lineTo(0.72, -0.08);
      spokeFrameShape.lineTo(0.18, -0.14);
      spokeFrameShape.lineTo(0.09, -0.61);
      spokeFrameShape.lineTo(-0.09, -0.61);
      spokeFrameShape.lineTo(-0.18, -0.14);
      spokeFrameShape.lineTo(-0.72, -0.08);
      spokeFrameShape.closePath();

      // Bottom spoke motorsport weight-reduction slot
      const bottomSlot = new THREE.Path();
      bottomSlot.moveTo(-0.032, -0.26);
      bottomSlot.lineTo(0.032, -0.26);
      bottomSlot.lineTo(0.024, -0.52);
      bottomSlot.lineTo(-0.024, -0.52);
      bottomSlot.closePath();
      spokeFrameShape.holes.push(bottomSlot);

      const spokeFrame = this._createBeveledExtrude(spokeFrameShape, 0.026, 0.01, 0.01, billetSteel);
      spokeFrame.position.z = -0.015;
      spokeGroup.add(spokeFrame);

      // Left & Right Multi-Function Pod Buttons + Knurled Rotary Thumb Dials
      [-1, 1].forEach(side => {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.034), clearcoatCarbon);
        pod.position.set(side * 0.44, -0.01, 0.012);
        const btn1 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 16), accentMat);
        btn1.rotation.x = Math.PI / 2;
        btn1.position.set(side * 0.40, 0.022, 0.032);
        btn1.userData.isAccentMat = true;
        const btn2 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 16), billetSteel);
        btn2.rotation.x = Math.PI / 2;
        btn2.position.set(side * 0.48, 0.022, 0.032);
        const rotary = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 20), darkAnodized);
        rotary.rotation.x = Math.PI / 2;
        rotary.position.set(side * 0.44, -0.032, 0.032);
        spokeGroup.add(pod, btn1, btn2, rotary);
      });
      this._registerExplodable(spokeGroup, [0, 0, -0.18]);

      // Magnetic Dry-Carbon F1 Paddle Shifters mounted behind the spokes
      const paddlesGroup = new THREE.Group();
      [-1, 1].forEach(side => {
        const paddleShape = new THREE.Shape();
        paddleShape.moveTo(0, -0.18);
        paddleShape.lineTo(side * 0.14, -0.14);
        paddleShape.quadraticCurveTo(side * 0.18, 0.04, side * 0.13, 0.22);
        paddleShape.lineTo(0, 0.16);
        paddleShape.closePath();

        const paddle = this._createBeveledExtrude(paddleShape, 0.012, 0.004, 0.004, clearcoatCarbon);
        paddle.position.set(side * 0.34, 0.04, -0.11);
        paddle.rotation.y = -side * 0.18;
        paddlesGroup.add(paddle);
      });
      this._registerExplodable(paddlesGroup, [0, 0.06, -0.46]);

      // Center Airbag/Horn Hub + 6 Titanium Flange Bolts + Anodized Quick-Release Boss Behind
      const hubGroup = new THREE.Group();
      const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.11, 48), clearcoatCarbon);
      centerHub.rotation.x = Math.PI / 2;
      centerHub.position.z = 0.025;
      hubGroup.add(centerHub);

      for (let b = 0; b < 6; b++) {
        const ba = (b / 6) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 12), billetSteel);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(Math.cos(ba) * 0.165, Math.sin(ba) * 0.165, 0.082);
        hubGroup.add(bolt);
      }

      // Quick-release anodized hub collar behind wheel
      const qrBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 36), darkAnodized);
      qrBoss.rotation.x = Math.PI / 2;
      qrBoss.position.z = -0.13;
      const qrRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.016, 14, 36), accentMat);
      qrRing.position.z = -0.12;
      qrRing.userData.isAccentMat = true;
      hubGroup.add(qrBoss, qrRing);
      this._registerExplodable(hubGroup, [0, 0, 0.26]);

      const hornBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.045, 36), accentMat);
      hornBtn.rotation.x = Math.PI / 2;
      hornBtn.position.z = 0.095;
      hornBtn.userData.isAccentMat = true;
      this._registerExplodable(hornBtn, [0, 0, 0.68]);

      group.add(rimGroup, spokeGroup, paddlesGroup, hubGroup, hornBtn);

    // ------------------------------------------------------------------
    // ------------------------------------------------------------------
    // 4. PERFORMANCE: DETAILED EXHAUST, INTAKE, INTERCOOLER, TURBO, COILOVER, BBK
    // ------------------------------------------------------------------
    } else if (subType === 'exhaust') {
      // High-Detail Mandrel-Bent Titanium Valved Cat-Back Exhaust System
      const pipeGroup = new THREE.Group();

      // Front V-band flange + mid-pipe + resonator + Y-split tubing
      const frontFlange = this._createSolidRing(0.068, 0.115, 0.022, 32, billetSteel);
      frontFlange.position.set(0, 0, -1.06);
      pipeGroup.add(frontFlange);

      const midPipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, -1.05),
        new THREE.Vector3(0, 0, -0.45),
        new THREE.Vector3(0, -0.02, -0.18)
      ]);
      const midPipe = new THREE.Mesh(new THREE.TubeGeometry(midPipeCurve, 32, 0.068, 20, false), burntTitanium);
      pipeGroup.add(midPipe);

      // Bullet resonator with weld rings
      const resonator = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.44, 36), billetSteel);
      resonator.rotation.x = Math.PI / 2;
      resonator.position.set(0, 0, -0.68);
      pipeGroup.add(resonator);

      // Y-pipe mandrel bends feeding dual rear mufflers
      [-1, 1].forEach(side => {
        const yCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.02, -0.18),
          new THREE.Vector3(0.28 * side, -0.02, -0.06),
          new THREE.Vector3(0.54 * side, 0, 0.08)
        ]);
        const branch = new THREE.Mesh(new THREE.TubeGeometry(yCurve, 28, 0.058, 20, false), burntTitanium);
        pipeGroup.add(branch);
      });
      this._registerExplodable(pipeGroup, [0, 0, -0.42]);

      // Dual Valved Titanium Muffler Cans + Vacuum Valve Actuators + Hanger Hooks
      const mufflerGroup = new THREE.Group();
      [-0.54, 0.54].forEach(xSide => {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.46, 36), billetSteel);
        can.rotation.x = Math.PI / 2;
        can.scale.set(1.25, 1, 0.72);
        can.position.set(xSide, 0, 0.28);

        // Valve actuator canister + linkage rod on outer tailpipe
        const actuator = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.11, 20), accentMat);
        actuator.position.set(xSide + (xSide > 0 ? 0.15 : -0.15), 0.11, 0.56);
        actuator.userData.isAccentMat = true;

        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 12), billetSteel);
        hanger.rotation.z = Math.PI / 2;
        hanger.position.set(xSide + (xSide > 0 ? 0.22 : -0.22), 0.06, 0.28);

        mufflerGroup.add(can, actuator, hanger);
      });
      this._registerExplodable(mufflerGroup, [0, 0.14, 0]);

      // Quad Burnt-Blue Double-Wall Slash-Cut Titanium Tips
      const tipsGroup = new THREE.Group();
      [-0.64, -0.44, 0.44, 0.64].forEach(xTip => {
        const outerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.075, 0.28, 32, 1, true), burntTitanium);
        outerTip.rotation.x = Math.PI / 2;
        outerTip.position.set(xTip, -0.02, 0.66);
        outerTip.material.side = THREE.DoubleSide;

        const innerPerforated = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.26, 28, 1, true), darkAnodized);
        innerPerforated.rotation.x = Math.PI / 2;
        innerPerforated.position.set(xTip, -0.02, 0.65);
        innerPerforated.material.side = THREE.DoubleSide;

        const rolledLip = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.007, 12, 32), burntTitanium);
        rolledLip.position.set(xTip, -0.02, 0.80);
        tipsGroup.add(outerTip, innerPerforated, rolledLip);
      });
      this._registerExplodable(tipsGroup, [0, -0.06, 0.52]);

      group.add(pipeGroup, mufflerGroup, tipsGroup);

    } else if (subType === 'intake') {
      // High-Detail Carbon Cold Air Intake Box + Pleated Conical Filter + Velocity Stack + MAF Housing + Silicone Couplers
      const airboxGroup = new THREE.Group();
      const boxMain = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.54, 0.60), clearcoatCarbon);
      boxMain.position.set(-0.42, -0.04, 0);

      // Front ram-air scoop snorkel
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.34), clearcoatCarbon);
      scoop.position.set(-0.78, 0.08, 0.12);
      scoop.rotation.y = 0.24;

      // Billet lid bolts
      [
        [-0.68, 0.24, -0.24],
        [-0.16, 0.24, -0.24],
        [-0.68, 0.24, 0.24],
        [-0.16, 0.24, 0.24]
      ].forEach(([bx, by, bz]) => {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12), billetSteel);
        bolt.position.set(bx, by, bz);
        airboxGroup.add(bolt);
      });
      airboxGroup.add(boxMain, scoop);
      this._registerExplodable(airboxGroup, [-0.38, 0, 0]);

      // Conical Pleated High-Flow Air Filter + CNC Velocity Stack Bellmouth
      const filterGroup = new THREE.Group();
      const coneCore = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.36, 36), accentMat);
      coneCore.rotation.z = -Math.PI / 2;
      coneCore.position.set(-0.24, -0.02, 0);
      coneCore.userData.isAccentMat = true;
      filterGroup.add(coneCore);

      // 20 Radial filter pleats around cone
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.014, 0.016), darkAnodized);
        pleat.position.set(-0.24, -0.02 + Math.cos(a) * 0.175, Math.sin(a) * 0.175);
        pleat.rotation.z = 0.24;
        pleat.rotation.x = a;
        filterGroup.add(pleat);
      }

      const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.025, 32), clearcoatCarbon);
      endCap.rotation.z = Math.PI / 2;
      endCap.position.set(-0.425, -0.02, 0);

      const bellmouth = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 16, 36), billetSteel);
      bellmouth.rotation.y = Math.PI / 2;
      bellmouth.position.set(-0.05, -0.02, 0);
      filterGroup.add(endCap, bellmouth);
      this._registerExplodable(filterGroup, [0, 0.34, 0.38]);

      // Mandrel-Bent Carbon Intake Tube + CNC MAF Sensor Boss + Silicone Coupler & T-Bolt Clamps
      const tubeGroup = new THREE.Group();
      const intakeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, -0.02, 0),
        new THREE.Vector3(0.32, 0.02, 0.04),
        new THREE.Vector3(0.68, -0.08, 0.14)
      ]);
      const carbonPipe = new THREE.Mesh(new THREE.TubeGeometry(intakeCurve, 32, 0.095, 24, false), clearcoatCarbon);

      const mafBoss = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.11), billetSteel);
      mafBoss.position.set(0.24, 0.10, 0.02);

      const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.16, 28), accentMat);
      coupler.rotation.z = Math.PI / 2 - 0.25;
      coupler.rotation.y = -0.25;
      coupler.position.set(0.68, -0.08, 0.14);
      coupler.userData.isAccentMat = true;

      const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.008, 10, 32), billetSteel);
      clamp.rotation.y = Math.PI / 2 - 0.25;
      clamp.position.set(0.64, -0.07, 0.13);

      tubeGroup.add(carbonPipe, mafBoss, coupler, clamp);
      this._registerExplodable(tubeGroup, [0.42, 0.14, 0]);

      group.add(airboxGroup, filterGroup, tubeGroup);

    } else if (subType === 'intercooler') {
      const coreGroup = new THREE.Group();
      const coreBlock = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 0.18), billetSteel);
      coreGroup.add(coreBlock);
      for (let r = -4; r <= 4; r++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.012, 0.19), darkAnodized);
        bar.position.y = r * 0.056;
        coreGroup.add(bar);
      }
      this._registerExplodable(coreGroup, [0, 0, 0]);

      const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.58, 28), billetSteel);
      tankL.position.set(-0.76, 0, 0);
      this._registerExplodable(tankL, [-0.42, 0, 0]);

      const tankR = tankL.clone();
      tankR.position.x = 0.76;
      this._registerExplodable(tankR, [0.42, 0, 0]);

      const couplersGroup = new THREE.Group();
      [-0.94, 0.94].forEach(xC => {
        const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.22, 28), accentMat);
        coupler.rotation.z = Math.PI / 2;
        coupler.position.set(xC, -0.14, 0);
        coupler.userData.isAccentMat = true;
        couplersGroup.add(coupler);
      });
      this._registerExplodable(couplersGroup, [0, -0.22, 0.35]);

      group.add(coreGroup, tankL, tankR, couplersGroup);

    } else if (subType === 'turbo') {
      const volutePts = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const angle = t * Math.PI * 2.15;
        const radius = 0.26 + t * 0.34;
        const tubeR = 0.09 + t * 0.15;
        volutePts.push({ angle, radius, tubeR });
      }
      const snailGroup = new THREE.Group();
      volutePts.forEach(p => {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(p.tubeR, 20, 16), billetSteel);
        seg.position.set(Math.cos(p.angle) * p.radius, Math.sin(p.angle) * p.radius, 0.22);
        snailGroup.add(seg);
      });
      const inletBell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.28, 40, 1, true), billetSteel);
      inletBell.rotation.x = Math.PI / 2;
      inletBell.position.z = 0.42;
      inletBell.material.side = THREE.DoubleSide;
      snailGroup.add(inletBell);
      this._registerExplodable(snailGroup, [0, 0, 0.48]);

      const impellerGroup = new THREE.Group();
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 24), accentMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.44;
      nose.userData.isAccentMat = true;
      impellerGroup.add(nose);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.12), accentMat);
        blade.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.38);
        blade.rotation.z = a;
        blade.rotation.y = 0.48;
        blade.userData.isAccentMat = true;
        impellerGroup.add(blade);
      }
      this._registerExplodable(impellerGroup, [0, 0, 0.85]);

      const chra = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 36), darkAnodized);
      chra.rotation.x = Math.PI / 2;
      this._registerExplodable(chra, [0, 0, 0]);

      const turbine = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.18, 24, 48), darkAnodized);
      turbine.position.z = -0.28;
      this._registerExplodable(turbine, [0, 0, -0.52]);

      group.add(snailGroup, impellerGroup, chra, turbine);

    } else if (subType === 'coilover') {
      // High-Detail 3-Way Monotube Motorsport Coilover with Camber Pillowball Top-Hat, Helper Spring, Dual Perches & Piggyback Reservoir
      const damperGroup = new THREE.Group();

      // Threaded inverted monotube damper body with fine pitch rings
      const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 1.18, 40), billetSteel);
      mainBody.position.y = -0.06;
      damperGroup.add(mainBody);

      for (let t = 0; t < 24; t++) {
        const threadRing = new THREE.Mesh(new THREE.TorusGeometry(0.110, 0.004, 8, 36), darkAnodized);
        threadRing.rotation.x = Math.PI / 2;
        threadRing.position.y = -0.34 + t * 0.032;
        damperGroup.add(threadRing);
      }

      // Chrome-hardened 22mm piston shaft + polyurethane bump-stop + dust boot
      const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.36, 28), billetSteel);
      pistonRod.position.y = 0.56;
      const bumpStop = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.12, 24), accentMat);
      bumpStop.position.y = 0.48;
      bumpStop.userData.isAccentMat = true;
      damperGroup.add(pistonRod, bumpStop);
      this._registerExplodable(damperGroup, [0, -0.18, 0]);

      // Lower Anodized Clevis Fork Bracket + Pinch Bolt + Brake Line Tab
      const lowerGroup = new THREE.Group();
      const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.30, 36), darkAnodized);
      lowerCollar.position.y = -0.58;
      const forkL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.18), darkAnodized);
      forkL.position.set(-0.085, -0.78, 0);
      const forkR = forkL.clone();
      forkR.position.x = 0.085;
      const clevisBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 16), billetSteel);
      clevisBolt.rotation.z = Math.PI / 2;
      clevisBolt.position.y = -0.82;
      lowerGroup.add(lowerCollar, forkL, forkR, clevisBolt);
      this._registerExplodable(lowerGroup, [0, -0.56, 0]);

      // Dual Anodized Spanner Locking Perches + Helper Spring + Divider Ring + Main Progressive Coil Spring
      const springGroup = new THREE.Group();

      // Main 7-turn linear race spring
      const mainPts = [];
      for (let i = 0; i <= 150; i++) {
        const t = i / 150;
        const ang = t * 7.0 * Math.PI * 2;
        mainPts.push(new THREE.Vector3(Math.cos(ang) * 0.205, -0.12 + t * 0.66, Math.sin(ang) * 0.205));
      }
      const mainSpring = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mainPts), 150, 0.028, 16, false),
        accentMat
      );
      mainSpring.userData.isAccentMat = true;
      springGroup.add(mainSpring);

      // Billet spring divider coupler + flat-wire helper spring below
      const divider = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.036, 40), darkAnodized);
      divider.position.y = -0.14;
      springGroup.add(divider);

      const helperPts = [];
      for (let i = 0; i <= 72; i++) {
        const t = i / 72;
        const ang = t * 3.0 * Math.PI * 2;
        helperPts.push(new THREE.Vector3(Math.cos(ang) * 0.205, -0.32 + t * 0.16, Math.sin(ang) * 0.205));
      }
      const helperSpring = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helperPts), 72, 0.018, 12, false),
        billetSteel
      );
      springGroup.add(helperSpring);

      // Dual notched spanner lock collars
      [-0.35, -0.39].forEach(yCol => {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.028, 32), accentMat);
        collar.position.y = yCol;
        collar.userData.isAccentMat = true;
        springGroup.add(collar);
      });
      this._registerExplodable(springGroup, [0, 0.16, 0.34]);

      // External Piggyback Nitrogen Reservoir Canister with Compression/Rebound Adjuster Dials & Braided Hose
      const resGroup = new THREE.Group();
      const manifoldBridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), darkAnodized);
      manifoldBridge.position.set(0.16, -0.44, 0);

      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.46, 36), billetSteel);
      canister.position.set(0.28, -0.22, 0);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.04, 32), darkAnodized);
      topCap.position.set(0.28, 0.02, 0);
      const compDial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 16), accentMat);
      compDial.position.set(0.28, 0.055, 0);
      compDial.userData.isAccentMat = true;

      const rebDial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 16), accentMat);
      rebDial.position.set(0.28, -0.465, 0);
      rebDial.userData.isAccentMat = true;

      resGroup.add(manifoldBridge, canister, topCap, compDial, rebDial);
      this._registerExplodable(resGroup, [0.46, 0.08, 0.24]);

      // CNC Billet Camber/Caster Pillowball Top-Hat Plate with 4 Mounting Studs & Bearing Carrier
      const topGroup = new THREE.Group();
      const camberPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.042, 48), accentMat);
      camberPlate.position.y = 0.72;
      camberPlate.userData.isAccentMat = true;

      const bearingCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.075, 36), darkAnodized);
      bearingCarrier.position.y = 0.74;

      const topNut = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 6), billetSteel);
      topNut.position.y = 0.79;
      topGroup.add(camberPlate, bearingCarrier, topNut);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.075, 14), billetSteel);
        stud.position.set(Math.cos(a) * 0.22, 0.76, Math.sin(a) * 0.22);
        topGroup.add(stud);
      }
      this._registerExplodable(topGroup, [0, 0.62, 0]);

      group.add(damperGroup, lowerGroup, springGroup, resGroup, topGroup);
    } else {
      // 380MM TWO-PIECE FLOATING ROTOR & 6-PISTON MONOBLOCK CALIPER
      const rotorGroup = new THREE.Group();
      const outerPlate = this._createSolidRing(0.47, 0.90, 0.014, 80, billetSteel);
      outerPlate.position.z = 0.030;
      const innerPlate = this._createSolidRing(0.47, 0.90, 0.014, 80, billetSteel);
      innerPlate.position.z = -0.030;
      rotorGroup.add(outerPlate, innerPlate);

      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const vane = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.014, 0.046), darkAnodized);
        vane.position.set(Math.cos(a) * 0.685, Math.sin(a) * 0.685, 0);
        vane.rotation.z = a + 0.28;
        rotorGroup.add(vane);
      }
      this._registerExplodable(rotorGroup, [-0.22, 0, -0.25]);

      const drillGroup = new THREE.Group();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r = i % 2 === 0 ? 0.60 : 0.77;
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.080, 12), darkAnodized);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        drillGroup.add(hole);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.13;
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.011, 0.078), darkAnodized);
        slot.position.set(Math.cos(a) * 0.685, Math.sin(a) * 0.685, 0);
        slot.rotation.z = a + 0.42;
        drillGroup.add(slot);
      }
      this._registerExplodable(drillGroup, [-0.22, 0, -0.25]);

      const bellGroup = new THREE.Group();
      const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.49, 0.052, 64), darkAnodized);
      bellBase.rotation.x = Math.PI / 2;
      bellBase.position.z = 0.018;

      const bellTop = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.082, 64), darkAnodized);
      bellTop.rotation.x = Math.PI / 2;
      bellTop.position.z = 0.072;

      const hubBore = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.092, 48), billetSteel);
      hubBore.rotation.x = Math.PI / 2;
      hubBore.position.z = 0.074;
      bellGroup.add(bellBase, bellTop, hubBore);

      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.088, 16), billetSteel);
        bobbin.rotation.x = Math.PI / 2;
        bobbin.position.set(Math.cos(a) * 0.455, Math.sin(a) * 0.455, 0.016);
        bellGroup.add(bobbin);
      }
      this._registerExplodable(bellGroup, [-0.22, 0, 0.48]);

      const buildArcBlock = (rIn, rOut, zDepth, spanRad, segs, mat) => {
        const arcG = new THREE.Group();
        const step = (spanRad * 2) / segs;
        const radialThick = rOut - rIn;
        const rMid = (rIn + rOut) / 2;
        const chordLen = rOut * step * 1.06;
        for (let i = 0; i < segs; i++) {
          const ang = -spanRad + (i + 0.5) * step;
          const segMesh = new THREE.Mesh(new THREE.BoxGeometry(radialThick, chordLen, zDepth), mat);
          segMesh.position.set(Math.cos(ang) * rMid, Math.sin(ang) * rMid, 0);
          segMesh.rotation.z = ang;
          arcG.add(segMesh);
        }
        return arcG;
      };

      const padInner = buildArcBlock(0.55, 0.87, 0.032, 0.38, 12, darkAnodized);
      padInner.position.z = -0.062;
      padInner.rotation.z = 0.22;
      this._registerExplodable(padInner, [0.34, 0.12, -0.35]);

      const padOuter = buildArcBlock(0.55, 0.87, 0.032, 0.38, 12, darkAnodized);
      padOuter.position.z = 0.062;
      padOuter.rotation.z = 0.22;
      this._registerExplodable(padOuter, [0.34, 0.12, 0.25]);

      const caliperGroup = new THREE.Group();
      caliperGroup.rotation.z = 0.22;

      const outerCheek = buildArcBlock(0.53, 0.99, 0.095, 0.46, 18, accentMat);
      outerCheek.position.z = 0.138;
      outerCheek.traverse(c => { if (c.isMesh) c.userData.isAccentMat = true; });

      const innerCheek = buildArcBlock(0.53, 0.99, 0.095, 0.46, 18, accentMat);
      innerCheek.position.z = -0.138;
      innerCheek.traverse(c => { if (c.isMesh) c.userData.isAccentMat = true; });

      const calBridge = buildArcBlock(0.925, 1.005, 0.372, 0.44, 18, accentMat);
      calBridge.traverse(c => { if (c.isMesh) c.userData.isAccentMat = true; });

      [-0.27, 0, 0.27].forEach(ang => {
        const capR = 0.74;
        const pOut = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.070, 0.018, 24), billetSteel);
        pOut.rotation.x = Math.PI / 2;
        pOut.position.set(Math.cos(ang) * capR, Math.sin(ang) * capR, 0.192);

        const pIn = pOut.clone();
        pIn.position.z = -0.192;
        caliperGroup.add(pOut, pIn);
      });

      const crossoverPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 12), billetSteel);
      crossoverPipe.rotation.x = Math.PI / 2;
      crossoverPipe.position.set(0.94, -0.36, 0);

      caliperGroup.add(outerCheek, innerCheek, calBridge, crossoverPipe);
      this._registerExplodable(caliperGroup, [0.62, 0.24, 0.58]);

      group.add(rotorGroup, drillGroup, bellGroup, padInner, padOuter, caliperGroup);
    }

    return group;
  }

  resize() {
    if (!this.container) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate = () => {
    requestAnimationFrame(this.animate);

    if (this.camAnim) {
      this.camera.position.lerp(this.camAnim.toPos, 0.11);
      this.controls.target.lerp(this.camAnim.toTarget, 0.11);
      if (this.camera.position.distanceTo(this.camAnim.toPos) < 0.015) {
        this.camera.position.copy(this.camAnim.toPos);
        this.camAnim = null;
      }
    }

    const targetExplode = this.isExploded ? 1 : 0;
    if (Math.abs(this.explodeProgress - targetExplode) > 0.001) {
      this.explodeProgress += (targetExplode - this.explodeProgress) * 0.12;
      this.explodableParts.forEach(item => {
        item.mesh.position.copy(item.basePos).addScaledVector(item.offset, this.explodeProgress);
      });
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
