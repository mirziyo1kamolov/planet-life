import * as THREE from "three";
import gsap from "gsap";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Lensflare, LensflareElement } from "three/examples/jsm/objects/Lensflare.js";

import {
  COUNTRIES,
  DEEP_OBJECTS,
  GALAXIES,
  PLANETS,
  SATELLITES,
  type Country,
  type PlanetId,
  type PlanetSpec,
} from "./data";
import {
  auroraTexture,
  bumpTexture,
  gasGiantTexture,
  glowSprite,
  nebulaSprite,
  ringTexture,
  rockyTexture,
  sunTexture,
} from "./textures";

export type ViewMode = "intro" | "universe" | "solar" | "earth";

export interface EngineStats {
  fps: number;
  distance: number;
  lat: number;
  lon: number;
  position: [number, number, number];
  heading: number;
  /** Flight mode telemetry */
  flying?: boolean;
  altitudeKm?: number;
  speedKmh?: number;
}

export interface EngineCallbacks {
  onStats?: (s: EngineStats) => void;
  onCountrySelect?: (c: Country | null) => void;
  onPlanetSelect?: (id: PlanetId | null) => void;
  onProgress?: (pct: number) => void;
  onReady?: () => void;
}

const EARTH_TEX = "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/";

/** Convert latitude/longitude to a unit vector in the sphere's local space. */
export function latLonToVector3(lat: number, lon: number, radius = 1) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/** Inverse of latLonToVector3 — used for the live coordinate readout. */
export function vector3ToLatLon(v: THREE.Vector3) {
  const n = v.clone().normalize();
  const lat = 90 - THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)));
  let lon = THREE.MathUtils.radToDeg(Math.atan2(n.z, -n.x)) - 180;
  while (lon < -180) lon += 360;
  while (lon > 180) lon -= 360;
  return { lat, lon };
}

interface PlanetObject {
  spec: PlanetSpec;
  pivot: THREE.Object3D;
  group: THREE.Group;
  mesh: THREE.Mesh;
  ring?: THREE.Mesh;
  angle: number;
}

/**
 * UniverseEngine — the whole Three.js world.
 *
 * Responsibilities are split into small `build*` methods so each visual system
 * (stars, galaxies, nebulae, solar system, Earth, satellites, meteors) stays
 * readable and independently tweakable.
 */
export class UniverseEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;

  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private controls!: OrbitControls;
  private clock = new THREE.Clock();
  private raf = 0;

  private planets: PlanetObject[] = [];
  private earthGroup = new THREE.Group();
  private earthMesh!: THREE.Mesh;
  private cloudMesh!: THREE.Mesh;
  private atmosphere!: THREE.Mesh;
  private auroras: THREE.Mesh[] = [];
  private moonPivot = new THREE.Group();
  private moonMesh!: THREE.Mesh;
  private satellites: { mesh: THREE.Mesh; pivot: THREE.Object3D; speed: number }[] = [];
  private markers = new THREE.Group();
  private markerMeshes: THREE.Mesh[] = [];
  private galaxyGroups: THREE.Points[] = [];
  private nebulae: THREE.Sprite[] = [];
  private starLayers: THREE.Points[] = [];
  private meteors: { line: THREE.Line; velocity: THREE.Vector3; life: number }[] = [];
  private comets: THREE.Sprite[] = [];
  private asteroids?: THREE.InstancedMesh;
  private blackHole?: THREE.Group;
  private dust?: THREE.Points;
  private sunMesh?: THREE.Mesh;

  private mode: ViewMode = "intro";
  private autoTour = false;
  private tourIndex = 0;
  private tourTimer = 0;
  private hoveredMarker: THREE.Mesh | null = null;

  /* ------------------------------------------------------------ flight mode */
  private plane?: THREE.Group;
  private flying = false;
  private flight = { lat: 41.31, lon: 69.24, alt: 0.05, heading: 90, speed: 6, roll: 0 };
  private flightInput = { turn: 0, pitch: 0, throttle: 0.35 };
  private keys = new Set<string>();

  private pointer = new THREE.Vector2();
  private downPos = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private frames = 0;
  private fpsTime = 0;
  private statTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, cb: EngineCallbacks = {}) {
    this.container = container;
    this.cb = cb;
    this.camera = new THREE.PerspectiveCamera(
      55,
      container.clientWidth / container.clientHeight,
      0.05,
      60000,
    );
    this.init();
  }

  /* ------------------------------------------------------------- bootstrap */

  private init() {
    const { clientWidth: w, clientHeight: h } = this.container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute("aria-label", "Interactive 3D universe");
    this.container.appendChild(this.renderer.domElement);

    this.scene.fog = null;

    this.camera.position.set(0, 260, 1600);

    // --- Controls: Google-Earth style momentum navigation
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.rotateSpeed = 0.42;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.6;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 20000;
    this.controls.enabled = false;

    // --- Post processing: bloom + tonemapped output
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.85, 0.62, 0.12);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.buildLights();
    this.buildStars();
    this.buildGalaxies();
    this.buildNebulae();
    this.buildBlackHoleAndQuasar();
    this.buildSpaceDust();
    this.buildSolarSystem();
    this.buildEarth();
    this.buildAsteroidBelt();
    this.buildComets();
    this.buildAirplane();

    window.addEventListener("resize", this.onResize);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("dblclick", this.onDoubleClick);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);

    this.cb.onProgress?.(100);
    this.cb.onReady?.();
    this.animate();
  }

  /* ---------------------------------------------------------------- lights */

  private sunLight = new THREE.PointLight(0xfff0d0, 6, 0, 0.9);
  private ambient = new THREE.AmbientLight(0x22304a, 0.55);
  private rimLight = new THREE.DirectionalLight(0x4a7dff, 0.35);

  private buildLights() {
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 900;
    this.scene.add(this.sunLight, this.ambient);
    this.rimLight.position.set(-600, 400, -500);
    this.scene.add(this.rimLight);
  }

  /* ----------------------------------------------------------------- stars */

  private starMaterials: THREE.ShaderMaterial[] = [];

  private buildStars() {
    const layers = [
      { count: 26000, radius: 9000, size: 9 },
      { count: 18000, radius: 16000, size: 14 },
      { count: 9000, radius: 26000, size: 22 },
    ];
    const sprite = glowSprite();

    for (const layer of layers) {
      const positions = new Float32Array(layer.count * 3);
      const colors = new Float32Array(layer.count * 3);
      const sizes = new Float32Array(layer.count);
      const phases = new Float32Array(layer.count);
      const c = new THREE.Color();

      for (let i = 0; i < layer.count; i++) {
        // Uniform distribution on a sphere shell
        const u = Math.random() * 2 - 1;
        const t = Math.random() * Math.PI * 2;
        const r = layer.radius * (0.7 + Math.random() * 0.3);
        const s = Math.sqrt(1 - u * u);
        positions[i * 3] = r * s * Math.cos(t);
        positions[i * 3 + 1] = r * u;
        positions[i * 3 + 2] = r * s * Math.sin(t);

        // Stellar classification colours (O/B blue → M red)
        const k = Math.random();
        if (k > 0.93) c.setHSL(0.6, 0.75, 0.8);
        else if (k > 0.82) c.setHSL(0.08, 0.7, 0.72);
        else if (k > 0.6) c.setHSL(0.13, 0.5, 0.85);
        else c.setHSL(0.58, 0.12, 0.92);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;

        sizes[i] = layer.size * (0.35 + Math.random() * 1.1);
        phases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
      geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uMap: { value: sprite },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vColor = aColor;
            vTwinkle = 0.65 + 0.35 * sin(uTime * 1.6 + aPhase);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (320.0 / -mv.z) * vTwinkle;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vec4 tex = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(vColor * vTwinkle, tex.a * uOpacity);
            if (gl_FragColor.a < 0.01) discard;
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.scene.add(points);
      this.starLayers.push(points);
      this.starMaterials.push(mat);
    }
  }

  /* -------------------------------------------------------------- galaxies */

  private buildGalaxies() {
    const sprite = glowSprite();
    for (const g of GALAXIES) {
      const count = 22000;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const inner = new THREE.Color(g.color2);
      const outer = new THREE.Color(g.color);
      const mix = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const radius = Math.pow(Math.random(), 0.6) * g.size;
        const branch = ((i % g.arms) / g.arms) * Math.PI * 2;
        const spin = radius * 0.0032;
        const scatter = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1);
        const sx = scatter * radius * 0.16;
        const sy = scatter * radius * 0.05;
        const sz = scatter * radius * 0.16;
        positions[i * 3] = Math.cos(branch + spin) * radius + sx;
        positions[i * 3 + 1] = sy;
        positions[i * 3 + 2] = Math.sin(branch + spin) * radius + sz;
        mix.copy(inner).lerp(outer, radius / g.size);
        colors[i * 3] = mix.r;
        colors[i * 3 + 1] = mix.g;
        colors[i * 3 + 2] = mix.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size: 9,
        sizeAttenuation: true,
        map: sprite,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.position.set(...g.position);
      points.rotation.set(Math.random() * 0.8 - 0.4, Math.random() * Math.PI, Math.random() * 0.6 - 0.3);
      points.userData["id"] = g.id;
      points.frustumCulled = false;
      this.scene.add(points);
      this.galaxyGroups.push(points);
    }
  }

  /* --------------------------------------------------------------- nebulae */

  private buildNebulae() {
    DEEP_OBJECTS.filter((o) => o.kind === "Nebula").forEach((o, idx) => {
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.SpriteMaterial({
          map: nebulaSprite(o.color, idx * 7 + i),
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const s = new THREE.Sprite(mat);
        s.position.set(
          o.position[0] + (Math.random() - 0.5) * o.size * 0.7,
          o.position[1] + (Math.random() - 0.5) * o.size * 0.5,
          o.position[2] + (Math.random() - 0.5) * o.size * 0.7,
        );
        const scale = o.size * (0.8 + Math.random() * 0.9);
        s.scale.set(scale, scale, 1);
        s.userData["drift"] = Math.random() * Math.PI * 2;
        this.scene.add(s);
        this.nebulae.push(s);
      }
    });
  }

  /* ------------------------------------------------- black hole and quasar */

  private buildBlackHoleAndQuasar() {
    const bh = DEEP_OBJECTS.find((o) => o.kind === "Black Hole");
    if (bh) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(bh.size * 0.42, 48, 48),
        new THREE.MeshBasicMaterial({ color: 0x000000 }),
      );
      const disk = new THREE.Mesh(
        new THREE.RingGeometry(bh.size * 0.55, bh.size * 1.8, 128, 6),
        new THREE.MeshBasicMaterial({
          map: ringTexture(bh.color),
          side: THREE.DoubleSide,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      disk.rotation.x = Math.PI / 2.35;
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSprite("rgba(255,190,120,1)", "rgba(255,120,20,0)"),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.9,
        }),
      );
      halo.scale.setScalar(bh.size * 4);
      group.add(core, disk, halo);
      group.position.set(...bh.position);
      group.userData["disk"] = disk;
      this.scene.add(group);
      this.blackHole = group;
    }

    const q = DEEP_OBJECTS.find((o) => o.kind === "Quasar");
    if (q) {
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSprite("rgba(190,240,255,1)", "rgba(60,140,255,0)"),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.position.set(...q.position);
      glow.scale.setScalar(q.size * 7);
      this.scene.add(glow);

      // Relativistic jets
      const jetMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(q.color),
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (const dir of [1, -1]) {
        const jet = new THREE.Mesh(new THREE.ConeGeometry(q.size * 0.5, q.size * 12, 24, 1, true), jetMat);
        jet.position.set(q.position[0], q.position[1] + dir * q.size * 6, q.position[2]);
        jet.rotation.z = dir > 0 ? 0 : Math.PI;
        this.scene.add(jet);
      }
    }
  }

  /* ------------------------------------------------------------ space dust */

  private buildSpaceDust() {
    const count = 4000;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1400;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 700;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1400;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 1.4,
        color: 0x9fc3ff,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: glowSprite(),
      }),
    );
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  /* --------------------------------------------------------- solar system */

  private buildSolarSystem() {
    for (const spec of PLANETS) {
      const pivot = new THREE.Object3D();
      const group = new THREE.Group();
      pivot.add(group);
      this.scene.add(pivot);

      let mesh: THREE.Mesh;
      if (spec.id === "sun") {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(spec.radius, 96, 96),
          new THREE.MeshBasicMaterial({ map: sunTexture() }),
        );
        this.sunMesh = mesh;

        // Corona + lens flare
        const corona = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite("rgba(255,220,150,1)", "rgba(255,110,0,0)"),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        corona.scale.setScalar(spec.radius * 9);
        group.add(corona);

        const flare = new Lensflare();
        const flareTex = glowSprite("rgba(255,225,180,1)", "rgba(255,140,20,0)");
        flare.addElement(new LensflareElement(flareTex, 700, 0, new THREE.Color(0xffd9a0)));
        flare.addElement(new LensflareElement(flareTex, 60, 0.6, new THREE.Color(0x88bbff)));
        flare.addElement(new LensflareElement(flareTex, 90, 0.9, new THREE.Color(0xff9966)));
        this.sunLight.add(flare);
        group.add(this.sunLight);
      } else if (spec.id === "earth") {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 128, 128), new THREE.MeshStandardMaterial());
        this.earthGroup = group;
      } else {
        const gas = ["jupiter", "saturn", "uranus", "neptune", "venus"].includes(spec.id);
        const map = gas ? gasGiantTexture(spec.colors, spec.radius * 7) : rockyTexture(spec.colors, spec.radius * 13);
        const material = new THREE.MeshStandardMaterial({
          map,
          roughness: spec.roughness,
          metalness: 0.02,
          bumpMap: gas ? null : bumpTexture(spec.radius * 5, 512),
          bumpScale: gas ? 0 : 0.35,
        });
        mesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 72, 72), material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }

      mesh.name = spec.id;
      mesh.userData["planet"] = spec.id;
      group.add(mesh);
      group.rotation.z = THREE.MathUtils.degToRad(spec.tilt);

      // Saturn / Uranus rings
      if (spec.ring) {
        const ringGeo = new THREE.RingGeometry(spec.ring.inner, spec.ring.outer, 256, 4);
        const ring = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            map: ringTexture(spec.ring.color),
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
            opacity: 0.9,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
        this.planets.push({ spec, pivot, group, mesh, ring, angle: Math.random() * Math.PI * 2 });
      } else {
        this.planets.push({ spec, pivot, group, mesh, angle: Math.random() * Math.PI * 2 });
      }

      // Orbit guide line
      if (spec.distance > 0) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 256; i++) {
          const a = (i / 256) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * spec.distance, 0, Math.sin(a) * spec.distance));
        }
        const orbit = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x3d6ea8, transparent: true, opacity: 0.22 }),
        );
        orbit.userData["orbitLine"] = true;
        this.scene.add(orbit);
      }
    }
  }

  /* ----------------------------------------------------------------- Earth */

  private buildEarth() {
    const spec = PLANETS.find((p) => p.id === "earth")!;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const load = (file: string, srgb = true) => {
      const t = loader.load(EARTH_TEX + file);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      return t;
    };

    const dayMap = load("planets/earth_atmos_2048.jpg");
    const nightMap = load("planets/earth_lights_2048.png");
    const specMap = load("planets/earth_specular_2048.jpg", false);
    const cloudMap = load("planets/earth_clouds_1024.png");

    // --- Surface: custom shader blends day/night by sun angle, adds ocean
    //     specular reflection, rim atmospheric scattering and fresnel haze.
    const earthMat = new THREE.MeshStandardMaterial({
      map: dayMap,
      roughnessMap: specMap,
      roughness: 0.82,
      metalness: 0.08,
      bumpMap: specMap,
      bumpScale: 0.6,
    });
    earthMat.onBeforeCompile = (shader) => {
      shader.uniforms["uNight"] = { value: nightMap };
      shader.uniforms["uSunDir"] = { value: new THREE.Vector3(1, 0, 0) };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\n varying vec3 vWorldNormal;\n varying vec2 vUvE;\n varying vec3 vWPos;")
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\n vWorldNormal = normalize(mat3(modelMatrix) * normal);\n vUvE = uv;\n vWPos = (modelMatrix * vec4(position, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\n uniform sampler2D uNight;\n uniform vec3 uSunDir;\n varying vec3 vWorldNormal;\n varying vec2 vUvE;\n varying vec3 vWPos;",
        )
        .replace(
          "#include <dithering_fragment>",
          `#include <dithering_fragment>
           float sun = dot(normalize(vWorldNormal), normalize(uSunDir));
           float night = smoothstep(0.12, -0.25, sun);
           vec3 lights = texture2D(uNight, vUvE).rgb;
           gl_FragColor.rgb += lights * night * 2.1 * vec3(1.0, 0.86, 0.62);
           float rim = pow(1.0 - abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWPos))), 3.0);
           gl_FragColor.rgb += vec3(0.18, 0.42, 0.9) * rim * smoothstep(-0.4, 0.6, sun) * 0.7;`,
        );
      this.earthShader = shader;
    };

    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 160, 160), earthMat);
    this.earthMesh.castShadow = true;
    this.earthMesh.receiveShadow = true;
    this.earthMesh.name = "earth";
    this.earthMesh.userData["planet"] = "earth";

    // Replace the placeholder sphere created in buildSolarSystem
    const record = this.planets.find((p) => p.spec.id === "earth");
    if (record) {
      record.group.remove(record.mesh);
      record.mesh.geometry.dispose();
      record.group.add(this.earthMesh);
      record.mesh = this.earthMesh;
    }

    // --- Moving cloud shell
    this.cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(spec.radius * 1.012, 96, 96),
      new THREE.MeshLambertMaterial({
        map: cloudMap,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.cloudMesh.castShadow = true;
    this.earthGroup.add(this.cloudMesh);

    // --- Atmospheric scattering shell (backside fresnel)
    this.atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(spec.radius * 1.14, 96, 96),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0x4aa8ff) }, uPower: { value: 3.2 } },
        vertexShader: /* glsl */ `
          varying vec3 vNormal; varying vec3 vPos;
          void main(){ vNormal = normalize(normalMatrix * normal);
            vPos = (modelViewMatrix * vec4(position,1.0)).xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uPower;
          varying vec3 vNormal; varying vec3 vPos;
          void main(){
            float intensity = pow(1.0 - abs(dot(vNormal, normalize(-vPos))), uPower);
            gl_FragColor = vec4(uColor, 1.0) * intensity;
          }
        `,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.earthGroup.add(this.atmosphere);

    // --- Polar auroras
    const auroraMap = auroraTexture();
    for (const sign of [1, -1]) {
      const aur = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.radius * 0.46, spec.radius * 0.34, spec.radius * 0.42, 96, 1, true),
        new THREE.MeshBasicMaterial({
          map: auroraMap,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      aur.position.y = sign * spec.radius * 0.92;
      aur.scale.y = sign;
      this.earthGroup.add(aur);
      this.auroras.push(aur);
    }

    // --- Moon with its own orbit pivot
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(spec.radius * 0.27, 64, 64),
      new THREE.MeshStandardMaterial({
        map: (() => {
          const t = loader.load(EARTH_TEX + "planets/moon_1024.jpg");
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })(),
        roughness: 1,
        bumpScale: 0.4,
      }),
    );
    this.moonMesh.castShadow = true;
    this.moonMesh.receiveShadow = true;
    this.moonMesh.position.set(spec.radius * 3.2, 0, 0);
    this.moonMesh.name = "moon";
    this.moonPivot.rotation.z = THREE.MathUtils.degToRad(5.1);
    this.moonPivot.add(this.moonMesh);
    this.earthGroup.add(this.moonPivot);

    // --- Satellite constellation
    for (const s of SATELLITES) {
      const pivot = new THREE.Object3D();
      pivot.rotation.x = THREE.MathUtils.degToRad(s.inclination);
      const r = spec.radius * (1.25 + s.altitude * 0.5);
      const sat = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.03, 0.16),
        new THREE.MeshStandardMaterial({ color: s.color, emissive: new THREE.Color(s.color), emissiveIntensity: 0.6 }),
      );
      sat.position.set(r, 0, 0);
      pivot.add(sat);
      const trail = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 129 }, (_, i) => {
            const a = (i / 128) * Math.PI * 2;
            return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
          }),
        ),
        new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: 0.18 }),
      );
      pivot.add(trail);
      this.earthGroup.add(pivot);
      this.satellites.push({ mesh: sat, pivot, speed: s.speed });
    }

    // --- Country markers
    const markerGeo = new THREE.SphereGeometry(spec.radius * 0.016, 12, 12);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0x7ff0ff });
    for (const country of COUNTRIES) {
      const m = new THREE.Mesh(markerGeo, markerMat.clone());
      m.position.copy(latLonToVector3(country.lat, country.lon, spec.radius * 1.01));
      m.userData["country"] = country;
      this.markers.add(m);
      this.markerMeshes.push(m);
    }
    this.markers.visible = false;
    this.earthMesh.add(this.markers);
  }

  private earthShader: { uniforms: Record<string, { value: unknown }> } | null = null;

  /* --------------------------------------------------------- asteroid belt */

  private buildAsteroidBelt() {
    const count = 2600;
    const geo = new THREE.DodecahedronGeometry(0.35, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x7d7469, roughness: 1, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const r = 152 + Math.random() * 26;
      const a = Math.random() * Math.PI * 2;
      dummy.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 6, Math.sin(a) * r);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      dummy.scale.setScalar(0.3 + Math.random() * 1.5);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    this.asteroids = mesh;
    this.scene.add(mesh);
  }

  /* ---------------------------------------------------------------- comets */

  private buildComets() {
    for (let i = 0; i < 4; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSprite("rgba(210,245,255,1)", "rgba(90,180,255,0)"),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.scale.setScalar(14 + Math.random() * 10);
      sprite.userData["angle"] = Math.random() * Math.PI * 2;
      sprite.userData["radius"] = 220 + Math.random() * 260;
      sprite.userData["speed"] = 0.05 + Math.random() * 0.07;
      sprite.userData["tilt"] = Math.random() * 0.9 - 0.45;
      this.scene.add(sprite);
      this.comets.push(sprite);
    }
  }

  /* --------------------------------------------------------- meteor shower */

  private spawnMeteor() {
    const start = new THREE.Vector3(
      (Math.random() - 0.5) * 1600,
      200 + Math.random() * 500,
      (Math.random() - 0.5) * 1600,
    );
    const dir = new THREE.Vector3(Math.random() - 0.5, -1, Math.random() - 0.5).normalize();
    const geo = new THREE.BufferGeometry().setFromPoints([start, start.clone().addScaledVector(dir, 26)]);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xdbeaff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
    );
    this.scene.add(line);
    this.meteors.push({ line, velocity: dir.multiplyScalar(340), life: 2.6 });
  }

  /* ------------------------------------------------------------ event glue */

  private onResize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  };

  private setPointer(e: PointerEvent | MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.downPos.set(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent) => {
    this.setPointer(e);
    if (this.mode !== "earth") return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.markerMeshes, false)[0];
    const mesh = (hit?.object as THREE.Mesh) ?? null;
    if (this.hoveredMarker && this.hoveredMarker !== mesh) {
      this.hoveredMarker.scale.setScalar(1);
      this.hoveredMarker = null;
    }
    if (mesh && this.hoveredMarker !== mesh) {
      mesh.scale.setScalar(2.2);
      this.hoveredMarker = mesh;
      this.renderer.domElement.style.cursor = "pointer";
    } else if (!mesh) {
      this.renderer.domElement.style.cursor = "grab";
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (moved > 5) return; // it was a drag, not a click
    this.setPointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.mode === "earth") {
      const markerHit = this.raycaster.intersectObjects(this.markerMeshes, false)[0];
      if (markerHit) {
        this.flyToCountry(markerHit.object.userData["country"] as Country);
        return;
      }
      const surface = this.raycaster.intersectObject(this.earthMesh, false)[0];
      if (surface) {
        const local = this.earthMesh.worldToLocal(surface.point.clone());
        const { lat, lon } = vector3ToLatLon(local);
        const nearest = this.nearestCountry(lat, lon);
        if (nearest) this.flyToCountry(nearest);
        else this.cb.onCountrySelect?.(null);
      }
      return;
    }

    const meshes = this.planets.map((p) => p.mesh);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    if (hit) this.focusPlanet(hit.object.userData["planet"] as PlanetId);
  };

  private onDoubleClick = (e: MouseEvent) => {
    this.setPointer(e);
    const dir = this.camera.position.clone().sub(this.controls.target);
    const next = this.controls.target.clone().addScaledVector(dir, 0.45);
    gsap.to(this.camera.position, { x: next.x, y: next.y, z: next.z, duration: 1.1, ease: "power3.out" });
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    this.keys.add(e.key.toLowerCase());
    if (this.flying) return; // flight mode reads this.keys in its own update

    const step = this.controls.getDistance() * 0.08;
    switch (e.key) {
      case "ArrowLeft":
        this.controls.rotateLeft?.(-0.06);
        break;
      case "ArrowRight":
        this.controls.rotateLeft?.(0.06);
        break;
      case "ArrowUp":
        this.controls.rotateUp?.(0.06);
        break;
      case "ArrowDown":
        this.controls.rotateUp?.(-0.06);
        break;
      case "+":
      case "=":
        this.zoomBy(-step);
        break;
      case "-":
        this.zoomBy(step);
        break;
      case "r":
        this.setMode(this.mode === "intro" ? "universe" : this.mode);
        break;
    }
  };

  private nearestCountry(lat: number, lon: number): Country | null {
    let best: Country | null = null;
    let bestD = Infinity;
    for (const c of COUNTRIES) {
      const dLon = Math.abs(((c.lon - lon + 540) % 360) - 180);
      const d = Math.hypot(c.lat - lat, dLon);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return bestD < 22 ? best : null;
  }

  /* ------------------------------------------------------------ flight mode */

  private earthRadius() {
    return PLANETS.find((p) => p.id === "earth")!.radius;
  }

  /** A small stylised airliner parented to the Earth mesh so it rides the spin. */
  private buildAirplane() {
    const g = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial({
      color: 0xe9f2ff,
      metalness: 0.65,
      roughness: 0.28,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: 0x35b7ff,
      metalness: 0.5,
      roughness: 0.35,
      emissive: new THREE.Color(0x1d6fa8),
      emissiveIntensity: 0.6,
    });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.016, 6, 14), hull);
    body.rotation.x = Math.PI / 2;
    g.add(body);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.007, 14), hull);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -0.0145;
    g.add(nose);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0011, 0.0075), hull);
    wing.position.z = 0.0015;
    g.add(wing);

    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0012, 0.0016), trim);
    wingTip.position.set(0, 0.0002, 0.0052);
    g.add(wingTip);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.0009, 0.004), hull);
    tail.position.z = 0.0125;
    g.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.0009, 0.007, 0.005), trim);
    fin.position.set(0, 0.0035, 0.0125);
    g.add(fin);

    for (const x of [-0.009, 0.009]) {
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.006, 12), trim);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(x, -0.0018, 0.001);
      g.add(engine);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSprite("rgba(150,220,255,1)", "rgba(40,120,255,0)"),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.scale.setScalar(0.012);
      glow.position.set(x, -0.0018, 0.006);
      g.add(glow);
    }

    g.visible = false;
    this.plane = g;
    this.earthMesh.add(g);
  }

  private updateFlight(dt: number) {
    const plane = this.plane;
    if (!plane) return;
    const f = this.flight;
    const k = this.keys;

    const keyTurn = (k.has("a") || k.has("arrowleft") ? -1 : 0) + (k.has("d") || k.has("arrowright") ? 1 : 0);
    const keyPitch = (k.has("w") || k.has("arrowup") ? 1 : 0) + (k.has("s") || k.has("arrowdown") ? -1 : 0);
    const turn = THREE.MathUtils.clamp(this.flightInput.turn + keyTurn, -1, 1);
    const pitch = THREE.MathUtils.clamp(this.flightInput.pitch + keyPitch, -1, 1);
    const throttle = THREE.MathUtils.clamp(this.flightInput.throttle + (k.has("shift") ? 0.5 : 0), 0, 1);

    // Heading, bank and altitude
    f.heading = (f.heading + turn * 48 * dt + 360) % 360;
    f.roll = THREE.MathUtils.lerp(f.roll, -turn * 0.55, Math.min(1, dt * 4));
    f.alt = THREE.MathUtils.clamp(f.alt + pitch * dt * (0.06 + f.alt * 0.5), 0.012, 1.4);
    f.speed = THREE.MathUtils.lerp(f.speed, 3 + throttle * 26, Math.min(1, dt * 1.2));

    // Great-circle integration in degrees
    const step = f.speed * dt;
    const hr = THREE.MathUtils.degToRad(f.heading);
    f.lat = THREE.MathUtils.clamp(f.lat + Math.cos(hr) * step, -84, 84);
    const cosLat = Math.max(0.12, Math.cos(THREE.MathUtils.degToRad(f.lat)));
    f.lon = ((((f.lon + (Math.sin(hr) * step) / cosLat) + 180) % 360) + 360) % 360 - 180;

    // Local frame on the sphere
    const R = this.earthRadius();
    const up = latLonToVector3(f.lat, f.lon, 1);
    const north = latLonToVector3(Math.min(f.lat + 0.05, 89.9), f.lon, 1).sub(up).normalize();
    const east = north.clone().cross(up).normalize();
    const fwd = north
      .clone()
      .multiplyScalar(Math.cos(hr))
      .addScaledVector(east, Math.sin(hr))
      .normalize();

    plane.position.copy(up).multiplyScalar(R + f.alt);
    const basis = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, up);
    plane.quaternion
      .setFromRotationMatrix(basis)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), f.roll));

    // Chase camera (world space — OrbitControls is disabled while flying).
    // The look-at point is biased down toward the horizon so the planet always
    // fills the lower part of the frame, on any aspect ratio.
    const wp = plane.getWorldPosition(new THREE.Vector3());
    const wq = plane.getWorldQuaternion(new THREE.Quaternion());
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(wq);
    const upRadial = wp.clone().sub(this.earthMesh.getWorldPosition(new THREE.Vector3())).normalize();
    const d = 0.075 + f.alt * 0.32;
    const desired = wp.clone().addScaledVector(back, d).addScaledVector(upRadial, d * 0.34);
    this.camera.position.lerp(desired, 1 - Math.pow(0.0015, dt));
    this.camera.up.copy(upRadial);
    this.controls.target.copy(wp);
    this.camera.lookAt(
      wp.clone().addScaledVector(back, -d * 1.4).addScaledVector(upRadial, -d * 0.45),
    );

  }

  /** Enter / leave the airplane experience. */
  setFlight(on: boolean) {
    if (!this.plane) return;

    if (on) {
      // Reuse the normal Earth setup so every Earth layer becomes visible,
      // then take manual control of the camera.
      this.setMode("earth");
      gsap.killTweensOf(this.camera.position);
      gsap.killTweensOf(this.controls.target);

      this.flying = true;
      this.plane.visible = true;
      this.controls.enabled = false;
      this.markers.visible = true;
      this.bloom.strength = 0.5;
      // Fly close to the surface: the default near plane clips at this scale.
      this.camera.near = 0.002;
      this.camera.updateProjectionMatrix();

      const local = this.earthMesh.worldToLocal(this.camera.position.clone());
      const { lat, lon } = vector3ToLatLon(local);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        this.flight.lat = THREE.MathUtils.clamp(lat, -80, 80);
        this.flight.lon = lon;
      }
      this.flight.alt = 0.06;
      this.flight.speed = 6;
      this.flight.roll = 0;
      this.flightInput = { turn: 0, pitch: 0, throttle: 0.35 };
      this.updateFlight(0.016);
    } else {
      this.flying = false;
      this.plane.visible = false;
      this.controls.enabled = true;
      this.keys.clear();
      this.camera.near = 0.05;
      this.camera.up.set(0, 1, 0);
      this.camera.updateProjectionMatrix();
      this.setMode("earth");
    }
  }


  /** Teleport the aircraft above a country without leaving the cockpit. */
  flyPlaneTo(country: Country) {
    this.flight.lat = THREE.MathUtils.clamp(country.lat, -80, 80);
    this.flight.lon = country.lon;
    this.cb.onCountrySelect?.(country);
    this.updateFlight(0.016);
    const wp = this.plane?.getWorldPosition(new THREE.Vector3());
    if (wp) this.camera.position.copy(wp).multiplyScalar(1.02);
  }

  setFlightInput(input: Partial<{ turn: number; pitch: number; throttle: number }>) {
    Object.assign(this.flightInput, input);
  }

  isFlying() {
    return this.flying;
  }

  /* ------------------------------------------------------- public commands */


  /** Smoothly move the camera to a world position while retargeting. */
  private flyTo(position: THREE.Vector3, target: THREE.Vector3, duration = 2.4) {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    gsap.to(this.camera.position, {
      x: position.x,
      y: position.y,
      z: position.z,
      duration,
      ease: "power3.inOut",
    });
    gsap.to(this.controls.target, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration,
      ease: "power3.inOut",
      onUpdate: () => this.controls.update(),
    });
  }

  setMode(mode: ViewMode) {
    this.mode = mode;
    this.controls.enabled = mode !== "intro";
    this.markers.visible = mode === "earth";
    this.scene.traverse((o) => {
      if (o.userData["orbitLine"]) o.visible = mode === "solar";
    });

    if (mode === "universe") {
      this.controls.minDistance = 40;
      this.controls.maxDistance = 24000;
      this.bloom.strength = 1.1;
      this.flyTo(new THREE.Vector3(0, 620, 2400), new THREE.Vector3(0, 0, 0), 3);
    } else if (mode === "solar") {
      this.controls.minDistance = 25;
      this.controls.maxDistance = 2200;
      this.bloom.strength = 0.85;
      this.flyTo(new THREE.Vector3(0, 180, 420), new THREE.Vector3(0, 0, 0), 2.6);
    } else if (mode === "earth") {
      this.controls.minDistance = 4.1;
      this.controls.maxDistance = 4000;
      this.bloom.strength = 0.55;
      const p = this.earthWorldPosition();
      this.flyTo(p.clone().add(new THREE.Vector3(7, 3.2, 9)), p, 2.6);
    }
  }

  getMode() {
    return this.mode;
  }

  private earthWorldPosition() {
    const v = new THREE.Vector3();
    this.earthGroup.getWorldPosition(v);
    return v;
  }

  focusPlanet(id: PlanetId) {
    const record = this.planets.find((p) => p.spec.id === id);
    if (!record) return;
    this.cb.onPlanetSelect?.(id);
    if (id === "earth") {
      this.setMode("earth");
      return;
    }
    this.mode = "solar";
    this.markers.visible = false;
    const target = new THREE.Vector3();
    record.group.getWorldPosition(target);
    const dist = record.spec.radius * 4.6 + 6;
    const dir = new THREE.Vector3(1, 0.35, 1).normalize().multiplyScalar(dist);
    this.controls.minDistance = record.spec.radius * 1.3;
    this.controls.maxDistance = 2200;
    this.flyTo(target.clone().add(dir), target, 2.2);
  }

  /** Google-Earth style fly-to: camera swings over the target coordinates. */
  flyToCountry(country: Country) {
    if (this.flying) {
      this.flyPlaneTo(country);
      return;
    }
    if (this.mode !== "earth") {
      this.mode = "earth";
      this.controls.minDistance = 4.1;
      this.controls.maxDistance = 4000;
      this.markers.visible = true;
      this.bloom.strength = 0.55;
    }
    this.cb.onCountrySelect?.(country);
    const spec = PLANETS.find((p) => p.id === "earth")!;
    const local = latLonToVector3(country.lat, country.lon, spec.radius);
    const world = this.earthMesh.localToWorld(local.clone());
    const center = this.earthWorldPosition();
    const outward = world.clone().sub(center).normalize();
    const camPos = center.clone().addScaledVector(outward, spec.radius * 2.35);
    this.flyTo(camPos, center, 2.1);
  }

  focusGalaxy(id: string) {
    const g = GALAXIES.find((x) => x.id === id);
    if (!g) return;
    this.mode = "universe";
    this.controls.minDistance = 40;
    this.controls.maxDistance = 24000;
    const target = new THREE.Vector3(...g.position);
    const dir = new THREE.Vector3(0.3, 0.55, 1).normalize().multiplyScalar(g.size * 2.4);
    this.flyTo(target.clone().add(dir), target, 3.2);
  }

  focusDeepObject(id: string) {
    const o = DEEP_OBJECTS.find((x) => x.id === id);
    if (!o) return;
    this.mode = "universe";
    const target = new THREE.Vector3(...o.position);
    const dir = new THREE.Vector3(0.4, 0.3, 1).normalize().multiplyScalar(o.size * 3.2);
    this.flyTo(target.clone().add(dir), target, 3);
  }

  zoomBy(delta: number) {
    const dir = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(dir.length() + delta, this.controls.minDistance, this.controls.maxDistance);
    const next = this.controls.target.clone().addScaledVector(dir.normalize(), len);
    gsap.to(this.camera.position, { x: next.x, y: next.y, z: next.z, duration: 0.7, ease: "power2.out" });
  }

  resetView() {
    this.setMode(this.mode === "intro" ? "universe" : this.mode);
  }

  setAutoTour(on: boolean) {
    this.autoTour = on;
    this.tourTimer = 0;
    this.controls.autoRotate = on && this.mode === "earth";
    this.controls.autoRotateSpeed = 0.35;
  }

  setQuality(q: "low" | "medium" | "ultra") {
    const ratio = q === "low" ? 1 : q === "medium" ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, ratio));
    this.bloom.strength = q === "low" ? 0.4 : q === "medium" ? 0.7 : 0.95;
    this.renderer.shadowMap.enabled = q !== "low";
  }

  setBloom(v: number) {
    this.bloom.strength = v;
  }

  setExposure(v: number) {
    this.renderer.toneMappingExposure = v;
  }

  /** Cinematic opening: drift through deep space and settle on the galaxy. */
  playIntro() {
    this.camera.position.set(0, 40, 9000);
    this.controls.target.set(0, 0, 0);
    for (const m of this.starMaterials) {
      gsap.to(m.uniforms["uOpacity"]!, { value: 1, duration: 4, ease: "power2.out" });
    }
    gsap.to(this.camera.position, { z: 2600, y: 480, duration: 9, ease: "power2.inOut" });
  }

  /* -------------------------------------------------------------- run loop */

  private animate = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const t = this.clock.elapsedTime;

    // Stars twinkle
    for (const m of this.starMaterials) m.uniforms["uTime"]!.value = t;

    // Galaxies rotate slowly
    this.galaxyGroups.forEach((g, i) => (g.rotation.y += dt * (0.012 + i * 0.003)));

    // Nebulae drift and breathe
    this.nebulae.forEach((n, i) => {
      const d = (n.userData["drift"] as number) + t * 0.06;
      n.position.x += Math.sin(d) * 0.02;
      n.position.y += Math.cos(d * 0.8) * 0.015;
      const mat = n.material as THREE.SpriteMaterial;
      mat.opacity = 0.18 + Math.sin(t * 0.4 + i) * 0.06;
    });

    // Accretion disk spin
    if (this.blackHole) {
      const disk = this.blackHole.userData["disk"] as THREE.Mesh | undefined;
      if (disk) disk.rotation.z += dt * 0.55;
    }

    // Space dust parallax
    if (this.dust) this.dust.rotation.y += dt * 0.008;

    // Planets: orbit + spin
    for (const p of this.planets) {
      if (p.spec.distance > 0) {
        p.angle += dt * p.spec.orbitSpeed * 0.12;
        p.pivot.position.set(0, 0, 0);
        p.group.position.set(
          Math.cos(p.angle) * p.spec.distance,
          0,
          Math.sin(p.angle) * p.spec.distance,
        );
      }
      p.mesh.rotation.y += dt * p.spec.spinSpeed * 3;
      if (p.ring) p.ring.rotation.z += dt * 0.02;
    }

    // Sun surface shimmer
    if (this.sunMesh) this.sunMesh.rotation.y += dt * 0.01;

    // Earth systems
    if (this.cloudMesh) this.cloudMesh.rotation.y += dt * 0.012;
    this.moonPivot.rotation.y += dt * 0.16;
    this.moonMesh.rotation.y += dt * 0.05;
    this.satellites.forEach((s) => (s.pivot.rotation.y += dt * s.speed));
    this.auroras.forEach((a, i) => {
      const mat = a.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.35 + Math.sin(t * 1.2 + i * 2) * 0.18;
      if (mat.map) mat.map.offset.x = (t * 0.03 * (i ? -1 : 1)) % 1;
    });

    // Feed the Earth shader the live sun direction for the day/night terminator
    if (this.earthShader) {
      const earthPos = this.earthWorldPosition();
      (this.earthShader.uniforms["uSunDir"]!.value as THREE.Vector3)
        .copy(earthPos)
        .negate()
        .normalize();
    }

    // Comets sweep along inclined orbits
    for (const c of this.comets) {
      c.userData["angle"] = (c.userData["angle"] as number) + dt * (c.userData["speed"] as number);
      const a = c.userData["angle"] as number;
      const r = c.userData["radius"] as number;
      c.position.set(Math.cos(a) * r, Math.sin(a * 1.7) * r * (c.userData["tilt"] as number), Math.sin(a) * r);
    }

    // Meteor showers
    if (Math.random() < dt * 2.2) this.spawnMeteor();
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]!;
      m.life -= dt;
      m.line.position.addScaledVector(m.velocity, dt);
      (m.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, m.life / 2.6);
      if (m.life <= 0) {
        this.scene.remove(m.line);
        m.line.geometry.dispose();
        this.meteors.splice(i, 1);
      }
    }

    // Airplane flight simulation takes over the camera entirely
    if (this.flying) this.updateFlight(dt);

    // Keep the camera locked on Earth while in Earth mode
    if (!this.flying && this.mode === "earth" && !gsap.isTweening(this.controls.target)) {
      this.controls.target.lerp(this.earthWorldPosition(), 0.25);
    }

    // Automatic cinematic tour
    if (this.autoTour && !this.flying) {
      this.tourTimer += dt;
      if (this.tourTimer > 8) {
        this.tourTimer = 0;
        this.tourIndex = (this.tourIndex + 1) % PLANETS.length;
        this.focusPlanet(PLANETS[this.tourIndex]!.id);
      }
    }

    if (!this.flying) this.controls.update();
    this.composer.render();

    // Stats (FPS, altitude, sub-camera coordinates)
    this.frames++;
    this.fpsTime += dt;
    this.statTime += dt;
    if (this.statTime > 0.25) {
      const fps = this.frames / this.fpsTime;
      const earthPos = this.earthWorldPosition();
      const rel = this.camera.position.clone().sub(earthPos);
      const local = this.earthMesh.worldToLocal(this.camera.position.clone());
      const { lat, lon } = vector3ToLatLon(local);
      const kmPerUnit = 6371 / this.earthRadius();
      this.cb.onStats?.({
        fps: Math.round(fps),
        distance: this.controls.getDistance(),
        lat: this.flying ? this.flight.lat : lat,
        lon: this.flying ? this.flight.lon : lon,
        position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
        heading: this.flying
          ? this.flight.heading
          : (THREE.MathUtils.radToDeg(Math.atan2(rel.x, rel.z)) + 360) % 360,
        flying: this.flying,
        altitudeKm: this.flight.alt * kmPerUnit,
        speedKmh: this.flight.speed * 90,
      });
      this.frames = 0;
      this.fpsTime = 0;
      this.statTime = 0;
    }
  };

  /* --------------------------------------------------------------- cleanup */

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("dblclick", this.onDoubleClick);
    this.controls.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    this.composer.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
