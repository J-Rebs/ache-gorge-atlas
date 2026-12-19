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
  dimerColor: number;
  disulfideColor: number;
  glycanColor: number;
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
  triadPerturbed: number;
  stericWall: number;
  roles: Record<ResidueRole, number>;
  hemiSky: number;
  hemiGround: number;
  keyLight: number;
  rimLight: number;
}

const CPK_COLORS = {
  C: 0x5c6670,
  N: 0x3050f8,
  O: 0xd92b2b,
  S: 0xd4af37,
};

const PALETTES: Record<ThemeKey, Palette> = {
  'verde-light': {
    backboneHelix: 0xc2d3c4,
    backboneSheet: 0xd8d0be,
    backboneCoil: 0xd5d8cf,
    backboneOpacity: 0.42,
    dimerColor: 0xaab9ae,
    disulfideColor: 0xc99c2e,
    glycanColor: 0xd68c45,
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
    triadPerturbed: 0xb4622b,
    stericWall: 0x6f7770,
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
    dimerColor: 0x4c5850,
    disulfideColor: 0xebd07b,
    glycanColor: 0xf0a663,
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
    triadPerturbed: 0xf4a261,
    stericWall: 0x8e9990,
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
    dimerColor: 0xb1bcc9,
    disulfideColor: 0xc79928,
    glycanColor: 0xd68c45,
    gorgeTint: 0x2c4a6e,
    gorgeOpacity: 0.13,
    ligandCarbon: 0x123356,
    ligandHighlight: 0x2b5f94,
    nitrogen: 0x235fa4, // Distinct cobalt-blue N even in Azulejo theme
    oxygen: 0x9a3d2b,
    sulfur: 0xb88628,
    water: 0x3a87b3,
    hbond: 0x266a4b,
    waterBridge: 0x3277a8,
    piStack: 0x946218,
    cationPi: 0x7c4f99,
    triadRelay: 0xa12e2e,
    triadPerturbed: 0xb4622b,
    stericWall: 0x6c727a,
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
    dimerColor: 0x4a5766,
    disulfideColor: 0xe8c17c,
    glycanColor: 0xf0a663,
    gorgeTint: 0x8cb8ef,
    gorgeOpacity: 0.11,
    ligandCarbon: 0x9dc4f5,
    ligandHighlight: 0xcde3ff,
    nitrogen: 0x6ba6ff,
    oxygen: 0xf09286,
    sulfur: 0xe8c17c,
    water: 0x6ec3eb,
    hbond: 0x90d5ae,
    waterBridge: 0x6ec3eb,
    piStack: 0xe8c17c,
    cationPi: 0xc5a2eb,
    triadRelay: 0xff8d87,
    triadPerturbed: 0xf4a261,
    stericWall: 0x8d95a0,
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

const ALL_INTERACTION_TYPES: InteractionType[] = [
  'hbond',
  'water_bridge',
  'pi_stack',
  'cation_pi',
  'triad_relay',
  'triad_perturbed',
  'steric_wall',
];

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
  kind: 'residue' | 'water' | 'distance' | 'charge';
  worldPos: THREE.Vector3;
  el: HTMLButtonElement;
  visible: boolean;
  selection?: SceneSelection;
}

interface ResidueGroupBundle {
  record: ResidueRecord;
  group: THREE.Group;
  atomEntries: { elem: string; mat: THREE.MeshStandardMaterial }[];
  bondEntries: { mat: THREE.MeshStandardMaterial }[];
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
  private dimerGroup = new THREE.Group();
  private ptmGroupA = new THREE.Group();
  private ptmGroupB = new THREE.Group();
  private gorgeGroup = new THREE.Group();
  private residueGroup = new THREE.Group();
  private ligandGroup = new THREE.Group();
  private waterGroup = new THREE.Group();
  private interactionGroup = new THREE.Group();

  private backboneMats: { ss: 'H' | 'E' | 'C'; mat: THREE.MeshPhysicalMaterial }[] = [];
  private dimerMat: THREE.MeshPhysicalMaterial | null = null;
  private disulfideMats: THREE.MeshStandardMaterial[] = [];
  private glycanMats: { mat: THREE.MeshStandardMaterial; elem: string }[] = [];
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
    showDimer: false,
    showPtms: false,
    cpkColors: false,
  };
  private highlightedResidues = new Set<string>();
  private highlightedMoieties = new Set<MoietyId>(['indanone', 'piperidine', 'benzyl']);
  private activeInteractionTypes = new Set<InteractionType>(ALL_INTERACTION_TYPES);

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
    this.controls.maxDistance = 135;
    this.controls.addEventListener('start', () => {
      this.animActive = false;
    });

    this.hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xcfdac8, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e2, 1.45);
    this.keyLight.position.set(22, 34, 28);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x85d8a7, 0.85);
    this.rimLight.position.set(-28, -12, -24);
    this.scene.add(this.rimLight);

    this.scene.add(this.dimerGroup);
    this.scene.add(this.backboneGroup);
    this.scene.add(this.ptmGroupA);
    this.scene.add(this.ptmGroupB);
    this.scene.add(this.gorgeGroup);
    this.scene.add(this.residueGroup);
    this.scene.add(this.ligandGroup);
    this.scene.add(this.waterGroup);
    this.scene.add(this.interactionGroup);

    this.buildBackbone();
    this.buildDimer();
    this.buildPtms();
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

  private prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  /** Compute an in-plane perpendicular direction for double/aromatic bond offsets using a local reference point (e.g., ring centroid or bonded neighbor). */
  private computeBondPlanePerp(p1: THREE.Vector3, p2: THREE.Vector3, planeRef?: THREE.Vector3): THREE.Vector3 {
    const axis = new THREE.Vector3().subVectors(p2, p1).normalize();
    if (planeRef) {
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const toRef = new THREE.Vector3().subVectors(planeRef, mid);
      // Project toRef perpendicular to bond axis so secondary rail points INTO the ring / in the molecular plane
      toRef.addScaledVector(axis, -toRef.dot(axis));
      if (toRef.lengthSq() > 1e-4) return toRef.normalize();
    }
    const up = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    return new THREE.Vector3().crossVectors(axis, up).normalize();
  }

  /** Build single, double (parallel twin cylinders), or aromatic (core + 3-segment dashed in-plane rail) bond geometry. */
  private addTypedBond(
    parent: THREE.Group,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
    order: number,
    mat: THREE.Material,
    selection?: SceneSelection,
    planeRef?: THREE.Vector3,
  ): void {
    const axis = new THREE.Vector3().subVectors(p2, p1).normalize();
    const perp = this.computeBondPlanePerp(p1, p2, planeRef);

    const attach = (m: THREE.Mesh) => {
      if (selection) {
        m.userData.selection = selection;
        this.pickables.push(m);
      }
      parent.add(m);
    };

    if (order >= 2) {
      const off = radius * 0.85;
      const a1 = p1.clone().addScaledVector(perp, off);
      const b1 = p2.clone().addScaledVector(perp, off);
      const a2 = p1.clone().addScaledVector(perp, -off);
      const b2 = p2.clone().addScaledVector(perp, -off);
      attach(this.buildCylinderBetween(a1, b1, radius * 0.65, mat, 8));
      attach(this.buildCylinderBetween(a2, b2, radius * 0.65, mat, 8));
      return;
    }

    // Main bond shaft
    attach(this.buildCylinderBetween(p1, p2, radius * (order === 1.5 ? 0.88 : 1.0), mat, 10));

    // Coplanar dashed secondary rail (3 segments) pointing toward the ring interior
    if (order === 1.5) {
      const off = radius * 1.18;
      const len = p1.distanceTo(p2);
      const segRanges: [number, number][] = [
        [0.14, 0.30],
        [0.42, 0.58],
        [0.70, 0.86],
      ];
      for (const [t0, t1] of segRanges) {
        const a = p1.clone().addScaledVector(axis, len * t0).addScaledVector(perp, off);
        const b = p1.clone().addScaledVector(axis, len * t1).addScaledVector(perp, off);
        attach(this.buildCylinderBetween(a, b, radius * 0.36, mat, 6));
      }
    }
  }

  /** Split a backbone Cα trace into contiguous segments, breaking across missing loops (REMARK 465). */
  private splitContiguousSegments<T extends { resi: number; pos: Vec3 }>(pts: T[]): { segments: T[][]; gaps: [T, T][] } {
    const segments: T[][] = [];
    const gaps: [T, T][] = [];
    if (pts.length === 0) return { segments, gaps };
    let cur: T[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const next = pts[i];
      const d = this.toVec3(prev.pos).distanceTo(this.toVec3(next.pos));
      if (next.resi !== prev.resi + 1 || d > 4.5) {
        segments.push(cur);
        gaps.push([prev, next]);
        cur = [next];
      } else {
        cur.push(next);
      }
    }
    if (cur.length > 0) segments.push(cur);
    return { segments, gaps };
  }

  private addLoopGapDash(parent: THREE.Group, p1: THREE.Vector3, p2: THREE.Vector3, color: number, opacity: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const len = p1.distanceTo(p2);
    const steps = Math.max(3, Math.round(len / 0.9));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = Math.min(1, t0 + 0.5 / steps);
      const a = new THREE.Vector3().lerpVectors(p1, p2, t0);
      const b = new THREE.Vector3().lerpVectors(p1, p2, t1);
      parent.add(this.buildCylinderBetween(a, b, 0.09, mat, 5));
    }
  }

  private buildBackbone(): void {
    const pal = PALETTES[this.theme];
    const pts = this.data.backbone;
    if (pts.length < 4) return;

    const { segments, gaps } = this.splitContiguousSegments(pts);
    for (const seg of segments) {
      let runStart = 0;
      while (runStart < seg.length - 1) {
        const ss = seg[runStart].ss;
        let runEnd = runStart + 1;
        while (runEnd < seg.length - 1 && seg[runEnd].ss === ss) {
          runEnd++;
        }
        const slice = seg.slice(Math.max(0, runStart - 1), Math.min(seg.length, runEnd + 2));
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
          this.backboneGroup.add(new THREE.Mesh(tube, mat));
          this.backboneMats.push({ ss, mat });
        }
        runStart = runEnd;
      }
    }
    for (const [gA, gB] of gaps) {
      this.addLoopGapDash(this.backboneGroup, this.toVec3(gA.pos), this.toVec3(gB.pos), pal.backboneCoil, 0.35);
    }
  }

  private buildDimer(): void {
    const pts = this.data.dimerBackbone ?? [];
    if (pts.length < 4) return;
    const pal = PALETTES[this.theme];
    this.dimerMat = new THREE.MeshPhysicalMaterial({
      color: pal.dimerColor,
      roughness: 0.78,
      metalness: 0.0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const { segments, gaps } = this.splitContiguousSegments(pts);
    for (const seg of segments) {
      if (seg.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(seg.map((p) => this.toVec3(p.pos)), false, 'catmullrom', 0.5);
      const tube = new THREE.TubeGeometry(curve, Math.min(900, Math.max(8, seg.length * 2)), 0.34, 6, false);
      this.dimerGroup.add(new THREE.Mesh(tube, this.dimerMat));
    }
    for (const [gA, gB] of gaps) {
      this.addLoopGapDash(this.dimerGroup, this.toVec3(gA.pos), this.toVec3(gB.pos), pal.dimerColor, 0.2);
    }
    this.dimerGroup.visible = false;
  }

  private buildPtms(): void {
    const pal = PALETTES[this.theme];
    const ssGeom = new THREE.SphereGeometry(0.46, 14, 14);
    for (const ds of this.data.disulfides ?? []) {
      const parentChain = ds.parentChain ?? 'A';
      const targetGroup = parentChain === 'B' ? this.ptmGroupB : this.ptmGroupA;
      const mat = new THREE.MeshStandardMaterial({
        color: pal.disulfideColor,
        roughness: 0.3,
        metalness: 0.28,
      });
      const p1 = this.toVec3(ds.p1);
      const p2 = this.toVec3(ds.p2);
      const sel: SceneSelection = {
        kind: 'residue',
        id: ds.id,
        title: `${ds.resA}–${ds.resB} Disulfide (Chain ${parentChain})`,
        badge: `S–S · ${ds.distance.toFixed(2)} Å`,
        note: 'Conserved intramolecular disulfide bond stabilizing the α/β-hydrolase fold of human AChE.',
      };
      const s1 = new THREE.Mesh(ssGeom, mat);
      s1.position.copy(p1);
      s1.userData.selection = sel;
      const s2 = new THREE.Mesh(ssGeom, mat);
      s2.position.copy(p2);
      s2.userData.selection = sel;
      const cyl = this.buildCylinderBetween(p1, p2, 0.2, mat, 10);
      cyl.userData.selection = sel;
      targetGroup.add(s1, s2, cyl);
      this.pickables.push(s1, s2, cyl);
      this.disulfideMats.push(mat);
    }

    const glycanSphereGeom = new THREE.SphereGeometry(0.24, 14, 14);
    const glycanHetSphereGeom = new THREE.SphereGeometry(0.28, 16, 16);
    const makeGlycanMat = (elem = 'C'): THREE.MeshStandardMaterial => {
      const mat = new THREE.MeshStandardMaterial({
        color: this.elementColor(elem, pal.glycanColor, pal),
        roughness: 0.35,
        metalness: 0.08,
        transparent: true,
        opacity: 0.85,
      });
      this.glycanMats.push({ mat, elem });
      return mat;
    };

    for (const g of this.data.glycans ?? []) {
      const parentChain = g.parentChain ?? 'A';
      const targetGroup = parentChain === 'B' ? this.ptmGroupB : this.ptmGroupA;
      const selection: SceneSelection = {
        kind: 'residue',
        id: g.id,
        title: `N-Glycan · ${g.name}`,
        badge: `${g.attachedResidue || `Chain ${g.chain}`} · ${g.atomCount} atoms`,
        note: 'Resolved monosaccharide from PDB 4EY7 LINK records (glycosylation requires eukaryotic expression such as HEK-293 cells).',
      };
      const atomMats = new Map<string, THREE.MeshStandardMaterial>();
      const bondMat = makeGlycanMat();
      for (const atom of g.atoms) {
        if (!atomMats.has(atom.elem)) atomMats.set(atom.elem, makeGlycanMat(atom.elem));
        const mesh = new THREE.Mesh(atom.elem === 'C' ? glycanSphereGeom : glycanHetSphereGeom, atomMats.get(atom.elem)!);
        mesh.position.set(...atom.pos);
        mesh.userData.selection = selection;
        targetGroup.add(mesh);
        this.pickables.push(mesh);
      }
      for (const [i, j, order] of g.bonds) {
        let planeRef: THREE.Vector3 | undefined;
        if (order >= 2) {
          const refAtom = g.atoms.find((a) => a.name === 'N2') ?? g.atoms.find((a) => a.name === 'C8');
          if (refAtom) planeRef = this.toVec3(refAtom.pos);
        }
        this.addTypedBond(
          targetGroup,
          this.toVec3(g.atoms[i].pos),
          this.toVec3(g.atoms[j].pos),
          0.09,
          order ?? 1,
          bondMat,
          selection,
          planeRef,
        );
      }
    }

    for (const link of this.data.glycanLinks ?? []) {
      const targetGroup = link.parentChain === 'B' ? this.ptmGroupB : this.ptmGroupA;
      const mat = makeGlycanMat();
      const mesh = this.buildCylinderBetween(this.toVec3(link.p1), this.toVec3(link.p2), 0.11, mat, 8);
      mesh.userData.selection = {
        kind: 'residue',
        id: link.id,
        title: link.kind === 'asn' ? 'N-glycosidic Asn–sugar bond' : 'Glycosidic sugar–sugar bond',
        badge: `${link.distance.toFixed(2)} Å · ${link.from} ↔ ${link.to}`,
        note: 'Covalent connection read directly from the PDB 4EY7 LINK record.',
      } satisfies SceneSelection;
      targetGroup.add(mesh);
      this.pickables.push(mesh);
    }
    this.ptmGroupA.visible = false;
    this.ptmGroupB.visible = false;
  }

  private buildGorgeTunnel(): void {
    const pal = PALETTES[this.theme];
    const curve = new THREE.CatmullRomCurve3(this.data.gorgeAxis.map((p) => this.toVec3(p)));
    const segments = 56;
    const radial = 24;
    const frames = curve.computeFrenetFrames(segments, false);
    const positions: number[] = [];
    const indices: number[] = [];

    // Protein-atom clearance: clamp radius so the guide never swallows residue atoms (vdW ~1.7 Å).
    const wallAtoms: THREE.Vector3[] = [];
    for (const res of this.data.residues) {
      for (const a of res.atoms) wallAtoms.push(this.toVec3(a.pos));
    }

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPointAt(t);
      // Schematic illustrative guide along the active-site axis (not a CAVER/HOLE solvent-excluded surface)
      const rFormula = 2.8 * Math.pow(1 - t, 1.5) + 1.9 + Math.sin(t * Math.PI * 1.1) * -0.35 + (t > 0.78 ? (t - 0.78) * 2.5 : 0);
      let minD = Infinity;
      for (const w of wallAtoms) minD = Math.min(minD, p.distanceTo(w));
      const r = Math.max(0.5, Math.min(rFormula, minD - 1.7));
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
    this.gorgeGroup.add(new THREE.Mesh(geom, this.gorgeMat));
  }

  private elementColor(elem: string, carbonFallback: number, pal: Palette): number {
    if (this.layers.cpkColors) {
      if (elem === 'N') return CPK_COLORS.N;
      if (elem === 'O') return CPK_COLORS.O;
      if (elem === 'S') return CPK_COLORS.S;
      return CPK_COLORS.C;
    }
    if (elem === 'N') return pal.nitrogen;
    if (elem === 'O') return pal.oxygen;
    if (elem === 'S') return pal.sulfur;
    return carbonFallback;
  }

  private buildResidues(): void {
    const pal = PALETTES[this.theme];
    const sphereGeom = new THREE.SphereGeometry(0.24, 14, 14);
    const hetSphereGeom = new THREE.SphereGeometry(0.28, 16, 16);
    const aromaticRings: Record<string, Set<string>[]> = {
      PHE: [new Set(['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'])],
      TYR: [new Set(['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'])],
      TRP: [
        new Set(['CG', 'CD1', 'NE1', 'CE2', 'CD2']),
        new Set(['CD2', 'CE2', 'CZ2', 'CH2', 'CZ3', 'CE3']),
      ],
      HIS: [new Set(['CG', 'ND1', 'CD2', 'CE1', 'NE2'])],
    };
    const ringCentroid = (res: ResidueRecord, ring: Set<string>): THREE.Vector3 | undefined => {
      const pts = res.atoms.filter((a) => ring.has(a.name)).map((a) => this.toVec3(a.pos));
      if (pts.length === 0) return undefined;
      const center = new THREE.Vector3();
      pts.forEach((p) => center.add(p));
      return center.divideScalar(pts.length);
    };

    for (const res of this.data.residues) {
      const group = new THREE.Group();
      const atomEntries: { elem: string; mat: THREE.MeshStandardMaterial }[] = [];
      const bondEntries: { mat: THREE.MeshStandardMaterial }[] = [];
      const roleColor = this.layers.cpkColors ? CPK_COLORS.C : pal.roles[res.role];

      const selection: SceneSelection = {
        kind: 'residue',
        id: res.id,
        title: `${res.label} (P22303: ${res.resn}${res.uniprotResi})`,
        badge: ROLE_BADGES[res.role],
        note: res.note,
      };

      res.atoms.forEach((a) => {
        const isHet = a.elem === 'N' || a.elem === 'O' || a.elem === 'S';
        const mat = new THREE.MeshStandardMaterial({
          color: this.elementColor(a.elem, roleColor, pal),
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
        atomEntries.push({ elem: a.elem, mat });
      });

      res.bonds.forEach(([i, j, order]) => {
        const ai = res.atoms[i];
        const aj = res.atoms[j];
        const mat = new THREE.MeshStandardMaterial({
          color: roleColor,
          roughness: 0.48,
          metalness: 0.04,
          transparent: true,
          opacity: 0.9,
        });
        // Use the containing ring (or the local carbonyl/carboxylate plane) for secondary rails.
        let planeRef: THREE.Vector3 | undefined;
        const isBackboneCarbonyl = (ai.name === 'C' && aj.name === 'O') || (ai.name === 'O' && aj.name === 'C');
        if (!isBackboneCarbonyl && (res.resn === 'ASP' || res.resn === 'GLU') && (order === 1.5 || order >= 2)) {
          planeRef = this.toVec3(
            res.atoms.find((a) => (res.resn === 'ASP' ? a.name === 'OD2' || a.name === 'OD1' : a.name === 'OE2' || a.name === 'OE1') && a.name !== ai.name && a.name !== aj.name)?.pos ?? res.center,
          );
        } else if (order === 1.5) {
          const ring = aromaticRings[res.resn]?.find((names) => names.has(ai.name) && names.has(aj.name));
          if (ring) planeRef = ringCentroid(res, ring);
        } else if (order >= 2) {
          if (isBackboneCarbonyl || ai.name === 'C' || aj.name === 'C') {
            const caAtom = res.atoms.find((a) => a.name === 'CA');
            if (caAtom) planeRef = this.toVec3(caAtom.pos);
          } else {
            planeRef = this.toVec3(res.center);
          }
        }
        this.addTypedBond(group, this.toVec3(ai.pos), this.toVec3(aj.pos), 0.11, order ?? 1, mat, selection, planeRef);
        bondEntries.push({ mat });
      });

      this.residueGroup.add(group);
      this.residueBundles.set(res.id, {
        record: res,
        group,
        atomEntries,
        bondEntries,
        highlighted: false,
      });

      this.addLabelAnchor(res.id, res.label, ROLE_BADGES[res.role], 'residue', this.toVec3(res.center), selection);
    }

    // Draw covalent peptide bonds connecting sequential key residues (e.g., Glu202–Ser203–Ala204, Gly121–Gly122)
    for (const ib of this.data.interResidueBonds ?? []) {
      const mat = new THREE.MeshStandardMaterial({
        color: pal.backboneCoil,
        roughness: 0.55,
        metalness: 0.02,
        transparent: true,
        opacity: 0.72,
      });
      this.residueGroup.add(this.buildCylinderBetween(this.toVec3(ib.p1), this.toVec3(ib.p2), 0.095, mat, 8));
    }
  }

  private buildLigand(): void {
    const pal = PALETTES[this.theme];
    const lig = this.data.ligand;
    const sphereC = new THREE.SphereGeometry(0.36, 20, 20);
    const sphereHet = new THREE.SphereGeometry(0.42, 20, 20);
    const moietyMap = new Map(lig.moieties.map((m) => [m.id, m]));

    // Precompute ring centroids so aromatic/carbonyl secondary rails lie strictly coplanar inside each ring
    const centroidOf = (names: Set<string>): THREE.Vector3 | undefined => {
      const pts = lig.atoms.filter((a) => names.has(a.name)).map((a) => this.toVec3(a.pos));
      if (pts.length === 0) return undefined;
      const c = new THREE.Vector3();
      pts.forEach((p) => c.add(p));
      return c.divideScalar(pts.length);
    };
    const indanoneAro = new Set(['C1', 'C2', 'C3', 'C4', 'C5', 'C6']);
    const benzylAro = new Set(['C18', 'C19', 'C20', 'C21', 'C22', 'C23']);
    const indanoneRef = centroidOf(indanoneAro);
    const benzylRef = centroidOf(benzylAro);

    lig.atoms.forEach((a) => {
      const mId: MoietyId = a.moiety ?? 'piperidine';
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

      const mInfo = moietyMap.get(mId);
      const extraTag = a.formalCharge ? ' (+1 at pH 7.4)' : a.chirality ? ` (${a.chirality}-chiral)` : '';
      const sel: SceneSelection = {
        kind: 'moiety',
        id: mId,
        title: mInfo ? mInfo.name : '(R)-Donepezil',
        badge: `E20 · ${a.name}${extraTag}`,
        note: mInfo ? mInfo.description : 'Dual-site reversible inhibitor spanning the AChE aromatic gorge.',
      };
      mesh.userData.selection = sel;

      this.ligandGroup.add(mesh);
      this.pickables.push(mesh);
      this.ligandAtoms.push({ moiety: mId, elem: a.elem, mat });

      // Crisp +1 formal charge badge on protonated piperidine N14+
      if (a.formalCharge === 1) {
        this.addLabelAnchor('charge_n14', 'N14⁺', undefined, 'charge', this.toVec3(a.pos).add(new THREE.Vector3(0, 0.72, 0)), sel);
      }
      // Explicit stereocenter badge on C8 (R)
      if (a.chirality) {
        this.addLabelAnchor('chiral_c8', `C8 (${a.chirality})`, undefined, 'charge', this.toVec3(a.pos).add(new THREE.Vector3(0, -0.78, 0)), sel);
      }
    });

    lig.bonds.forEach(([i, j, order]) => {
      const ai = lig.atoms[i];
      const aj = lig.atoms[j];
      const mId: MoietyId = ai.moiety === aj.moiety ? (ai.moiety ?? 'piperidine') : (ai.moiety ?? aj.moiety ?? 'piperidine');
      const mat = new THREE.MeshStandardMaterial({
        color: this.layers.cpkColors ? CPK_COLORS.C : pal.ligandCarbon,
        roughness: 0.24,
        metalness: 0.12,
        transparent: true,
        opacity: 1.0,
      });
      const mInfo = moietyMap.get(mId);
      const sel: SceneSelection = {
        kind: 'moiety',
        id: mId,
        title: mInfo ? mInfo.name : '(R)-Donepezil',
        badge: 'E20 · (R)-Donepezil',
        note: mInfo ? mInfo.description : 'Dual-site reversible inhibitor spanning the AChE aromatic gorge.',
      };
      let planeRef: THREE.Vector3 | undefined;
      if (indanoneAro.has(ai.name) && indanoneAro.has(aj.name)) planeRef = indanoneRef;
      else if (benzylAro.has(ai.name) && benzylAro.has(aj.name)) planeRef = benzylRef;
      else if (order >= 2) {
        const c6 = lig.atoms.find((x) => x.name === 'C6');
        if (c6) planeRef = this.toVec3(c6.pos);
      }
      this.addTypedBond(this.ligandGroup, this.toVec3(ai.pos), this.toVec3(aj.pos), 0.18, order ?? 1, mat, sel, planeRef);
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
      const sel: SceneSelection = {
        kind: 'water',
        id: w.id,
        title: `${w.id} (Chain ${w.chain})`,
        badge: w.shell === 1 ? 'Ordered Water · 1st Shell' : 'Solvent Relay · 2nd Shell',
        note: w.note,
      };
      const sphere = new THREE.Mesh(coreGeom, mat);
      sphere.position.set(...w.pos);
      sphere.userData.selection = sel;

      const haloMat = new THREE.MeshBasicMaterial({
        color: pal.water,
        transparent: true,
        opacity: w.shell === 1 ? 0.2 : 0.1,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeom, haloMat);
      halo.position.copy(sphere.position);

      this.waterGroup.add(sphere, halo);
      this.pickables.push(sphere);
      this.waterBundles.set(w.id, { record: w, mat, haloMat });

      if (w.shell === 1) {
        this.addLabelAnchor(w.id, w.id, 'water', 'water', this.toVec3(w.pos), sel);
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
      case 'triad_perturbed': return pal.triadPerturbed;
      case 'steric_wall': return pal.stericWall;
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
      const dashLen = ix.type === 'steric_wall' ? 0.18 : 0.28;
      const gapLen = ix.type === 'steric_wall' ? 0.34 : 0.22;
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
          opacity: ix.type === 'steric_wall' ? 0.52 : 0.9,
        });
        const radius = ix.type === 'pi_stack' ? 0.065 : 0.052;
        group.add(this.buildCylinderBetween(a, b, radius, mat, 6));
        dashedMats.push(mat);
      }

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

      if (['hb_phe295_o24', 'wb_n14_hoh931', 'wb_hoh931_tyr337', 'pi_indanone_trp286', 'pi_benzyl_trp86', 'tr_his447_glu334', 'tr_ser203_his447', 'tr_ser203_ala204'].includes(ix.id)) {
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const label = ix.planeDistance ? `${ix.planeDistance.toFixed(2)} Å∥` : `${ix.distance.toFixed(2)} Å`;
        this.addLabelAnchor(`dist_${ix.id}`, label, undefined, 'distance', mid);
      }
    }
  }

  private addLabelAnchor(
    id: string,
    text: string,
    sub: string | undefined,
    kind: 'residue' | 'water' | 'distance' | 'charge',
    worldPos: THREE.Vector3,
    selection?: SceneSelection,
  ): void {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `scene-label scene-label-${kind}`;
    el.textContent = text;
    if (sub && kind === 'residue') {
      const span = document.createElement('span');
      span.className = 'scene-label-sub';
      span.textContent = sub;
      el.appendChild(span);
    }
    if (selection) {
      el.setAttribute('aria-label', `Inspect ${selection.title}`);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelect?.(selection);
      });
    } else {
      el.tabIndex = -1;
      el.style.pointerEvents = 'none';
    }
    this.labelLayer.appendChild(el);
    this.labelAnchors.push({ id, text, sub, kind, worldPos, el, visible: true, selection });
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

    if (this.dimerMat) this.dimerMat.color.setHex(pal.dimerColor);
    for (const m of this.disulfideMats) m.color.setHex(pal.disulfideColor);
    for (const gm of this.glycanMats) {
      gm.mat.color.setHex(this.elementColor(gm.elem, pal.glycanColor, pal));
    }

    if (this.gorgeMat) {
      this.gorgeMat.color.setHex(pal.gorgeTint);
      this.gorgeMat.opacity = pal.gorgeOpacity;
    }

    for (const bundle of this.residueBundles.values()) {
      const roleColor = this.layers.cpkColors ? CPK_COLORS.C : pal.roles[bundle.record.role];
      for (const ae of bundle.atomEntries) {
        ae.mat.color.setHex(this.elementColor(ae.elem, roleColor, pal));
      }
      for (const be of bundle.bondEntries) {
        be.mat.color.setHex(roleColor);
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
      const roleColor = this.layers.cpkColors ? CPK_COLORS.C : pal.roles[bundle.record.role];
      for (const ae of bundle.atomEntries) {
        ae.mat.color.setHex(this.elementColor(ae.elem, roleColor, pal));
        ae.mat.opacity = active ? 0.96 : 0.2;
        ae.mat.emissive.setHex(active && hasFilter ? roleColor : 0x000000);
        ae.mat.emissiveIntensity = active && hasFilter ? 0.18 : 0;
      }
      for (const be of bundle.bondEntries) {
        be.mat.color.setHex(roleColor);
        be.mat.opacity = active ? 0.92 : 0.18;
      }
    }

    const activeMoieties = this.highlightedMoieties;
    const ligBase = this.layers.cpkColors ? CPK_COLORS.C : pal.ligandCarbon;
    const ligHi = this.layers.cpkColors ? CPK_COLORS.C : pal.ligandHighlight;
    for (const la of this.ligandAtoms) {
      const isActive = activeMoieties.has(la.moiety);
      la.mat.color.setHex(this.elementColor(la.elem, isActive ? ligHi : ligBase, pal));
      la.mat.opacity = isActive ? 1.0 : 0.34;
      la.mat.emissive.setHex(isActive && activeMoieties.size < 3 ? ligHi : 0x000000);
      la.mat.emissiveIntensity = isActive && activeMoieties.size < 3 ? 0.25 : 0;
    }
    for (const lb of this.ligandBondMats) {
      const isActive = activeMoieties.has(lb.moiety);
      lb.mat.color.setHex(isActive ? ligHi : ligBase);
      lb.mat.opacity = isActive ? 1.0 : 0.34;
      lb.mat.emissive.setHex(isActive && activeMoieties.size < 3 ? ligHi : 0x000000);
      lb.mat.emissiveIntensity = isActive && activeMoieties.size < 3 ? 0.2 : 0;
    }

    if (this.dimerMat) this.dimerMat.color.setHex(pal.dimerColor);
    for (const gm of this.glycanMats) {
      gm.mat.color.setHex(this.elementColor(gm.elem, pal.glycanColor, pal));
    }

    this.ligandGroup.visible = this.layers.showLigand;
    this.waterGroup.visible = this.layers.showWaters;
    this.gorgeGroup.visible = this.layers.showGorgeSurface;
    this.backboneGroup.visible = this.layers.showBackbone;
    this.dimerGroup.visible = this.layers.showDimer;
    this.ptmGroupA.visible = this.layers.showPtms;
    this.ptmGroupB.visible = this.layers.showPtms && this.layers.showDimer;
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

    for (const a of this.labelAnchors) {
      if (!this.layers.showLabels) {
        a.visible = false;
      } else if (a.kind === 'charge') {
        a.visible = this.layers.showLigand;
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
        a.el.style.visibility = 'hidden';
      }
    }
  }

  flyTo(pos: Vec3, target: Vec3, instant = false, durationMs = 1100): void {
    const destPos = this.toVec3(pos);
    const destTgt = this.toVec3(target);
    if (instant || this.prefersReducedMotion()) {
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
    this.activeInteractionTypes = new Set(ALL_INTERACTION_TYPES);
    this.syncHighlights();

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

  highlightMoiety(moietyId: MoietyId): void {
    this.highlightedMoieties = new Set([moietyId]);
    if (!this.layers.showLigand) this.layers.showLigand = true;
    if (moietyId === 'indanone') this.focusRegion('pas_entrance');
    else if (moietyId === 'piperidine') this.focusRegion('aromatic_gorge');
    else if (moietyId === 'benzyl') this.focusRegion('cas_choline_site');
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
    this.controls.autoRotate = enabled && !this.prefersReducedMotion();
  }

  zoomBy(factor: number): void {
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const nextDist = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, offset.length() * factor),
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
    if (sel) this.callbacks.onSelect?.(sel);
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
      const inBounds = x > 36 && x < w - 36 && y > 36 && y < h - 36;
      if (!inFront || !inBounds) {
        a.el.style.opacity = '0';
        a.el.style.visibility = 'hidden';
        continue;
      }
      const dist = this.camera.position.distanceTo(a.worldPos);
      const fade = a.kind === 'distance' ? (dist < 30 ? 0.96 : 0.0) : a.kind === 'charge' ? (dist < 38 ? 0.98 : 0.0) : dist < 56 ? 0.94 : 0.35;
      a.el.style.visibility = fade > 0.02 ? 'visible' : 'hidden';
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
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this.animFromPos, this.animToPos, e);
      this.controls.target.lerpVectors(this.animFromTarget, this.animToTarget, e);
      if (t >= 1) this.animActive = false;
    }

    if (!this.prefersReducedMotion()) {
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
    this.labelLayer.replaceChildren();
  }
}
