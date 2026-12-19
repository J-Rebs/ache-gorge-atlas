import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  AcheStructureData,
  InteractionRecord,
  InteractionType,
  MoietyId,
  ResidueRecord,
  ResidueRole,
  SceneLayersState,
  SceneSelection,
  ThemeKey,
  Vec3,
  WaterRecord,
} from '../types.ts';

interface Palette {
  backboneHelix: number;
  backboneSheet: number;
  backboneCoil: number;
  backboneOpacity: number;
  gorgeTint: number;
  gorgeOpacity: number;
  ligandCarbon: number;
  ligandHighlight: number;
  nitrogen: number;
  oxygen: number;
  sulfur: number;
  water: number;
  hbond: number;
  waterBridge: number;
  piStack: number;
  cationPi: number;
  triadRelay: number;
  roles: Record<ResidueRole, number>;
  hemiSky: number;
  hemiGround: number;
  keyLight: number;
  rimLight: number;
}

const PALETTES: Record<ThemeKey, Palette> = {
  'verde-light': {
    backboneHelix: 0xc2d3c4,
    backboneSheet: 0xd8d0be,
    backboneCoil: 0xd5d8cf,
    backboneOpacity: 0.42,
    gorgeTint: 0x3c845f,
    gorgeOpacity: 0.14,
    ligandCarbon: 0x0f5132,
    ligandHighlight: 0x1b8f5a,
    nitrogen: 0x1c4e80,
    oxygen: 0x9b3b42,
    sulfur: 0xb88b2e,
    water: 0x3f8da8,
    hbond: 0x0f6c44,
    waterBridge: 0x2c7f99,
    piStack: 0x753137,
    cationPi: 0xb87629,
    triadRelay: 0x8f2d36,
    roles: {
      pas: 0x1f6b48,
      gorge: 0x5c7f6b,
      acyl: 0x8b6a2c,
      cas: 0x24566e,
      oxyanion: 0x4b7485,
      triad: 0x8c353d,
    },
    hemiSky: 0xfffaf0,
    hemiGround: 0xcfdac8,
    keyLight: 0xfff4e2,
    rimLight: 0x85d8a7,
  },
  'verde-dark': {
    backboneHelix: 0x4b6352,
    backboneSheet: 0x59574b,
    backboneCoil: 0x3f4740,
    backboneOpacity: 0.32,
    gorgeTint: 0x6dd69d,
    gorgeOpacity: 0.11,
    ligandCarbon: 0x77e0a8,
    ligandHighlight: 0xaefad0,
    nitrogen: 0x7ab4f5,
    oxygen: 0xf28b8f,
    sulfur: 0xebd07b,
    water: 0x69c7e2,
    hbond: 0x8cd6ab,
    waterBridge: 0x69c7e2,
    piStack: 0xffb3b5,
    cationPi: 0xe8c17c,
    triadRelay: 0xff8a8f,
    roles: {
      pas: 0x78cfa0,
      gorge: 0x8fb8a1,
      acyl: 0xe0bd75,
      cas: 0x79b8d4,
      oxyanion: 0x9cd2e3,
      triad: 0xff9fa3,
    },
    hemiSky: 0xd8f3e3,
    hemiGround: 0x161c17,
    keyLight: 0xfcf6e8,
    rimLight: 0x68d49c,
  },
  'azulejo-light': {
    backboneHelix: 0xc5d2e2,
    backboneSheet: 0xd9d2c4,
    backboneCoil: 0xcfd3da,
    backboneOpacity: 0.42,
    gorgeTint: 0x2c4a6e,
    gorgeOpacity: 0.13,
    ligandCarbon: 0x123356,
    ligandHighlight: 0x2b5f94,
    nitrogen: 0x1c6950,
    oxygen: 0x9a3d2b,
    sulfur: 0xb88628,
    water: 0x3a87b3,
    hbond: 0x266a4b,
    waterBridge: 0x3277a8,
    piStack: 0x946218,
    cationPi: 0x7c4f99,
    triadRelay: 0xa12e2e,
    roles: {
      pas: 0x1c4573,
      gorge: 0x4f6d8c,
      acyl: 0x96671a,
      cas: 0x266a4b,
      oxyanion: 0x3a7ca5,
      triad: 0x9e2f2f,
    },
    hemiSky: 0xffffff,
    hemiGround: 0xd2d8e2,
    keyLight: 0xfff8eb,
    rimLight: 0x9fc4f0,
  },
  'azulejo-dark': {
    backboneHelix: 0x3f546d,
    backboneSheet: 0x5c5342,
    backboneCoil: 0x41474f,
    backboneOpacity: 0.34,
    gorgeTint: 0x8cb8ef,
    gorgeOpacity: 0.11,
    ligandCarbon: 0x9dc4f5,
    ligandHighlight: 0xcde3ff,
    nitrogen: 0x88dbb1,
    oxygen: 0xf09286,
    sulfur: 0xe8c17c,
    water: 0x6ec3eb,
    hbond: 0x90d5ae,
    waterBridge: 0x6ec3eb,
    piStack: 0xe8c17c,
    cationPi: 0xc5a2eb,
    triadRelay: 0xff8d87,
    roles: {
      pas: 0x8fb8ef,
      gorge: 0x8ba6c4,
      acyl: 0xe8c17c,
      cas: 0x88d4ab,
      oxyanion: 0x79c6e8,
      triad: 0xff9b95,
    },
    hemiSky: 0xdae8ff,
    hemiGround: 0x171b22,
    keyLight: 0xfcf6ea,
    rimLight: 0x82b2eb,
  },
};

const ROLE_BADGES: Record<ResidueRole, string> = {
  pas: 'PAS Rim',
  gorge: 'Gorge Wall',
  acyl: 'Acyl Pocket',
  cas: 'CAS Floor',
  oxyanion: 'Oxyanion Hole',
  triad: 'Catalytic Triad',
};

interface LabelAnchor {
  id: string;
  text: string;
  sub?: string;
  kind: 'residue' | 'water' | 'distance';
  worldPos: THREE.Vector3;
  el: HTMLDivElement;
  visible: boolean;
}

interface ResidueGroupBundle {
  record: ResidueRecord;
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  highlighted: boolean;
}

interface LigandAtomBundle {
  moiety: MoietyId;
  elem: string;
  mat: THREE.MeshStandardMaterial;
}

interface InteractionBundle {
  record: InteractionRecord;
  group: THREE.Group;
  dashedMats: THREE.MeshBasicMaterial[];
  discMats: THREE.MeshBasicMaterial[];
}

export interface AcheSceneCallbacks {
  onSelect?: (sel: SceneSelection) => void;
  onHover?: (sel: SceneSelection | null, clientX: number, clientY: number) => void;
}

export class AcheScene {
  private container: HTMLElement;
  private labelLayer: HTMLElement;
  private data: AcheStructureData;
  private callbacks: AcheSceneCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private backboneGroup = new THREE.Group();
  private gorgeGroup = new THREE.Group();
  private residueGroup = new THREE.Group();
  private ligandGroup = new THREE.Group();
  private waterGroup = new THREE.Group();
  private interactionGroup = new THREE.Group();

  private backboneMats: { ss: 'H' | 'E' | 'C'; mat: THREE.MeshPhysicalMaterial }[] = [];
  private gorgeMat: THREE.MeshPhysicalMaterial | null = null;
  private residueBundles = new Map<string, ResidueGroupBundle>();
  private ligandAtoms: LigandAtomBundle[] = [];
  private ligandBondMats: { moiety: MoietyId; mat: THREE.MeshStandardMaterial }[] = [];
  private waterBundles = new Map<string, { record: WaterRecord; mat: THREE.MeshPhysicalMaterial; haloMat: THREE.MeshBasicMaterial }>();
  private interactionBundles: InteractionBundle[] = [];

  private pickables: THREE.Object3D[] = [];
  private labelAnchors: LabelAnchor[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();

  private theme: ThemeKey = 'verde-light';
  private layers: SceneLayersState = {
    showLigand: true,
    showWaters: true,
    showInteractions: true,
    showGorgeSurface: true,
    showLabels: true,
    showBackbone: true,
  };
  private highlightedResidues = new Set<string>();
  private highlightedMoieties = new Set<Exclude<MoietyId, 'linker'>>(['indanone', 'piperidine', 'benzyl']);
  private activeInteractionTypes = new Set<InteractionType>(['hbond', 'water_bridge', 'pi_stack', 'cation_pi', 'triad_relay']);

  // Smooth camera transition
  private animActive = false;
  private animStart = 0;
  private animDuration = 1100;
  private animFromPos = new THREE.Vector3();
  private animToPos = new THREE.Vector3();
  private animFromTarget = new THREE.Vector3();
  private animToTarget = new THREE.Vector3();

  private clock = new THREE.Clock();
  private rafId = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(
    container: HTMLElement,
    labelLayer: HTMLElement,
    data: AcheStructureData,
    theme: ThemeKey,
    callbacks: AcheSceneCallbacks = {},
  ) {
    this.container = container;
    this.labelLayer = labelLayer;
    this.data = data;
    this.theme = theme;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 450);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.autoRotateSpeed = 0.85;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 120;
    this.controls.addEventListener('start', () => {
      this.animActive = false;
    });

    // 3-point warm studio lighting
    this.hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xcfdac8, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e2, 1.45);
    this.keyLight.position.set(22, 34, 28);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x85d8a7, 0.85);
    this.rimLight.position.set(-28, -12, -24);
    this.scene.add(this.rimLight);

    this.scene.add(this.backboneGroup);
    this.scene.add(this.gorgeGroup);
    this.scene.add(this.residueGroup);
    this.scene.add(this.ligandGroup);
    this.scene.add(this.waterGroup);
    this.scene.add(this.interactionGroup);

    this.buildBackbone();
    this.buildGorgeTunnel();
    this.buildResidues();
    this.buildLigand();
    this.buildWaters();
    this.buildInteractions();

    this.applyTheme(theme);

    const overview = this.data.regions[0];
    this.camera.position.set(...overview.cameraPos);
    this.controls.target.set(...overview.target);
    this.controls.update();
    this.focusRegion(overview.id, true);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private toVec3(v: Vec3): THREE.Vector3 {
    return new THREE.Vector3(v[0], v[1], v[2]);
  }

  private buildCylinderBetween(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
    mat: THREE.Material,
    radialSegments = 10,
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  private buildBackbone(): void {
    const pal = PALETTES[this.theme];
    const pts = this.data.backbone;
    if (pts.length < 4) return;

    // Group contiguous secondary-structure runs for distinct subtle tinting
    let runStart = 0;
    while (runStart < pts.length - 1) {
      const ss = pts[runStart].ss;
      let runEnd = runStart + 1;
      while (runEnd < pts.length - 1 && pts[runEnd].ss === ss) {
        runEnd++;
      }
      const slice = pts.slice(Math.max(0, runStart - 1), Math.min(pts.length, runEnd + 2));
      if (slice.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(slice.map((p) => this.toVec3(p.pos)), false, 'catmullrom', 0.5);
        const radius = ss === 'H' ? 0.42 : ss === 'E' ? 0.34 : 0.24;
        const tube = new THREE.TubeGeometry(curve, Math.max(8, slice.length * 4), radius, 7, false);
        const baseColor = ss === 'H' ? pal.backboneHelix : ss === 'E' ? pal.backboneSheet : pal.backboneCoil;
        const mat = new THREE.MeshPhysicalMaterial({
          color: baseColor,
          roughness: 0.72,
          metalness: 0.02,
          transparent: true,
          opacity: pal.backboneOpacity,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(tube, mat);
        this.backboneGroup.add(mesh);
        this.backboneMats.push({ ss, mat });
      }
      runStart = runEnd;
    }
  }

  private buildGorgeTunnel(): void {
    const pal = PALETTES[this.theme];
    const curve = new THREE.CatmullRomCurve3(this.data.gorgeAxis.map((p) => this.toVec3(p)));
    const segments = 56;
    const radial = 24;
    const frames = curve.computeFrenetFrames(segments, false);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPointAt(t);
      // Wide mouth at PAS (t=0), narrow aromatic bottleneck around t=0.45, chamber at CAS/triad (t=1)
      const r = 4.5 * Math.pow(1 - t, 1.8) + 2.6 + Math.sin(t * Math.PI * 1.15) * -0.55 + (t > 0.75 ? (t - 0.75) * 4.2 : 0);
      const n = frames.normals[i];
      const b = frames.binormals[i];
      for (let j = 0; j <= radial; j++) {
        const theta = (j / radial) * Math.PI * 2;
        const sin = Math.sin(theta);
        const cos = -Math.cos(theta);
        positions.push(
          p.x + r * (cos * n.x + sin * b.x),
          p.y + r * (cos * n.y + sin * b.y),
          p.z + r * (cos * n.z + sin * b.z),
        );
        uvs.push(j / radial, t);
      }
    }

    const row = radial + 1;
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    this.gorgeMat = new THREE.MeshPhysicalMaterial({
      color: pal.gorgeTint,
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: pal.gorgeOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, this.gorgeMat);
    this.gorgeGroup.add(mesh);
  }

  private elementColor(elem: string, carbonFallback: number, pal: Palette): number {
    if (elem === 'N') return pal.nitrogen;
    if (elem === 'O') return pal.oxygen;
    if (elem === 'S') return pal.sulfur;
    return carbonFallback;
  }

  private buildResidues(): void {
    const pal = PALETTES[this.theme];
    const sphereGeom = new THREE.SphereGeometry(0.24, 14, 14);
    const hetSphereGeom = new THREE.SphereGeometry(0.28, 16, 16);

    for (const res of this.data.residues) {
      const group = new THREE.Group();
      const materials: THREE.MeshStandardMaterial[] = [];
      const baseColors: THREE.Color[] = [];
      const roleColor = pal.roles[res.role];

      const selection: SceneSelection = {
        kind: 'residue',
        id: res.id,
        title: res.label,
        badge: ROLE_BADGES[res.role],
        note: res.note,
      };

      res.atoms.forEach((a) => {
        const isHet = a.elem === 'N' || a.elem === 'O' || a.elem === 'S';
        const c = new THREE.Color(this.elementColor(a.elem, roleColor, pal));
        const mat = new THREE.MeshStandardMaterial({
          color: c,
          roughness: isHet ? 0.32 : 0.44,
          metalness: 0.06,
          transparent: true,
          opacity: 0.92,
        });
        const mesh = new THREE.Mesh(isHet ? hetSphereGeom : sphereGeom, mat);
        mesh.position.set(...a.pos);
        mesh.userData.selection = selection;
        group.add(mesh);
        this.pickables.push(mesh);
        materials.push(mat);
        baseColors.push(c);
      });

      res.bonds.forEach(([i, j]) => {
        const ai = res.atoms[i];
        const aj = res.atoms[j];
        const c = new THREE.Color(roleColor);
        const mat = new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.48,
          metalness: 0.04,
          transparent: true,
          opacity: 0.9,
        });
        const cyl = this.buildCylinderBetween(this.toVec3(ai.pos), this.toVec3(aj.pos), 0.11, mat, 8);
        cyl.userData.selection = selection;
        group.add(cyl);
        this.pickables.push(cyl);
        materials.push(mat);
        baseColors.push(c);
      });

      this.residueGroup.add(group);
      this.residueBundles.set(res.id, {
        record: res,
        group,
        materials,
        baseColors,
        highlighted: false,
      });

      // Projected 2D label anchor
      this.addLabelAnchor(res.id, res.label, ROLE_BADGES[res.role], 'residue', this.toVec3(res.center));
    }
  }

  private buildLigand(): void {
    const pal = PALETTES[this.theme];
    const lig = this.data.ligand;
    const sphereC = new THREE.SphereGeometry(0.36, 20, 20);
    const sphereHet = new THREE.SphereGeometry(0.42, 20, 20);

    const moietyMap = new Map(lig.moieties.map((m) => [m.id, m]));

    lig.atoms.forEach((a) => {
      const mId = a.moiety ?? 'linker';
      const isHet = a.elem === 'N' || a.elem === 'O';
      const mat = new THREE.MeshStandardMaterial({
        color: this.elementColor(a.elem, pal.ligandCarbon, pal),
        roughness: 0.2,
        metalness: 0.14,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(isHet ? sphereHet : sphereC, mat);
      mesh.position.set(...a.pos);

      const mInfo = mId === 'linker' ? moietyMap.get('piperidine') : moietyMap.get(mId);
      mesh.userData.selection = {
        kind: 'moiety',
        id: mId,
        title: mInfo ? mInfo.name : 'Donepezil',
        badge: `E20 · ${a.name}`,
        note: mInfo ? mInfo.description : 'Dual-site reversible inhibitor spanning the AChE aromatic gorge.',
      } satisfies SceneSelection;

      this.ligandGroup.add(mesh);
      this.pickables.push(mesh);
      this.ligandAtoms.push({ moiety: mId, elem: a.elem, mat });
    });

    lig.bonds.forEach(([i, j]) => {
      const ai = lig.atoms[i];
      const aj = lig.atoms[j];
      const mId = ai.moiety === aj.moiety ? (ai.moiety ?? 'linker') : (ai.moiety ?? aj.moiety ?? 'linker');
      const mat = new THREE.MeshStandardMaterial({
        color: pal.ligandCarbon,
        roughness: 0.24,
        metalness: 0.12,
        transparent: true,
        opacity: 1.0,
      });
      const cyl = this.buildCylinderBetween(this.toVec3(ai.pos), this.toVec3(aj.pos), 0.18, mat, 12);
      const mInfo = mId === 'linker' ? moietyMap.get('piperidine') : moietyMap.get(mId);
      cyl.userData.selection = {
        kind: 'moiety',
        id: mId,
        title: mInfo ? mInfo.name : 'Donepezil',
        badge: 'E20 · Donepezil',
        note: mInfo ? mInfo.description : 'Dual-site reversible inhibitor spanning the AChE aromatic gorge.',
      } satisfies SceneSelection;

      this.ligandGroup.add(cyl);
      this.pickables.push(cyl);
      this.ligandBondMats.push({ moiety: mId, mat });
    });
  }

  private buildWaters(): void {
    const pal = PALETTES[this.theme];
    const coreGeom = new THREE.SphereGeometry(0.42, 20, 20);
    const haloGeom = new THREE.SphereGeometry(0.68, 18, 18);

    for (const w of this.data.waters) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: pal.water,
        roughness: 0.12,
        metalness: 0.04,
        transmission: 0.35,
        transparent: true,
        opacity: w.shell === 1 ? 0.92 : 0.62,
      });
      const sphere = new THREE.Mesh(coreGeom, mat);
      sphere.position.set(...w.pos);
      sphere.userData.selection = {
        kind: 'water',
        id: w.id,
        title: w.id,
        badge: w.shell === 1 ? 'Ordered Water · 1st Shell' : 'Solvent Relay · 2nd Shell',
        note: w.note,
      } satisfies SceneSelection;

      const haloMat = new THREE.MeshBasicMaterial({
        color: pal.water,
        transparent: true,
        opacity: w.shell === 1 ? 0.2 : 0.1,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeom, haloMat);
      halo.position.copy(sphere.position);

      this.waterGroup.add(sphere);
      this.waterGroup.add(halo);
      this.pickables.push(sphere);
      this.waterBundles.set(w.id, { record: w, mat, haloMat });

      if (w.shell === 1) {
        this.addLabelAnchor(w.id, w.id, 'water', 'water', this.toVec3(w.pos));
      }
    }
  }

  private interactionColor(type: InteractionType, pal: Palette): number {
    switch (type) {
      case 'hbond': return pal.hbond;
      case 'water_bridge': return pal.waterBridge;
      case 'pi_stack': return pal.piStack;
      case 'cation_pi': return pal.cationPi;
      case 'triad_relay': return pal.triadRelay;
    }
  }

  private buildInteractions(): void {
    const pal = PALETTES[this.theme];

    for (const ix of this.data.interactions) {
      const group = new THREE.Group();
      const dashedMats: THREE.MeshBasicMaterial[] = [];
      const discMats: THREE.MeshBasicMaterial[] = [];
      const color = this.interactionColor(ix.type, pal);

      const p1 = this.toVec3(ix.p1);
      const p2 = this.toVec3(ix.p2);
      const dist = p1.distanceTo(p2);
      const dashLen = 0.28;
      const gapLen = 0.22;
      const step = dashLen + gapLen;
      const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
      const count = Math.max(2, Math.floor(dist / step));

      for (let i = 0; i < count; i++) {
        const a = p1.clone().addScaledVector(dir, i * step + 0.08);
        const b = p1.clone().addScaledVector(dir, Math.min(dist - 0.06, i * step + dashLen));
        if (b.distanceTo(a) < 0.05) continue;
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.9,
        });
        const radius = ix.type === 'pi_stack' ? 0.065 : 0.055;
        const seg = this.buildCylinderBetween(a, b, radius, mat, 6);
        group.add(seg);
        dashedMats.push(mat);
      }

      // Add translucent π-stack / cation-π ring discs for dramatic visual clarity
      if (ix.type === 'pi_stack' && ix.n1 && ix.n2) {
        const discGeom = new THREE.RingGeometry(0.1, 1.32, 28);
        [
          { pos: p1, normal: this.toVec3(ix.n1) },
          { pos: p2, normal: this.toVec3(ix.n2) },
        ].forEach(({ pos, normal }) => {
          const mat = new THREE.MeshBasicMaterial({
            color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          });
          const disc = new THREE.Mesh(discGeom, mat);
          disc.position.copy(pos);
          disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.normalize());
          group.add(disc);
          discMats.push(mat);
        });
      } else if (ix.type === 'cation_pi' && ix.n2) {
        const discGeom = new THREE.RingGeometry(0.1, 1.15, 24);
        const mat = new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        });
        const disc = new THREE.Mesh(discGeom, mat);
        disc.position.copy(p2);
        disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.toVec3(ix.n2).normalize());
        group.add(disc);
        discMats.push(mat);
      }

      this.interactionGroup.add(group);
      this.interactionBundles.push({ record: ix, group, dashedMats, discMats });

      // Midpoint distance callout for major contacts
      if (['hb_phe295_o24', 'wb_n14_hoh931', 'wb_hoh931_tyr337', 'pi_indanone_trp286', 'pi_benzyl_trp86', 'triad_his447_glu334'].includes(ix.id)) {
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        this.addLabelAnchor(`dist_${ix.id}`, `${ix.distance.toFixed(2)} Å`, undefined, 'distance', mid);
      }
    }
  }

  private addLabelAnchor(
    id: string,
    text: string,
    sub: string | undefined,
    kind: 'residue' | 'water' | 'distance',
    worldPos: THREE.Vector3,
  ): void {
    const el = document.createElement('div');
    el.className = `scene-label scene-label-${kind}`;
    el.textContent = text;
    if (sub && kind === 'residue') {
      const span = document.createElement('span');
      span.className = 'scene-label-sub';
      span.textContent = sub;
      el.appendChild(span);
    }
    this.labelLayer.appendChild(el);
    this.labelAnchors.push({ id, text, sub, kind, worldPos, el, visible: true });
  }

  applyTheme(theme: ThemeKey): void {
    this.theme = theme;
    const pal = PALETTES[theme];

    this.hemiLight.color.setHex(pal.hemiSky);
    this.hemiLight.groundColor.setHex(pal.hemiGround);
    this.keyLight.color.setHex(pal.keyLight);
    this.rimLight.color.setHex(pal.rimLight);

    for (const bm of this.backboneMats) {
      const c = bm.ss === 'H' ? pal.backboneHelix : bm.ss === 'E' ? pal.backboneSheet : pal.backboneCoil;
      bm.mat.color.setHex(c);
      bm.mat.opacity = pal.backboneOpacity;
    }

    if (this.gorgeMat) {
      this.gorgeMat.color.setHex(pal.gorgeTint);
      this.gorgeMat.opacity = pal.gorgeOpacity;
    }

    for (const bundle of this.residueBundles.values()) {
      const roleColor = new THREE.Color(pal.roles[bundle.record.role]);
      bundle.record.atoms.forEach((a, idx) => {
        const c = new THREE.Color(this.elementColor(a.elem, pal.roles[bundle.record.role], pal));
        bundle.baseColors[idx] = c;
        bundle.materials[idx].color.copy(c);
      });
      const atomCount = bundle.record.atoms.length;
      for (let idx = atomCount; idx < bundle.materials.length; idx++) {
        bundle.baseColors[idx] = roleColor.clone();
        bundle.materials[idx].color.copy(roleColor);
      }
    }

    for (const wb of this.waterBundles.values()) {
      wb.mat.color.setHex(pal.water);
      wb.haloMat.color.setHex(pal.water);
    }

    for (const ib of this.interactionBundles) {
      const c = this.interactionColor(ib.record.type, pal);
      ib.dashedMats.forEach((m) => m.color.setHex(c));
      ib.discMats.forEach((m) => m.color.setHex(c));
    }

    this.syncHighlights();
  }

  private syncHighlights(): void {
    const pal = PALETTES[this.theme];
    const hasFilter = this.highlightedResidues.size > 0;

    for (const [id, bundle] of this.residueBundles) {
      const active = !hasFilter || this.highlightedResidues.has(id);
      bundle.highlighted = active;
      bundle.materials.forEach((mat) => {
        mat.opacity = active ? 0.96 : 0.22;
        mat.emissive.setHex(active && hasFilter ? pal.roles[bundle.record.role] : 0x000000);
        mat.emissiveIntensity = active && hasFilter ? 0.22 : 0;
      });
    }

    const activeMoieties = this.highlightedMoieties;
    for (const la of this.ligandAtoms) {
      const isActive = la.moiety === 'linker'
        ? activeMoieties.size > 0
        : activeMoieties.has(la.moiety);
      const base = this.elementColor(la.elem, isActive ? pal.ligandHighlight : pal.ligandCarbon, pal);
      la.mat.color.setHex(base);
      la.mat.opacity = isActive ? 1.0 : 0.34;
      la.mat.emissive.setHex(isActive && activeMoieties.size < 3 ? pal.ligandHighlight : 0x000000);
      la.mat.emissiveIntensity = isActive && activeMoieties.size < 3 ? 0.28 : 0;
    }
    for (const lb of this.ligandBondMats) {
      const isActive = lb.moiety === 'linker'
        ? activeMoieties.size > 0
        : activeMoieties.has(lb.moiety);
      lb.mat.color.setHex(isActive ? pal.ligandHighlight : pal.ligandCarbon);
      lb.mat.opacity = isActive ? 1.0 : 0.34;
      lb.mat.emissive.setHex(isActive && activeMoieties.size < 3 ? pal.ligandHighlight : 0x000000);
      lb.mat.emissiveIntensity = isActive && activeMoieties.size < 3 ? 0.22 : 0;
    }

    this.ligandGroup.visible = this.layers.showLigand;
    this.waterGroup.visible = this.layers.showWaters;
    this.gorgeGroup.visible = this.layers.showGorgeSurface;
    this.backboneGroup.visible = this.layers.showBackbone;
    this.interactionGroup.visible = this.layers.showInteractions;

    for (const ib of this.interactionBundles) {
      const typeAllowed = this.activeInteractionTypes.has(ib.record.type);
      const usesLigand = ib.record.from.startsWith('E20') || ['Indanone', 'Benzyl'].includes(ib.record.from);
      const usesWater = ib.record.type === 'water_bridge';
      ib.group.visible =
        this.layers.showInteractions &&
        typeAllowed &&
        (!usesLigand || this.layers.showLigand) &&
        (!usesWater || this.layers.showWaters);
    }

    // Update label anchor visibility
    for (const a of this.labelAnchors) {
      if (!this.layers.showLabels) {
        a.visible = false;
      } else if (a.kind === 'residue') {
        a.visible = !hasFilter || this.highlightedResidues.has(a.id);
      } else if (a.kind === 'water') {
        a.visible = this.layers.showWaters;
      } else {
        const ixId = a.id.replace(/^dist_/, '');
        const ib = this.interactionBundles.find((b) => b.record.id === ixId);
        a.visible = Boolean(ib && ib.group.visible);
      }
      if (!a.visible) {
        a.el.style.opacity = '0';
      }
    }
  }

  flyTo(pos: Vec3, target: Vec3, instant = false, durationMs = 1100): void {
    const destPos = this.toVec3(pos);
    const destTgt = this.toVec3(target);
    if (instant) {
      this.camera.position.copy(destPos);
      this.controls.target.copy(destTgt);
      this.controls.update();
      this.animActive = false;
      return;
    }
    this.animFromPos.copy(this.camera.position);
    this.animToPos.copy(destPos);
    this.animFromTarget.copy(this.controls.target);
    this.animToTarget.copy(destTgt);
    this.animDuration = durationMs;
    this.animStart = performance.now();
    this.animActive = true;
  }

  focusRegion(regionId: string, instant = false): boolean {
    const region = this.data.regions.find((r) => r.id === regionId);
    if (!region) return false;
    this.highlightedResidues = new Set(region.highlightResidues);
    this.highlightedMoieties = new Set(region.highlightMoieties);
    this.activeInteractionTypes = new Set(region.interactionTypes);
    this.syncHighlights();
    this.flyTo(region.cameraPos, region.target, instant);
    return true;
  }

  highlightResidues(residueIds: string[]): void {
    const upper = residueIds.map((r) => r.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const matched = this.data.residues
      .filter((r) => upper.includes(r.id.toUpperCase()) || upper.includes(String(r.resi)))
      .map((r) => r.id);
    if (matched.length === 0) return;

    this.highlightedResidues = new Set(matched);
    this.activeInteractionTypes = new Set(['hbond', 'water_bridge', 'pi_stack', 'cation_pi', 'triad_relay']);
    this.syncHighlights();

    // Gently frame the selected residues
    const center = new THREE.Vector3();
    for (const id of matched) {
      const b = this.residueBundles.get(id);
      if (b) center.add(this.toVec3(b.record.center));
    }
    center.divideScalar(matched.length);
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    const dist = matched.length <= 2 ? 12 : 16;
    const nextPos = center.clone().addScaledVector(dir, dist);
    this.flyTo([nextPos.x, nextPos.y, nextPos.z], [center.x, center.y, center.z]);
  }

  highlightMoiety(moietyId: Exclude<MoietyId, 'linker'>): void {
    this.highlightedMoieties = new Set([moietyId]);
    if (!this.layers.showLigand) {
      this.layers.showLigand = true;
    }
    if (moietyId === 'indanone') {
      this.focusRegion('pas_entrance');
    } else if (moietyId === 'piperidine') {
      this.focusRegion('aromatic_gorge');
    } else if (moietyId === 'benzyl') {
      this.focusRegion('cas_choline_site');
    }
  }

  setLayers(partial: Partial<SceneLayersState>): void {
    this.layers = { ...this.layers, ...partial };
    this.syncHighlights();
  }

  getLayers(): SceneLayersState {
    return { ...this.layers };
  }

  resetView(): void {
    this.focusRegion('overview');
  }

  setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  zoomBy(factor: number): void {
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const currentDist = offset.length();
    const nextDist = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, currentDist * factor),
    );
    offset.normalize().multiplyScalar(nextDist);
    const dest = this.controls.target.clone().add(offset);
    this.flyTo([dest.x, dest.y, dest.z], [this.controls.target.x, this.controls.target.y, this.controls.target.z], false, 280);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private pickAt(clientX: number, clientY: number): SceneSelection | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visiblePickables = this.pickables.filter((o) => {
      let cur: THREE.Object3D | null = o;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    const hits = this.raycaster.intersectObjects(visiblePickables, false);
    if (hits.length > 0 && hits[0].object.userData.selection) {
      return hits[0].object.userData.selection as SceneSelection;
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const sel = this.pickAt(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = sel ? 'pointer' : 'grab';
    this.callbacks.onHover?.(sel, e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 5) return;
    const sel = this.pickAt(e.clientX, e.clientY);
    if (sel) {
      this.callbacks.onSelect?.(sel);
    }
  };

  private handlePointerLeave = (): void => {
    this.callbacks.onHover?.(null, 0, 0);
  };

  private updateLabels(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const proj = new THREE.Vector3();

    for (const a of this.labelAnchors) {
      if (!a.visible) continue;
      proj.copy(a.worldPos).project(this.camera);
      const inFront = proj.z > -1 && proj.z < 1;
      const x = (proj.x * 0.5 + 0.5) * w;
      const y = (-proj.y * 0.5 + 0.5) * h;
      const inBounds = x > 40 && x < w - 40 && y > 40 && y < h - 40;
      if (!inFront || !inBounds) {
        a.el.style.opacity = '0';
        continue;
      }
      const dist = this.camera.position.distanceTo(a.worldPos);
      const fade = a.kind === 'distance' ? (dist < 30 ? 0.96 : 0.0) : dist < 56 ? 0.92 : 0.35;
      a.el.style.opacity = String(fade);
      a.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    if (this.animActive) {
      const t = Math.min(1, (now - this.animStart) / this.animDuration);
      // Cubic ease-in-out
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this.animFromPos, this.animToPos, e);
      this.controls.target.lerpVectors(this.animFromTarget, this.animToTarget, e);
      if (t >= 1) this.animActive = false;
    }

    // Subtle organic breathing on first-shell waters & π-stack discs
    const elapsed = this.clock.getElapsedTime();
    let idx = 0;
    for (const wb of this.waterBundles.values()) {
      const base = wb.record.shell === 1 ? 0.19 : 0.09;
      wb.haloMat.opacity = base + Math.sin(elapsed * 2.1 + idx) * 0.06;
      idx++;
    }
    for (const ib of this.interactionBundles) {
      ib.discMats.forEach((dm, j) => {
        dm.opacity = 0.19 + Math.sin(elapsed * 1.8 + j) * 0.05;
      });
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.labelLayer.innerHTML = '';
  }
}
