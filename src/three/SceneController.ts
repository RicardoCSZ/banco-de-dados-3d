import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  CameraPreset,
  DB,
  HighlightKind,
  Link,
  PacketColor,
  RelationId,
  Row,
  RowRef,
  Selection,
  Step,
  TableName,
  Zone,
} from '../types';
import { actions, clock, currentStep, displayedDb, getState, type State } from '../sim/store';
import { CAMERA_PRESETS, COLUMNS, HEADER_Y, PIPE_Y, ROW_H, TABLES, ZONES, ZONE_ORDER, columnX, rowY } from './layout';
import { disposeObject, makeTextSprite, panelTexture, rowTexture, setMaxAnisotropy } from './textures';
import { RELATIONS } from '../data/docs';
import { rowId } from '../data/initial';

type VisualKind = HighlightKind | 'selected' | 'related' | null;

const KIND_COLOR: Record<Exclude<VisualKind, null>, string> = {
  scan: '#22d3ee',
  match: '#22c55e',
  old: '#f97316',
  new: '#4ade80',
  insert: '#34d399',
  delete: '#ef4444',
  deleting: '#ef4444',
  error: '#ef4444',
  ref: '#a78bfa',
  selected: '#facc15',
  related: '#a78bfa',
};
const PULSING = new Set<VisualKind>(['scan', 'delete', 'error', 'insert', 'new', 'selected']);

const PACKET_COLOR: Record<PacketColor, string> = {
  data: '#38bdf8',
  sql: '#a78bfa',
  ok: '#22c55e',
  error: '#ef4444',
  result: '#facc15',
};

/** Profundidade (z) por onde os pacotes viajam, à frente dos modelos */
const PATH_Z = 1.4;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOutBack = (k: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};

interface RowObj {
  table: TableName;
  id: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  outlineMat: THREE.MeshBasicMaterial;
  kind: VisualKind;
}

interface ZoneObj {
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  glowMats: THREE.MeshStandardMaterial[];
  spinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[];
}

interface RelationObj {
  id: RelationId;
  curve: THREE.Curve<THREE.Vector3>;
  mat: THREE.MeshBasicMaterial;
  group: THREE.Group;
  dots: THREE.Mesh[];
}

interface Tween {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
  dur: number;
}

function selKey(s: Selection): string {
  if (!s) return '-';
  if (s.kind === 'row') return `r:${s.table}:${s.id}`;
  if (s.kind === 'zone') return `z:${s.zone}`;
  return `t:${s.table}`;
}

function glow(color: THREE.ColorRepresentation, intensity = 1.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, toneMapped: false });
}

export class SceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private timer = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private ro: ResizeObserver;
  private raf = 0;
  private disposed = false;

  private zones = {} as Record<Zone, ZoneObj>;
  private zonePick: THREE.Object3D[] = [];
  private tablePick: THREE.Object3D[] = [];
  private tableGroups = {} as Record<TableName, THREE.Group>;
  private tableContent = {} as Record<TableName, THREE.Group>;
  private rows: RowObj[] = [];
  private linkGroup = new THREE.Group();
  private linkMats: THREE.MeshBasicMaterial[] = [];
  private relations: RelationObj[] = [];
  private flowDots: { mesh: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; off: number }[] = [];
  private stars!: THREE.Points;

  private packet = new THREE.Group();
  private packetMat!: THREE.MeshStandardMaterial;
  private packetCube!: THREE.Mesh;
  private packetHaloMat!: THREE.MeshBasicMaterial;
  private packetLight!: THREE.PointLight;
  private packetLabel: THREE.Sprite | null = null;

  private bubble: THREE.Sprite | null = null;
  private bubbleBaseY = 6.6;
  private shield!: THREE.Mesh;
  private shieldMat!: THREE.MeshBasicMaterial;
  private scanner!: THREE.Mesh;
  private scannerMat!: THREE.MeshBasicMaterial;
  private beam: THREE.Mesh | null = null;
  private beamMat: THREE.MeshBasicMaterial | null = null;
  private userScreenMat!: THREE.MeshBasicMaterial;
  private codePanel!: THREE.Mesh;
  private codePanelMat!: THREE.MeshBasicMaterial;

  private tableKey = '';
  private stepKey = '';
  private camNonce = 0;
  private lastAutoPreset: CameraPreset | null = null;
  private lastRunId = -1;
  private tween: Tween | null = null;
  private downPos: { x: number; y: number } | null = null;
  private lastHover = 0;
  private frameNo = 0;
  private viewOff = { x: 0, y: 0 };
  private viewTarget = { x: 0, y: 0 };

  constructor(container: HTMLElement) {
    this.container = container;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.cursor = 'grab';
    container.appendChild(this.renderer.domElement);
    setMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());

    this.scene.background = new THREE.Color('#040714');
    this.scene.fog = new THREE.FogExp2('#040714', 0.011);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 500);
    const ov = CAMERA_PRESETS.overview;
    this.camera.position.set(...ov.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...ov.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 90;
    this.controls.addEventListener('start', () => {
      this.tween = null;
    });
    this.controls.update();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.75, 0.5, 0.86));
    this.composer.addPass(new OutputPass());
    this.composer.setSize(w, h);

    this.buildEnvironment();
    ZONE_ORDER.forEach((z) => (this.zones[z] = this.buildZone(z)));
    this.buildPipes();
    this.buildPacket();
    this.buildTables();
    this.buildRelations();
    this.scene.add(this.linkGroup);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointermove', this.onMove);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);

    this.raf = requestAnimationFrame(this.frame);
  }

  /* ---------------------------------------------------------------- */
  /* Construção do cenário                                              */
  /* ---------------------------------------------------------------- */

  private buildEnvironment() {
    const s = this.scene;
    s.add(new THREE.AmbientLight('#6b8cff', 0.5));
    s.add(new THREE.HemisphereLight('#8ab4ff', '#0a0f1f', 0.7));
    const dir = new THREE.DirectionalLight('#ffffff', 1.2);
    dir.position.set(10, 22, 16);
    s.add(dir);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(140, 72),
      new THREE.MeshStandardMaterial({ color: '#070d1f', metalness: 0.45, roughness: 0.7 }),
    );
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);

    const grid = new THREE.GridHelper(260, 130, '#1d4ed8', '#0f1d3d');
    const gm = grid.material as THREE.Material;
    gm.transparent = true;
    gm.opacity = 0.35;
    grid.position.y = 0.01;
    s.add(grid);

    // Plataforma da área do banco de dados (onde ficam as tabelas)
    const plat = new THREE.Mesh(
      new THREE.CylinderGeometry(17, 17.4, 0.25, 96),
      new THREE.MeshStandardMaterial({ color: '#0a1328', metalness: 0.6, roughness: 0.45 }),
    );
    plat.position.set(17, 0.12, -9);
    s.add(plat);
    const platRing = new THREE.Mesh(new THREE.TorusGeometry(17.1, 0.05, 8, 160), glow('#34d399', 0.9));
    platRing.rotation.x = Math.PI / 2;
    platRing.position.set(17, 0.26, -9);
    s.add(platRing);

    // Estrelas / partículas de fundo
    const n = 1400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 90 + Math.random() * 70;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.48;
      pos[i * 3] = r * Math.cos(th) * Math.cos(ph);
      pos[i * 3 + 1] = 4 + r * Math.sin(ph);
      pos[i * 3 + 2] = r * Math.sin(th) * Math.cos(ph);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: '#7dd3fc', size: 0.45, transparent: true, opacity: 0.8, depthWrite: false, fog: false }),
    );
    s.add(this.stars);
  }

  private buildZone(zone: Zone): ZoneObj {
    const info = ZONES[zone];
    const color = new THREE.Color(info.color);
    const g = new THREE.Group();
    g.position.set(info.x, 0, 0);
    this.scene.add(g);

    const metal = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.85, roughness: 0.32 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.3, 0.6, 64), metal);
    ped.position.y = 0.3;
    g.add(ped);
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(2.9, 64),
      new THREE.MeshStandardMaterial({ color: '#0b1226', emissive: color, emissiveIntensity: 0.1, metalness: 0.5, roughness: 0.4 }),
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.61;
    g.add(top);
    const ringMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.06, 12, 120), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.62;
    g.add(ring);

    const light = new THREE.PointLight(color, 0, 16, 2);
    light.position.set(0, 3.6, 2);
    g.add(light);

    const label = makeTextSprite(info.title, { fontSize: 76, color: info.color, sub: info.subtitle, height: 1.3 });
    label.position.set(0, 5.1, 0);
    g.add(label);

    const zo: ZoneObj = { group: g, ringMat, light, glowMats: [], spinners: [] };
    this.buildZoneModel(zone, g, color, metal, zo);

    g.traverse((o) => {
      o.userData.pick = { kind: 'zone', zone };
    });
    this.zonePick.push(g);
    return zo;
  }

  private buildZoneModel(zone: Zone, g: THREE.Group, color: THREE.Color, metal: THREE.Material, zo: ZoneObj) {
    if (zone === 'usuario') {
      const skin = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.3, roughness: 0.5, emissive: color, emissiveIntensity: 0.18 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.0, 8, 20), skin);
      body.position.set(-0.9, 1.75, -0.6);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 16), skin);
      head.position.set(-0.9, 2.95, -0.6);
      const visorMat = glow(color, 2);
      zo.glowMats.push(visorMat);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.12), visorMat);
      visor.position.set(-0.9, 3.0, -0.3);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 12), metal);
      stand.position.set(1.0, 1.2, -0.3);
      this.userScreenMat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, side: THREE.DoubleSide });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.625), this.userScreenMat);
      screen.position.set(1.0, 2.55, -0.3);
      screen.rotation.y = -0.3;
      g.add(body, head, visor, stand, screen);
      this.updateUserScreen(null, null, 0);
    }

    if (zone === 'aplicacao') {
      const server = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 2.5, 1.3),
        new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.75, roughness: 0.3 }),
      );
      server.position.set(-1.0, 1.85, -0.7);
      g.add(server);
      for (let i = 0; i < 5; i++) {
        const m = glow(color, 1.2);
        zo.glowMats.push(m);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.07, 0.03), m);
        stripe.position.set(-1.0, 0.95 + i * 0.42, -0.04);
        g.add(stripe);
      }
      const gearMat = glow(color, 1.4);
      zo.glowMats.push(gearMat);
      const gear = new THREE.Group();
      gear.add(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 8, 24), gearMat));
      for (let i = 0; i < 8; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.2), gearMat);
        const a = (i / 8) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
        tooth.rotation.z = a;
        gear.add(tooth);
      }
      gear.position.set(-1.0, 3.75, -0.7);
      g.add(gear);
      zo.spinners.push({ obj: gear, axis: 'z', speed: 0.8 });

      this.codePanelMat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, side: THREE.DoubleSide });
      this.codePanel = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.1), this.codePanelMat);
      this.codePanel.position.set(1.25, 2.6, -0.4);
      this.codePanel.rotation.y = -0.28;
      g.add(this.codePanel);
      this.updateCodePanel(null, null);
    }

    if (zone === 'sgbd') {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.3, 6), metal);
      core.position.set(0, 1.95, -0.6);
      const edgeMat = new THREE.LineBasicMaterial({ color, toneMapped: false });
      core.add(new THREE.LineSegments(new THREE.EdgesGeometry(core.geometry), edgeMat));
      g.add(core);
      zo.spinners.push({ obj: core, axis: 'y', speed: 0.25 });
      for (let i = 0; i < 2; i++) {
        const m = glow(color, 1.5);
        zo.glowMats.push(m);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75 + i * 0.3, 0.035, 8, 96), m);
        ring.position.set(0, 1.95, -0.6);
        ring.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.4);
        g.add(ring);
        zo.spinners.push({ obj: ring, axis: i ? 'y' : 'x', speed: i ? 0.9 : 0.6 });
      }
      this.shieldMat = new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      this.shield = new THREE.Mesh(new THREE.SphereGeometry(2.45, 40, 20), this.shieldMat);
      this.shield.position.set(0, 1.95, -0.6);
      g.add(this.shield);
    }

    if (zone === 'banco') {
      for (let i = 0; i < 3; i++) {
        const disk = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.62, 48), metal);
        disk.position.set(0, 1.0 + i * 0.8, -0.6);
        g.add(disk);
        const m = glow(color, 1.3);
        zo.glowMats.push(m);
        const band = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 8, 96), m);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 1.31 + i * 0.8, -0.6);
        g.add(band);
      }
    }
  }

  private buildPipes() {
    for (let i = 0; i < ZONE_ORDER.length - 1; i++) {
      const a = new THREE.Vector3(ZONES[ZONE_ORDER[i]].x + 2.65, PIPE_Y, PATH_Z);
      const b = new THREE.Vector3(ZONES[ZONE_ORDER[i + 1]].x - 2.65, PIPE_Y, PATH_Z);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 8, 0.17, 16, false),
        new THREE.MeshStandardMaterial({
          color: '#1e3a5f',
          emissive: '#0ea5e9',
          emissiveIntensity: 0.3,
          transparent: true,
          opacity: 0.4,
          metalness: 0.5,
          roughness: 0.2,
          depthWrite: false,
        }),
      );
      this.scene.add(tube);
      for (let k = 0; k < 4; k++) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), glow('#7dd3fc', 2));
        this.scene.add(dot);
        this.flowDots.push({ mesh: dot, a, b, off: k / 4 });
      }
    }
    // Ligações do ícone do banco até as tabelas (no chão)
    const from = new THREE.Vector3(ZONES.banco.x, 0.3, -1.5);
    (Object.keys(TABLES) as TableName[]).forEach((t) => {
      const L = TABLES[t];
      const to = new THREE.Vector3(L.x, 0.3, L.z + 0.8);
      const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 0.05, 0));
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 24, 0.05, 8, false),
        glow(L.color, 0.8),
      );
      this.scene.add(tube);
    });
  }

  private buildPacket() {
    this.packetMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#38bdf8', emissiveIntensity: 2.4, toneMapped: false });
    this.packetCube = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), this.packetMat);
    this.packetHaloMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 12), this.packetHaloMat);
    this.packetLight = new THREE.PointLight('#38bdf8', 12, 9, 2);
    this.packet.add(this.packetCube, halo, this.packetLight);
    this.packet.visible = false;
    this.scene.add(this.packet);

    this.scannerMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.scanner = new THREE.Mesh(new THREE.PlaneGeometry(1, ROW_H + 0.3), this.scannerMat);
    this.scanner.visible = false;
    this.scene.add(this.scanner);
  }

  private buildTables() {
    (Object.keys(TABLES) as TableName[]).forEach((t) => {
      const L = TABLES[t];
      const g = new THREE.Group();
      g.position.set(L.x, 0, L.z);
      g.rotation.y = L.rotY;
      this.scene.add(g);
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(L.width + 0.8, 0.35, 1.4),
        new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8, roughness: 0.35 }),
      );
      plinth.position.y = 0.42;
      g.add(plinth);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(L.width + 0.82, 0.05, 0.05), glow(L.color, 1.4));
      strip.position.set(0, 0.6, 0.7);
      g.add(strip);
      const content = new THREE.Group();
      g.add(content);
      g.updateMatrixWorld(true);
      this.tableGroups[t] = g;
      this.tableContent[t] = content;
    });
  }

  private buildRelations() {
    const pkTop = HEADER_Y + ROW_H / 2 + 0.02;
    (Object.keys(RELATIONS) as RelationId[]).forEach((id) => {
      const R = RELATIONS[id];
      const p0 = this.tableGroups[R.from].localToWorld(new THREE.Vector3(columnX(R.from, R.fromCol), pkTop, 0));
      const p3 = this.tableGroups[R.to].localToWorld(new THREE.Vector3(columnX(R.to, R.toCol), pkTop, 0));
      const lift = id === 'curso_matricula' ? 4.6 : 2.4;
      const curve = new THREE.CubicBezierCurve3(
        p0,
        p0.clone().add(new THREE.Vector3(0, lift, 1.2)),
        p3.clone().add(new THREE.Vector3(0, lift, 1.2)),
        p3,
      );
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: R.color, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false });
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.055, 10, false), mat));
      const one = makeTextSprite('1', { fontSize: 70, color: '#0b1220', bg: R.color, height: 0.55 });
      one.position.copy(curve.getPoint(0.05)).add(new THREE.Vector3(0, 0.45, 0));
      const many = makeTextSprite('N', { fontSize: 70, color: '#0b1220', bg: R.color, height: 0.55 });
      many.position.copy(curve.getPoint(0.95)).add(new THREE.Vector3(0, 0.45, 0));
      const mid = makeTextSprite(`${R.from} 1 : N ${R.to}`, {
        fontSize: 44,
        color: R.color,
        bg: 'rgba(2,6,23,0.8)',
        border: R.color,
        sub: `FK ${R.to}.${R.toCol}`,
        height: 0.75,
      });
      mid.position.copy(curve.getPoint(0.5)).add(new THREE.Vector3(0, 0.55, 0));
      group.add(one, many, mid);
      const dots: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: R.color, toneMapped: false, transparent: true }));
        (d.material as THREE.MeshBasicMaterial).color.multiplyScalar(2);
        dots.push(d);
        group.add(d);
      }
      this.scene.add(group);
      this.relations.push({ id, curve, mat, group, dots });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Reconstrução das tabelas (sempre que dados/etapa/seleção mudam)    */
  /* ---------------------------------------------------------------- */

  private relationsOf(db: DB, ref: RowRef): { rows: RowRef[]; links: Link[] } {
    const rows: RowRef[] = [];
    const links: Link[] = [];
    if (ref.table === 'ALUNO') {
      const a = db.ALUNO.find((x) => x.ID_ALUNO === ref.id);
      if (a) {
        rows.push({ table: 'CURSO', id: a.ID_CURSO });
        links.push({ from: ref, to: { table: 'CURSO', id: a.ID_CURSO } });
        db.MATRICULA.filter((m) => m.ID_ALUNO === a.ID_ALUNO).forEach((m) => {
          rows.push({ table: 'MATRICULA', id: m.ID_MATRICULA });
          links.push({ from: { table: 'MATRICULA', id: m.ID_MATRICULA }, to: ref });
        });
      }
    } else if (ref.table === 'CURSO') {
      db.ALUNO.filter((a) => a.ID_CURSO === ref.id).forEach((a) => {
        rows.push({ table: 'ALUNO', id: a.ID_ALUNO });
        links.push({ from: { table: 'ALUNO', id: a.ID_ALUNO }, to: ref });
      });
      db.MATRICULA.filter((m) => m.ID_CURSO === ref.id).forEach((m) => {
        rows.push({ table: 'MATRICULA', id: m.ID_MATRICULA });
        links.push({ from: { table: 'MATRICULA', id: m.ID_MATRICULA }, to: ref });
      });
    } else {
      const m = db.MATRICULA.find((x) => x.ID_MATRICULA === ref.id);
      if (m) {
        rows.push({ table: 'ALUNO', id: m.ID_ALUNO }, { table: 'CURSO', id: m.ID_CURSO });
        links.push({ from: ref, to: { table: 'ALUNO', id: m.ID_ALUNO } }, { from: ref, to: { table: 'CURSO', id: m.ID_CURSO } });
      }
    }
    return { rows, links };
  }

  private rebuildTables(s: State) {
    const db = displayedDb(s);
    const step = currentStep(s);
    const states = new Map<string, { kind: VisualKind; field?: string }>();
    const sel = s.selection;
    let selLinks: Link[] = [];
    if (sel?.kind === 'row') {
      states.set(`${sel.table}:${sel.id}`, { kind: 'selected' });
      const rel = this.relationsOf(db, sel);
      rel.rows.forEach((r) => states.set(`${r.table}:${r.id}`, { kind: 'related' }));
      selLinks = rel.links;
    }
    step?.highlights?.forEach((h) => states.set(`${h.table}:${h.id}`, { kind: h.kind, field: h.field }));

    this.rows = [];
    this.tablePick = [];
    (Object.keys(TABLES) as TableName[]).forEach((t) => {
      const content = this.tableContent[t];
      disposeObject(content);
      content.clear();
      const L = TABLES[t];
      const cols = COLUMNS[t];
      const W = L.width;
      const rows = db[t] as Row[];
      const n = rows.length;
      const isSelTable = sel?.kind === 'table' && sel.table === t;

      const top = HEADER_Y + ROW_H / 2 + 1.55;
      const bottom = (n ? rowY(n - 1) : HEADER_Y - ROW_H) - ROW_H / 2 - 0.3;
      const backGeo = new THREE.PlaneGeometry(W + 0.7, top - bottom);
      const back = new THREE.Mesh(
        backGeo,
        new THREE.MeshBasicMaterial({ color: isSelTable ? L.color : '#0a1124', transparent: true, opacity: isSelTable ? 0.22 : 0.6, depthWrite: false }),
      );
      back.position.set(0, (top + bottom) / 2, -0.1);
      const frame = new THREE.LineSegments(
        new THREE.EdgesGeometry(backGeo),
        new THREE.LineBasicMaterial({ color: L.color, transparent: true, opacity: isSelTable ? 1 : 0.55, toneMapped: false }),
      );
      frame.position.copy(back.position);
      content.add(back, frame);

      const title = makeTextSprite(`TABELA ${t}`, {
        fontSize: 64,
        color: L.color,
        sub: `${n} registro${n === 1 ? '' : 's'} · clique para detalhes`,
        height: 0.95,
      });
      title.position.set(0, HEADER_Y + 1.05, 0.05);
      title.userData.pick = { kind: 'table', table: t };
      content.add(title);
      this.tablePick.push(title);

      const header = new THREE.Mesh(
        new THREE.PlaneGeometry(W, ROW_H),
        new THREE.MeshBasicMaterial({
          map: rowTexture(cols, cols.map((c) => c.key), { width: W, height: ROW_H, header: true, accent: L.color }),
          transparent: true,
          toneMapped: false,
        }),
      );
      header.position.set(0, HEADER_Y, 0);
      header.userData.pick = { kind: 'table', table: t };
      content.add(header);
      this.tablePick.push(header);

      rows.forEach((r, i) => {
        const id = rowId(t, r);
        const st = states.get(`${t}:${id}`);
        const rec = r as unknown as Record<string, unknown>;
        const values = cols.map((c) => String(rec[c.key] ?? ''));
        const cellIdx = st?.field ? cols.findIndex((c) => c.key === st.field) : -1;
        const mat = new THREE.MeshBasicMaterial({
          map: rowTexture(cols, values, {
            width: W,
            height: ROW_H,
            accent: L.color,
            cellHighlight:
              cellIdx >= 0 ? { index: cellIdx, color: st?.kind === 'old' ? 'rgba(249,115,22,0.6)' : 'rgba(34,197,94,0.6)' } : undefined,
          }),
          transparent: true,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, ROW_H), mat);
        mesh.position.set(0, rowY(i), 0);
        const outlineMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
        const outline = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.2, ROW_H + 0.16), outlineMat);
        outline.position.z = -0.03;
        mesh.add(outline);
        mesh.userData.pick = { kind: 'row', table: t, id };
        content.add(mesh);
        this.tablePick.push(mesh);
        this.rows.push({ table: t, id, mesh, mat, outlineMat, kind: st?.kind ?? null });
      });
    });

    // Linhas que ligam registros (FK -> PK)
    disposeObject(this.linkGroup);
    this.linkGroup.clear();
    this.linkMats = [];
    const stepColor = step?.status === 'error' ? '#ef4444' : '#a78bfa';
    (step?.links ?? []).forEach((l) => this.addLink(l, stepColor));
    selLinks.forEach((l) => this.addLink(l, '#facc15'));
  }

  private cellWorld(ref: RowRef, col: string): THREE.Vector3 | null {
    const r = this.rows.find((x) => x.table === ref.table && x.id === ref.id);
    if (!r) return null;
    return this.tableGroups[ref.table].localToWorld(new THREE.Vector3(columnX(ref.table, col), r.mesh.position.y, 0.08));
  }

  private addLink(l: Link, color: string) {
    const fkCol = COLUMNS[l.from.table].find((c) => c.fk === l.to.table)?.key;
    const pkCol = COLUMNS[l.to.table].find((c) => c.pk)?.key;
    if (!fkCol || !pkCol) return;
    const a = this.cellWorld(l.from, fkCol);
    const b = this.cellWorld(l.to, pkCol);
    if (!a || !b) return;
    const curve = new THREE.CubicBezierCurve3(
      a,
      a.clone().add(new THREE.Vector3(0, 0.5, 2.4)),
      b.clone().add(new THREE.Vector3(0, 0.5, 2.4)),
      b,
    );
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    mat.color.multiplyScalar(1.4);
    this.linkGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.04, 8, false), mat));
    for (const p of [a, b]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), mat);
      dot.position.copy(p);
      this.linkGroup.add(dot);
    }
    this.linkMats.push(mat);
  }

  /* ---------------------------------------------------------------- */
  /* Mudança de etapa                                                    */
  /* ---------------------------------------------------------------- */

  private onStepChange(s: State, step: Step | null) {
    if (this.bubble) {
      this.bubble.removeFromParent();
      disposeObject(this.bubble);
      this.bubble = null;
    }
    if (step) {
      const z = ZONES[step.zone];
      const border = step.status === 'error' ? '#ef4444' : z.color;
      this.bubble = makeTextSprite(step.zoneMsg || step.title, {
        fontSize: 54,
        color: '#f8fafc',
        bg: 'rgba(2,6,23,0.88)',
        border,
        height: 0.8,
      });
      this.bubble.position.set(z.x, this.bubbleBaseY, 0);
      this.scene.add(this.bubble);
    }

    if (this.packetLabel) {
      this.packetLabel.removeFromParent();
      disposeObject(this.packetLabel);
      this.packetLabel = null;
    }
    if (step?.packet) {
      const c = PACKET_COLOR[step.packet.color];
      this.packetMat.emissive.set(c);
      this.packetHaloMat.color.set(c);
      this.packetLight.color.set(c);
      this.packetLabel = makeTextSprite(step.packet.label, {
        fontSize: 46,
        color: c,
        bg: 'rgba(2,6,23,0.9)',
        border: c,
        mono: true,
        height: 0.62,
        depthTest: false,
      });
      this.packetLabel.position.set(0, 1.05, 0);
      this.packetLabel.renderOrder = 10;
      this.packet.add(this.packetLabel);
    }

    this.updateUserScreen(s, step, s.stepIndex);
    this.updateCodePanel(s, step);
    this.codePanel.visible = s.showSQL;

    // Scanner de linhas
    if (step?.scan && step.scan.ids.length) {
      const g = this.tableGroups[step.scan.table];
      g.add(this.scanner);
      this.scanner.scale.x = TABLES[step.scan.table].width + 0.5;
      this.scanner.position.z = 0.12;
    } else {
      this.scanner.visible = false;
    }

    // Feixe do ícone do banco até a tabela em uso
    if (this.beam) {
      this.beam.removeFromParent();
      disposeObject(this.beam);
      this.beam = null;
      this.beamMat = null;
    }
    const target: TableName | undefined = step?.zone === 'banco' ? step.scan?.table ?? step.highlights?.[0]?.table : undefined;
    if (target) {
      const from = new THREE.Vector3(ZONES.banco.x, 3.4, -0.6);
      const to = this.tableGroups[target].localToWorld(new THREE.Vector3(0, 1.0, 0.3));
      const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 2.2, 0));
      this.beamMat = new THREE.MeshBasicMaterial({ color: TABLES[target].color, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });
      this.beamMat.color.multiplyScalar(1.6);
      this.beam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 32, 0.07, 8, false), this.beamMat);
      this.scene.add(this.beam);
    }

    // Câmera automática
    const runId = s.run?.id ?? -1;
    if (runId !== this.lastRunId) {
      this.lastRunId = runId;
      this.lastAutoPreset = null;
    }
    if (s.autoCamera && step) {
      const preset: CameraPreset = step.camera ?? (step.zone === 'banco' ? 'banco' : step.zone);
      if (preset !== this.lastAutoPreset) {
        this.lastAutoPreset = preset;
        this.flyTo(preset);
      }
    }
  }

  private updateUserScreen(s: State | null, step: Step | null, idx: number) {
    const run = s?.run ?? null;
    let status = { text: '● Pronto', color: '#94a3b8' };
    if (run && step) {
      const last = idx === run.steps.length - 1;
      if (last) status = run.ok ? { text: '✓ Sucesso!', color: '#4ade80' } : { text: '✗ Erro — veja a mensagem', color: '#f87171' };
      else if (step.zone === 'usuario') status = { text: '➜ Enviando…', color: '#7dd3fc' };
      else status = { text: '⏳ Processando…', color: '#fbbf24' };
    }
    const tex = panelTexture(
      [
        { text: 'SISTEMA ACADÊMICO', color: '#7dd3fc', size: 44, weight: 800 },
        { text: run ? run.label : 'Aguardando uma ação…', color: '#cbd5e1', size: 30 },
        { text: ' ', size: 10 },
        { text: status.text, color: status.color, size: 46, weight: 800 },
        ...(run && step && idx === run.steps.length - 1 ? [{ text: run.message, color: '#e2e8f0', size: 26 }] : []),
      ],
      800,
      500,
      { border: '#38bdf8' },
    );
    this.userScreenMat.map?.dispose();
    this.userScreenMat.map = tex;
    this.userScreenMat.needsUpdate = true;
  }

  private updateCodePanel(s: State | null, step: Step | null) {
    const sql = step?.sql ?? s?.run?.sql ?? '-- aguardando um comando';
    const tex = panelTexture(
      [
        { text: 'app  ›  comando SQL', color: '#a78bfa', size: 34, weight: 800 },
        { text: ' ', size: 8 },
        ...sql.split('\n').slice(0, 6).map((l) => ({ text: l, color: '#e9d5ff', size: 32, mono: true })),
      ],
      1100,
      640,
      { border: '#a78bfa' },
    );
    this.codePanelMat.map?.dispose();
    this.codePanelMat.map = tex;
    this.codePanelMat.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- */
  /* Loop por frame                                                      */
  /* ---------------------------------------------------------------- */

  private frame = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, this.timer.getDelta());
    const t = this.timer.elapsedTime;
    const s = getState();
    const step = currentStep(s);
    const p = step ? clamp01(clock.elapsed / step.duration) : 0;

    const tk = `${s.version}|${s.stepIndex}|${selKey(s.selection)}`;
    if (tk !== this.tableKey) {
      this.tableKey = tk;
      this.rebuildTables(s);
    }
    const sk = `${s.run?.id ?? 0}|${s.stepIndex}|${s.version}`;
    if (sk !== this.stepKey) {
      this.stepKey = sk;
      this.onStepChange(s, step);
    }
    this.codePanel.visible = s.showSQL;
    if (s.camera.nonce !== this.camNonce) {
      this.camNonce = s.camera.nonce;
      this.flyTo(s.camera.preset);
    }

    this.updateZones(t, dt, step, s);
    this.updatePacket(t, p, step);
    this.updateRows(t, p, step);
    this.updateRelations(t, s);

    for (const f of this.flowDots) {
      const k = (t * 0.25 + f.off) % 1;
      f.mesh.position.lerpVectors(f.a, f.b, k);
    }
    this.linkMats.forEach((m) => (m.opacity = 0.6 + 0.3 * Math.sin(t * 4)));
    if (this.beamMat) this.beamMat.opacity = 0.45 + 0.3 * Math.sin(t * 6);
    if (this.bubble) this.bubble.position.y = this.bubbleBaseY + Math.sin(t * 2) * 0.12;
    this.stars.rotation.y += dt * 0.004;

    if (this.frameNo++ % 15 === 0) this.measureFreeArea();
    this.applyViewOffset();
    this.updateTween(dt);
    this.controls.update();
    this.composer.render();
  };

  private updateZones(t: number, dt: number, step: Step | null, s: State) {
    const active = step?.zone ?? null;
    for (const z of ZONE_ORDER) {
      const zo = this.zones[z];
      const on = z === active;
      const sel = s.selection?.kind === 'zone' && s.selection.zone === z;
      const pulse = on ? 2.4 + Math.sin(t * 5) * 0.9 : sel ? 1.8 : 0.7;
      zo.ringMat.emissiveIntensity = pulse;
      zo.light.intensity = on ? 40 + Math.sin(t * 5) * 12 : sel ? 20 : 0;
      zo.glowMats.forEach((m) => (m.emissiveIntensity = on ? 2.2 + Math.sin(t * 6) * 0.6 : 1.0));
      zo.spinners.forEach((sp) => (sp.obj.rotation[sp.axis] += dt * sp.speed * (on ? 3 : 1)));
    }
    if (step?.checks && step.zone === 'sgbd') {
      const ok = step.status !== 'error';
      this.shieldMat.color.set(ok ? '#22c55e' : '#ef4444');
      this.shieldMat.opacity = 0.1 + 0.08 * (1 + Math.sin(t * 7));
      const sc = 1 + 0.03 * Math.sin(t * 7);
      this.shield.scale.set(sc, sc, sc);
    } else {
      this.shieldMat.opacity = Math.max(0, this.shieldMat.opacity - dt * 0.5);
    }
  }

  private pathPoint(path: Zone[], q: number): THREE.Vector3 {
    const pts = path.map((z) => new THREE.Vector3(ZONES[z].x, PIPE_Y, PATH_Z));
    if (pts.length === 1) return pts[0];
    const f = q * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    return pts[i].clone().lerp(pts[i + 1], f - i);
  }

  private updatePacket(t: number, p: number, step: Step | null) {
    if (!step?.packet) {
      this.packet.visible = false;
      return;
    }
    this.packet.visible = true;
    const q = easeInOut(clamp01((p - 0.08) / 0.74));
    const pos = this.pathPoint(step.packet.path, q);
    pos.y += Math.sin(t * 6) * 0.08 + 0.15;
    this.packet.position.copy(pos);
    this.packetCube.rotation.x += 0.02;
    this.packetCube.rotation.y += 0.03;
    this.packetHaloMat.opacity = 0.14 + 0.08 * Math.sin(t * 8);
  }

  private updateRows(t: number, p: number, step: Step | null) {
    const scan = step?.scan;
    let raw = -1;
    let scanLen = 0;
    if (scan && scan.ids.length) {
      scanLen = scan.ids.length;
      raw = Math.floor(p * 1.25 * scanLen);
    }
    let scannerY: number | null = null;

    for (const r of this.rows) {
      let kind = r.kind;
      let dim = false;
      if (scan && scanLen && r.table === scan.table) {
        const i = scan.ids.indexOf(r.id);
        if (i >= 0) {
          if (i < raw) {
            const hit = scan.matches.includes(r.id);
            kind = hit ? 'match' : null;
            dim = !hit;
          } else if (i === raw) {
            kind = 'scan';
            scannerY = r.mesh.position.y;
          } else {
            kind = null;
          }
        }
      }

      const color = kind ? KIND_COLOR[kind] : null;
      if (color) {
        r.outlineMat.color.set(color).multiplyScalar(1.7);
        r.outlineMat.opacity = PULSING.has(kind) ? 0.55 + 0.4 * Math.sin(t * 6) : 0.8;
      } else {
        r.outlineMat.opacity = 0;
      }
      r.mat.opacity = dim ? 0.35 : 1;
      r.mesh.position.z = kind === 'scan' || kind === 'selected' ? 0.18 : 0;

      if (kind === 'insert') {
        const e = Math.max(0.001, easeOutBack(clamp01(p / 0.35)));
        r.mesh.scale.set(e, e, 1);
      } else if (kind === 'deleting') {
        const k = clamp01((p - 0.15) / 0.6);
        r.mesh.scale.set(1 - 0.2 * k, Math.max(0.001, 1 - k), 1);
        r.mat.opacity = 1 - k;
        r.outlineMat.opacity *= 1 - k;
        r.mesh.position.z = k * 1.2;
      } else {
        r.mesh.scale.set(1, 1, 1);
      }
    }

    if (scannerY !== null) {
      this.scanner.visible = true;
      this.scanner.position.y = scannerY;
      this.scannerMat.opacity = 0.3 + 0.15 * Math.sin(t * 10);
    } else {
      this.scanner.visible = false;
    }
  }

  private updateRelations(t: number, s: State) {
    for (const r of this.relations) {
      r.group.visible = s.showRelations;
      if (!s.showRelations) continue;
      const focused = !s.focusRelation || s.focusRelation === r.id;
      r.mat.opacity = focused ? 0.85 + 0.1 * Math.sin(t * 3) : 0.1;
      r.dots.forEach((d, i) => {
        const k = (t * 0.18 + i / r.dots.length) % 1;
        d.position.copy(r.curve.getPoint(k));
        d.visible = focused;
      });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Câmera                                                              */
  /* ---------------------------------------------------------------- */

  private flyTo(preset: CameraPreset) {
    const P = CAMERA_PRESETS[preset];
    this.tween = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: new THREE.Vector3(...P.pos),
      toTarget: new THREE.Vector3(...P.target),
      t: 0,
      dur: 1.6,
    };
  }

  private updateTween(dt: number) {
    const tw = this.tween;
    if (!tw) return;
    tw.t += dt;
    const k = easeInOut(clamp01(tw.t / tw.dur));
    this.camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
    this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
    if (k >= 1) this.tween = null;
  }

  /* ---------------------------------------------------------------- */
  /* Interação (clique / hover)                                         */
  /* ---------------------------------------------------------------- */

  private pick(e: PointerEvent): Selection {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([...this.tablePick, ...this.zonePick], true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        if (o.userData.pick) return o.userData.pick as Selection;
        o = o.parent;
      }
    }
    return null;
  }

  private onDown = (e: PointerEvent) => {
    this.downPos = { x: e.clientX, y: e.clientY };
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private onUp = (e: PointerEvent) => {
    this.renderer.domElement.style.cursor = 'grab';
    if (!this.downPos) return;
    const dx = e.clientX - this.downPos.x;
    const dy = e.clientY - this.downPos.y;
    this.downPos = null;
    if (dx * dx + dy * dy > 36) return;
    actions.select(this.pick(e));
  };

  private onMove = (e: PointerEvent) => {
    if (this.downPos) return;
    const now = performance.now();
    if (now - this.lastHover < 80) return;
    this.lastHover = now;
    this.renderer.domElement.style.cursor = this.pick(e) ? 'pointer' : 'grab';
  };

  /** Mede a área livre da tela (sem painéis) para centralizar a cena nela */
  private measureFreeArea() {
    const rect = this.container.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (!w || !h) return;
    let left = 0;
    let bottom = h;
    const lp = document.getElementById('left-panel');
    if (lp) {
      const r = lp.getBoundingClientRect();
      if (r.width > 0 && r.width < w * 0.5) left = r.right - rect.left;
    }
    const dk = document.getElementById('dock-panel');
    if (dk) {
      const r = dk.getBoundingClientRect();
      if (r.height > 0) bottom = Math.max(h * 0.5, r.top - rect.top);
    }
    const top = 64;
    this.viewTarget = { x: (left + w) / 2 - w / 2, y: (top + bottom) / 2 - h / 2 };
  }

  private applyViewOffset() {
    const dx = this.viewTarget.x - this.viewOff.x;
    const dy = this.viewTarget.y - this.viewOff.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    this.viewOff.x += dx * 0.12;
    this.viewOff.y += dy * 0.12;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.setViewOffset(w, h, -this.viewOff.x, -this.viewOff.y, w, h);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, -this.viewOff.x, -this.viewOff.y, w, h);
    this.measureFreeArea();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointermove', this.onMove);
    this.controls.dispose();
    disposeObject(this.scene);
    this.composer.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
