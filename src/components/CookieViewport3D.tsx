import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  type SurfaceUVTriangle,
  buildTopSurfaceUVTriangles,
  createCookieMeshGeometry,
  extractCookieRimContourUVs,
  sampleCookieTopSurfaceUVs,
} from '../three/cookieShapes';
import {
  ICING_CANVAS_SIZE,
  IcingCanvasManager,
} from '../three/icingCanvasManager';
import {
  createContactShadowTexture,
  createParchmentTexture,
  createSnowflakeTexture,
  createWoodBoardTexture,
} from '../three/proceduralTextures';
import {
  type CookieShapeId,
  type CreamStyle,
  type DecorationToolTab,
  type IcingBrushSize,
  type IcingMode,
  type StudioStep,
  type SugarCharmId,
  getBakedCookieColor,
  getBakedCookieHex,
} from '../types/cookie';
import type { CookieSnapshotData } from '../utils/cardExporter';

export interface CookieViewport3DHandle {
  undoIcing: () => number;
  clearIcing: () => number;
  sprinkleCookie: () => number;
  autoCreamBorder: () => number;
  scatterSugarCharms: () => number;
  resetWorkbenchCamera: () => void;
  captureCookieSnapshot: () => CookieSnapshotData | null;
  exportTexturesForStorage: () => {
    colorTextureDataUrl: string;
    bumpTextureDataUrl: string;
    roughnessTextureDataUrl: string;
  } | null;
  restoreSavedTextures: (
    colorDataUrl: string,
    bumpDataUrl: string,
    roughnessDataUrl?: string,
  ) => Promise<void>;
}

export interface CookieViewport3DProps {
  shape: CookieShapeId;
  bakeLevel: number;
  step: StudioStep;
  bakeCelebrateToken: number;
  icingMode: IcingMode;
  toolTab: DecorationToolTab;
  icingColor: string;
  icingBrushSize: IcingBrushSize;
  creamColor: string;
  creamStyle: CreamStyle;
  selectedCharm: SugarCharmId;
  onStrokeCountChange?: (count: number) => void;
  onStrokeStart?: () => void;
  onCharmPlaced?: () => void;
}

// Pre-allocated math helpers outside render loop (zero GC)
const _targetCookieColor = new THREE.Color();
const _targetBgColor = new THREE.Color();
const _studioBgColor = new THREE.Color('#FDF8F2');
const _ovenBgColor = new THREE.Color('#F3D3B3');
const _readyBgColor = new THREE.Color('#FBF3E8');
const _icingBgColor = new THREE.Color('#FAF4EC');
const _cardBgColor = new THREE.Color('#F3ECE4');
const _coilColdColor = new THREE.Color('#5E463B');
const _coilHotColor = new THREE.Color('#FF6A1A');
const _coilEmissiveColor = new THREE.Color('#FF5E14');

const _studioCamPos = new THREE.Vector3(0, 3.25, 3.65);
const _studioTarget = new THREE.Vector3(0, -0.35, 0);
const _icingCamPos = new THREE.Vector3(0, 4.35, 1.32);
const _icingTarget = new THREE.Vector3(0, -0.22, 0);
const _cardCamPos = new THREE.Vector3(0, 3.05, 4.15);
const _cardTarget = new THREE.Vector3(0, -0.52, 0);
const _pointerNdc = new THREE.Vector2();
const _projVec = new THREE.Vector3();

export const CookieViewport3D = forwardRef<
  CookieViewport3DHandle,
  CookieViewport3DProps
>(function CookieViewport3D(
  {
    shape,
    bakeLevel,
    step,
    bakeCelebrateToken,
    icingMode,
    toolTab,
    icingColor,
    icingBrushSize,
    creamColor,
    creamStyle,
    selectedCharm,
    onStrokeCountChange,
    onStrokeStart,
    onCharmPlaced,
  },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const propsRef = useRef<CookieViewport3DProps>({
    shape,
    bakeLevel,
    step,
    bakeCelebrateToken,
    icingMode,
    toolTab,
    icingColor,
    icingBrushSize,
    creamColor,
    creamStyle,
    selectedCharm,
    onStrokeCountChange,
    onStrokeStart,
    onCharmPlaced,
  });
  propsRef.current = {
    shape,
    bakeLevel,
    step,
    bakeCelebrateToken,
    icingMode,
    toolTab,
    icingColor,
    icingBrushSize,
    creamColor,
    creamStyle,
    selectedCharm,
    onStrokeCountChange,
    onStrokeStart,
    onCharmPlaced,
  };

  const shapeChangeHandlerRef = useRef<((nextShape: CookieShapeId) => void) | null>(
    null,
  );
  const celebrateHandlerRef = useRef<(() => void) | null>(null);
  const stepTransitionHandlerRef = useRef<((nextStep: StudioStep) => void) | null>(
    null,
  );
  const modeSyncHandlerRef = useRef<(() => void) | null>(null);
  const icingManagerRef = useRef<IcingCanvasManager | null>(null);
  const resetCamHandlerRef = useRef<(() => void) | null>(null);
  const sprinkleHandlerRef = useRef<(() => number) | null>(null);
  const autoCreamBorderHandlerRef = useRef<(() => number) | null>(null);
  const scatterCharmsHandlerRef = useRef<(() => number) | null>(null);
  const captureSnapshotHandlerRef = useRef<(() => CookieSnapshotData | null) | null>(
    null,
  );

  useImperativeHandle(
    ref,
    () => ({
      undoIcing: () => {
        const manager = icingManagerRef.current;
        if (!manager) return 0;
        const count = manager.undo();
        propsRef.current.onStrokeCountChange?.(count);
        return count;
      },
      clearIcing: () => {
        const manager = icingManagerRef.current;
        if (!manager) return 0;
        const count = manager.clearAll();
        propsRef.current.onStrokeCountChange?.(count);
        return count;
      },
      sprinkleCookie: () => {
        return sprinkleHandlerRef.current?.() ?? 0;
      },
      autoCreamBorder: () => {
        return autoCreamBorderHandlerRef.current?.() ?? 0;
      },
      scatterSugarCharms: () => {
        return scatterCharmsHandlerRef.current?.() ?? 0;
      },
      resetWorkbenchCamera: () => {
        resetCamHandlerRef.current?.();
      },
      captureCookieSnapshot: () => {
        return captureSnapshotHandlerRef.current?.() ?? null;
      },
      exportTexturesForStorage: () => {
        const manager = icingManagerRef.current;
        if (!manager) return null;
        return manager.exportScaledTextureDataUrls(
          getBakedCookieHex(propsRef.current.bakeLevel),
          512,
        );
      },
      restoreSavedTextures: async (
        colorDataUrl: string,
        bumpDataUrl: string,
        roughnessDataUrl?: string,
      ) => {
        const manager = icingManagerRef.current;
        if (!manager) return;
        await manager.loadRestoredTextures(
          colorDataUrl,
          bumpDataUrl,
          roughnessDataUrl,
        );
      },
    }),
    [],
  );

  useEffect(() => {
    shapeChangeHandlerRef.current?.(shape);
  }, [shape]);

  useEffect(() => {
    if (bakeCelebrateToken > 0) {
      celebrateHandlerRef.current?.();
    }
  }, [bakeCelebrateToken]);

  useEffect(() => {
    stepTransitionHandlerRef.current?.(step);
  }, [step]);

  useEffect(() => {
    modeSyncHandlerRef.current?.();
  }, [step, icingMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl =
          probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
        alpha: false,
      });
    } catch {
      setWebglError('無法初始化 3D 繪圖環境，請確認您的瀏覽器支援 WebGL。');
      return;
    }

    const initialWidth = Math.max(container.clientWidth, 320);
    const initialHeight = Math.max(container.clientHeight, 320);

    renderer.setSize(initialWidth, initialHeight);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = _studioBgColor.clone();
    scene.fog = new THREE.FogExp2('#FDF8F2', 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      initialWidth / initialHeight,
      0.1,
      50,
    );
    camera.position.copy(_studioCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_studioTarget);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 2.9;
    controls.maxDistance = 6.8;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.85;
    controls.update();

    // Camera transition state
    let camTransitionActive = false;
    const camGoalPos = _studioCamPos.clone();
    const camGoalTarget = _studioTarget.clone();

    const cancelCamTransition = () => {
      camTransitionActive = false;
    };
    controls.addEventListener('start', cancelCamTransition);

    // --- 3-Point Warm Studio Lighting + Oven Atmosphere Lights ---
    const hemiLight = new THREE.HemisphereLight('#FFFBF3', '#9A6949', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEDC9', 2.05);
    keyLight.position.set(3.2, 5.4, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.camera.left = -3.4;
    keyLight.shadow.camera.right = 3.4;
    keyLight.shadow.camera.top = 3.4;
    keyLight.shadow.camera.bottom = -3.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFF3DC', 0.72);
    rimLight.position.set(-3.5, 2.8, -3.2);
    scene.add(rimLight);

    // Dynamic Oven Atmosphere Lights
    const ovenTopGlow = new THREE.PointLight('#FF7425', 0, 11, 1.6);
    ovenTopGlow.position.set(0, 2.3, -0.6);
    scene.add(ovenTopGlow);

    const ovenSideGlowLeft = new THREE.PointLight('#FF9638', 0, 9, 1.7);
    ovenSideGlowLeft.position.set(-2.4, 0.8, 0.4);
    scene.add(ovenSideGlowLeft);

    const ovenSideGlowRight = new THREE.PointLight('#FF9638', 0, 9, 1.7);
    ovenSideGlowRight.position.set(2.4, 0.8, 0.4);
    scene.add(ovenSideGlowRight);

    // --- Textures & 1024x1024 Offscreen Icing Canvas Manager ---
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const icingManager = new IcingCanvasManager(maxAniso);
    icingManagerRef.current = icingManager;

    const woodTexture = createWoodBoardTexture(maxAniso);
    const parchmentTexture = createParchmentTexture(maxAniso);
    const contactShadowTex = createContactShadowTexture();
    const snowflakeTexture = createSnowflakeTexture();

    // --- Bakery Stage (Composite Multi-Part Group) ---
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const floorShadowGeo = new THREE.PlaneGeometry(6.8, 6.8);
    const floorShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const floorShadowMesh = new THREE.Mesh(floorShadowGeo, floorShadowMat);
    floorShadowMesh.rotation.x = -Math.PI / 2;
    floorShadowMesh.position.y = -0.34;
    stageGroup.add(floorShadowMesh);

    // Baking Board & Parchment Group (Steps 1-3)
    const bakingBoardGroup = new THREE.Group();
    stageGroup.add(bakingBoardGroup);

    const boardShape = new THREE.Shape();
    boardShape.absarc(0, 0, 2.18, 0, Math.PI * 2, false);
    const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 5,
      curveSegments: 64,
    });
    boardGeo.rotateX(Math.PI / 2);
    const boardMat = new THREE.MeshStandardMaterial({
      map: woodTexture,
      color: '#C7926A',
      roughness: 0.72,
      metalness: 0.04,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.y = -0.22;
    boardMesh.receiveShadow = true;
    boardMesh.castShadow = !isSoftwareGl;
    bakingBoardGroup.add(boardMesh);

    const rimGeo = new THREE.TorusGeometry(2.22, 0.032, 14, 72);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#2D5A4C',
      roughness: 0.45,
      metalness: 0.15,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = -0.25;
    bakingBoardGroup.add(rimMesh);

    const paperShape = new THREE.Shape();
    const pw = 1.66;
    const pr = 0.22;
    paperShape.moveTo(-pw + pr, -pw);
    paperShape.lineTo(pw - pr, -pw);
    paperShape.quadraticCurveTo(pw, -pw, pw, -pw + pr);
    paperShape.lineTo(pw, pw - pr);
    paperShape.quadraticCurveTo(pw, pw, pw - pr, pw);
    paperShape.lineTo(-pw + pr, pw);
    paperShape.quadraticCurveTo(-pw, pw, -pw, pw - pr);
    paperShape.lineTo(-pw, -pw + pr);
    paperShape.quadraticCurveTo(-pw, -pw, -pw + pr, -pw);

    const paperGeo = new THREE.ExtrudeGeometry(paperShape, {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 16,
    });
    paperGeo.rotateX(Math.PI / 2);
    const paperMat = new THREE.MeshStandardMaterial({
      map: parchmentTexture,
      color: '#FFFDF7',
      roughness: 0.92,
      metalness: 0.0,
    });
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.position.y = -0.155;
    paperMesh.rotation.y = 0.04;
    paperMesh.receiveShadow = true;
    bakingBoardGroup.add(paperMesh);

    // 3D Storybook Christmas Ceramic Plate Group (Step 4)
    const christmasPlateGroup = new THREE.Group();
    christmasPlateGroup.visible = false;
    stageGroup.add(christmasPlateGroup);

    const plateProfile = [
      new THREE.Vector2(0.0, -0.16),
      new THREE.Vector2(1.52, -0.16),
      new THREE.Vector2(1.86, -0.105),
      new THREE.Vector2(2.22, -0.02),
      new THREE.Vector2(2.34, -0.032),
      new THREE.Vector2(2.26, -0.15),
      new THREE.Vector2(1.56, -0.27),
      new THREE.Vector2(1.38, -0.29),
      new THREE.Vector2(0.0, -0.27),
    ];
    const plateGeo = new THREE.LatheGeometry(plateProfile, 72);
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#FFFDF7',
      roughness: 0.26,
      metalness: 0.04,
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.receiveShadow = true;
    plateMesh.castShadow = !isSoftwareGl;
    christmasPlateGroup.add(plateMesh);

    const plateRedRimGeo = new THREE.TorusGeometry(2.27, 0.034, 14, 72);
    const plateRedRimMat = new THREE.MeshStandardMaterial({
      color: '#C84B31',
      roughness: 0.34,
      metalness: 0.06,
    });
    const plateRedRim = new THREE.Mesh(plateRedRimGeo, plateRedRimMat);
    plateRedRim.rotation.x = Math.PI / 2;
    plateRedRim.position.y = -0.025;
    christmasPlateGroup.add(plateRedRim);

    const plateGreenRingGeo = new THREE.TorusGeometry(1.9, 0.022, 12, 72);
    const plateGreenRingMat = new THREE.MeshStandardMaterial({
      color: '#2D5A4C',
      roughness: 0.34,
      metalness: 0.06,
    });
    const plateGreenRing = new THREE.Mesh(plateGreenRingGeo, plateGreenRingMat);
    plateGreenRing.rotation.x = Math.PI / 2;
    plateGreenRing.position.y = -0.095;
    christmasPlateGroup.add(plateGreenRing);

    const plateGoldRingGeo = new THREE.TorusGeometry(1.62, 0.015, 10, 72);
    const plateGoldRingMat = new THREE.MeshStandardMaterial({
      color: '#D9A63B',
      roughness: 0.28,
      metalness: 0.55,
    });
    const plateGoldRing = new THREE.Mesh(plateGoldRingGeo, plateGoldRingMat);
    plateGoldRing.rotation.x = Math.PI / 2;
    plateGoldRing.position.y = -0.145;
    christmasPlateGroup.add(plateGoldRing);

    // 24 festive berry & gold accents around the plate rim
    const plateDotCount = 24;
    const plateDotGeo = new THREE.SphereGeometry(0.034, 12, 12);
    const plateDotMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.28,
      metalness: 0.22,
    });
    const plateDotsInstanced = new THREE.InstancedMesh(
      plateDotGeo,
      plateDotMat,
      plateDotCount,
    );
    const dotDummy = new THREE.Object3D();
    const berryColor = new THREE.Color('#C84B31');
    const goldColor = new THREE.Color('#E3B042');
    for (let i = 0; i < plateDotCount; i++) {
      const angle = (i / plateDotCount) * Math.PI * 2;
      const rad = 2.09;
      dotDummy.position.set(Math.cos(angle) * rad, -0.044, Math.sin(angle) * rad);
      const s = i % 2 === 0 ? 1.1 : 0.85;
      dotDummy.scale.setScalar(s);
      dotDummy.updateMatrix();
      plateDotsInstanced.setMatrixAt(i, dotDummy.matrix);
      plateDotsInstanced.setColorAt(i, i % 2 === 0 ? berryColor : goldColor);
    }
    plateDotsInstanced.instanceMatrix.needsUpdate = true;
    if (plateDotsInstanced.instanceColor) {
      plateDotsInstanced.instanceColor.needsUpdate = true;
    }
    plateDotsInstanced.computeBoundingSphere();
    christmasPlateGroup.add(plateDotsInstanced);

    const cookieShadowGeo = new THREE.PlaneGeometry(2.9, 2.9);
    const cookieShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const cookieShadowMesh = new THREE.Mesh(cookieShadowGeo, cookieShadowMat);
    cookieShadowMesh.rotation.x = -Math.PI / 2;
    cookieShadowMesh.position.y = -0.145;
    stageGroup.add(cookieShadowMesh);

    // Oven Heating Elements
    const ovenGroup = new THREE.Group();
    const coilGeo = new THREE.CylinderGeometry(0.055, 0.055, 3.6, 20);
    coilGeo.rotateZ(Math.PI / 2);
    const coilMat = new THREE.MeshStandardMaterial({
      color: _coilColdColor.clone(),
      emissive: _coilEmissiveColor.clone(),
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.3,
    });
    const backCoil = new THREE.Mesh(coilGeo, coilMat);
    backCoil.position.set(0, 1.35, -2.15);
    const upperCoil = new THREE.Mesh(coilGeo, coilMat);
    upperCoil.position.set(0, 1.72, -1.75);
    ovenGroup.add(backCoil, upperCoil);
    ovenGroup.visible = false;
    scene.add(ovenGroup);

    // Rising heat motes
    const moteCount = 36;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSpeeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 0.35 + Math.random() * 1.55;
      motePositions[i * 3] = Math.cos(angle) * rad;
      motePositions[i * 3 + 1] = -0.1 + Math.random() * 2.2;
      motePositions[i * 3 + 2] = Math.sin(angle) * rad;
      moteSpeeds[i] = 0.35 + Math.random() * 0.55;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#FFB35C',
      size: 0.065,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Falling white snowflake particles (Step 4)
    const snowCount = 130;
    const snowPositions = new Float32Array(snowCount * 3);
    const snowSpeeds = new Float32Array(snowCount);
    const snowPhases = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 9.5;
      snowPositions[i * 3 + 1] = -1.2 + Math.random() * 5.8;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 8.5;
      snowSpeeds[i] = 0.32 + Math.random() * 0.48;
      snowPhases[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: snowflakeTexture,
      color: '#FFFFFF',
      size: 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // --- Hero 3D Cookie Mesh ---
    const cookieGroup = new THREE.Group();
    scene.add(cookieGroup);

    const cookieMat = new THREE.MeshStandardMaterial({
      color: getBakedCookieColor(propsRef.current.bakeLevel),
      map: icingManager.colorTexture,
      bumpMap: icingManager.bumpTexture,
      bumpScale: 0.135,
      roughnessMap: icingManager.roughnessTexture,
      roughness: 1.0,
      metalness: 0.02,
      emissive: new THREE.Color('#FF6D1A'),
      emissiveIntensity: 0,
    });

    let cookieGeometry = createCookieMeshGeometry(propsRef.current.shape);
    let topSurfaceTriangles: SurfaceUVTriangle[] =
      buildTopSurfaceUVTriangles(cookieGeometry);
    let rimContourUVs: Array<{ x: number; y: number }> =
      extractCookieRimContourUVs(cookieGeometry, ICING_CANVAS_SIZE, 19);
    const cookieMesh = new THREE.Mesh(cookieGeometry, cookieMat);
    cookieMesh.rotation.x = -Math.PI / 2;
    cookieMesh.castShadow = !isSoftwareGl;
    cookieMesh.receiveShadow = true;

    const getCookieBaseY = (geom: THREE.ExtrudeGeometry) => {
      geom.computeBoundingBox();
      const bbox = geom.boundingBox;
      if (!bbox) return 0.1;
      const halfHeight = (bbox.max.z - bbox.min.z) * 0.5;
      return -0.155 + halfHeight;
    };

    const baseCookieY = { current: getCookieBaseY(cookieGeometry) };
    cookieGroup.position.y = baseCookieY.current;
    cookieGroup.add(cookieMesh);

    let currentScale = 1;
    let hopOffset = 0;
    let hopVelocity = 0;
    let celebrateSpin = 0;
    let ovenBlend = propsRef.current.step === 'bake' ? 1 : 0;

    // Track active shape so clearing icing only happens on actual shape switch
    let currentShapeId = propsRef.current.shape;

    shapeChangeHandlerRef.current = (nextShape: CookieShapeId) => {
      if (nextShape === currentShapeId) return;
      currentShapeId = nextShape;

      const prevGeo = cookieGeometry;
      cookieGeometry = createCookieMeshGeometry(nextShape);
      topSurfaceTriangles = buildTopSurfaceUVTriangles(cookieGeometry);
      rimContourUVs = extractCookieRimContourUVs(
        cookieGeometry,
        ICING_CANVAS_SIZE,
        19,
      );
      cookieMesh.geometry = cookieGeometry;
      prevGeo.dispose();

      baseCookieY.current = getCookieBaseY(cookieGeometry);
      currentScale = 0.72;

      // Clear icing strokes when switching to a different cookie cutter shape during crafting
      if (propsRef.current.step !== 'unbox' && icingManager.hasIcing()) {
        const count = icingManager.clearAll();
        propsRef.current.onStrokeCountChange?.(count);
      }
    };

    sprinkleHandlerRef.current = () => {
      // Scatter 15~20 festive sprinkles & silver sugar pearls across the cookie's top face
      const sprinkleCount = 15 + Math.floor(Math.random() * 6);
      const pts = sampleCookieTopSurfaceUVs(
        topSurfaceTriangles,
        sprinkleCount,
        ICING_CANVAS_SIZE,
      );
      const totalActions = icingManager.addSprinkleBatch(pts);
      propsRef.current.onStrokeCountChange?.(totalActions);
      // Gentle playful micro-hop as sprinkles land
      if (hopOffset < 0.05) {
        hopVelocity = Math.max(hopVelocity, 0.85);
      }
      return totalActions;
    };

    autoCreamBorderHandlerRef.current = () => {
      const { creamColor: color, creamStyle: style } = propsRef.current;
      const totalActions = icingManager.addAutoCreamBorder(
        rimContourUVs,
        color,
        style,
      );
      propsRef.current.onStrokeCountChange?.(totalActions);
      if (hopOffset < 0.05) {
        hopVelocity = Math.max(hopVelocity, 0.75);
      }
      return totalActions;
    };

    scatterCharmsHandlerRef.current = () => {
      const charmCount = 5 + Math.floor(Math.random() * 3);
      const pts = sampleCookieTopSurfaceUVs(
        topSurfaceTriangles,
        charmCount,
        ICING_CANVAS_SIZE,
      );
      const totalActions = icingManager.addSugarCharmBatch(
        pts,
        propsRef.current.selectedCharm,
      );
      propsRef.current.onStrokeCountChange?.(totalActions);
      if (hopOffset < 0.05) {
        hopVelocity = Math.max(hopVelocity, 0.85);
      }
      return totalActions;
    };

    celebrateHandlerRef.current = () => {
      hopVelocity = 2.85;
      celebrateSpin = Math.PI * 2;
    };

    const syncControlsLock = () => {
      const { step: s, icingMode: mode } = propsRef.current;
      const isPainting = s === 'icing' && mode === 'paint';
      controls.enabled = !isPainting && s !== 'gate';
      controls.autoRotate =
        (s === 'card' || s === 'unbox' || s === 'gate') && !isSoftwareGl;
      controls.autoRotateSpeed = s === 'gate' ? 0.55 : 0.85;
    };
    modeSyncHandlerRef.current = syncControlsLock;
    syncControlsLock();

    let prevStep = propsRef.current.step;
    stepTransitionHandlerRef.current = (nextStep: StudioStep) => {
      const isShowcase = nextStep === 'card' || nextStep === 'unbox';
      const wasShowcase = prevStep === 'card' || prevStep === 'unbox';

      if (nextStep === 'icing' && prevStep !== 'icing') {
        camGoalPos.copy(_icingCamPos);
        camGoalTarget.copy(_icingTarget);
        camTransitionActive = true;
        celebrateSpin = 0;
        cookieGroup.rotation.y = 0;
      } else if (isShowcase && !wasShowcase) {
        camGoalPos.copy(_cardCamPos);
        camGoalTarget.copy(_cardTarget);
        camTransitionActive = true;
        if (nextStep === 'unbox') {
          hopVelocity = Math.max(hopVelocity, 1.35);
        }
      } else if (!isShowcase && nextStep !== 'icing' && (wasShowcase || prevStep === 'icing')) {
        camGoalPos.copy(_studioCamPos);
        camGoalTarget.copy(_studioTarget);
        camTransitionActive = true;
      }
      prevStep = nextStep;
      syncControlsLock();
    };

    resetCamHandlerRef.current = () => {
      if (propsRef.current.step === 'icing') {
        camGoalPos.copy(_icingCamPos);
        camGoalTarget.copy(_icingTarget);
      } else if (
        propsRef.current.step === 'card' ||
        propsRef.current.step === 'unbox'
      ) {
        camGoalPos.copy(_cardCamPos);
        camGoalTarget.copy(_cardTarget);
      } else {
        camGoalPos.copy(_studioCamPos);
        camGoalTarget.copy(_studioTarget);
      }
      camTransitionActive = true;
    };

    captureSnapshotHandlerRef.current = () => {
      // Force synchronous render right before reading drawing buffer
      controls.update();
      renderer.render(scene, camera);

      const canvas = renderer.domElement;
      const srcW = canvas.width;
      const srcH = canvas.height;
      if (srcW === 0 || srcH === 0) return null;

      _projVec.copy(cookieGroup.position).project(camera);
      const centerX = (_projVec.x * 0.5 + 0.5) * srcW;
      const centerY = (-_projVec.y * 0.5 + 0.5) * srcH;

      const cropSize = Math.min(srcW, srcH) * 0.68;
      const cropX = THREE.MathUtils.clamp(
        centerX - cropSize * 0.5,
        0,
        Math.max(0, srcW - cropSize),
      );
      const cropY = THREE.MathUtils.clamp(
        centerY - cropSize * 0.5,
        0,
        Math.max(0, srcH - cropSize),
      );

      return { canvas, cropX, cropY, cropSize };
    };

    // --- Raycasting Pointer Painting & Charm Placement on 3D Cookie ---
    const raycaster = new THREE.Raycaster();
    let isPointerDown = false;
    let activeDrawKind: 'icing' | 'cream' | null = null;
    let activePointerId: number | null = null;

    const raycastCookieUV = (
      clientX: number,
      clientY: number,
    ): { x: number; y: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(cookieMesh, false);
      if (hits.length === 0 || !hits[0].uv) return null;

      const uv = hits[0].uv;
      return {
        x: uv.x * ICING_CANVAS_SIZE,
        y: (1 - uv.y) * ICING_CANVAS_SIZE,
      };
    };

    const finishActiveStroke = () => {
      if (activeDrawKind === 'icing') {
        activeDrawKind = null;
        const count = icingManager.endStroke();
        propsRef.current.onStrokeCountChange?.(count);
      } else if (activeDrawKind === 'cream') {
        activeDrawKind = null;
        const count = icingManager.endCreamStroke();
        propsRef.current.onStrokeCountChange?.(count);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const {
        step: s,
        icingMode: mode,
        toolTab: tab,
        icingColor: color,
        icingBrushSize: brush,
        creamColor: cColor,
        creamStyle: cStyle,
        selectedCharm: charm,
      } = propsRef.current;
      if (s !== 'icing' || mode !== 'paint') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const pt = raycastCookieUV(e.clientX, e.clientY);

      // In toppings tab, tapping the cookie places one selected Christmas sugar charm
      if (tab === 'toppings') {
        if (pt) {
          const count = icingManager.addSugarCharm(pt.x, pt.y, charm);
          propsRef.current.onStrokeCountChange?.(count);
          propsRef.current.onCharmPlaced?.();
          if (hopOffset < 0.05) {
            hopVelocity = Math.max(hopVelocity, 0.55);
          }
        }
        return;
      }

      isPointerDown = true;
      activePointerId = e.pointerId;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }

      if (pt) {
        if (tab === 'cream') {
          activeDrawKind = 'cream';
          icingManager.beginCreamStroke(pt.x, pt.y, cColor, cStyle);
        } else {
          activeDrawKind = 'icing';
          icingManager.beginStroke(pt.x, pt.y, color, brush);
        }
        propsRef.current.onStrokeStart?.();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDown) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      const {
        step: s,
        icingMode: mode,
        toolTab: tab,
        icingColor: color,
        icingBrushSize: brush,
        creamColor: cColor,
        creamStyle: cStyle,
      } = propsRef.current;
      if (s !== 'icing' || mode !== 'paint' || tab === 'toppings') return;

      const pt = raycastCookieUV(e.clientX, e.clientY);
      if (pt) {
        if (!activeDrawKind) {
          if (tab === 'cream') {
            activeDrawKind = 'cream';
            icingManager.beginCreamStroke(pt.x, pt.y, cColor, cStyle);
          } else {
            activeDrawKind = 'icing';
            icingManager.beginStroke(pt.x, pt.y, color, brush);
          }
          propsRef.current.onStrokeStart?.();
        } else if (activeDrawKind === 'cream') {
          icingManager.extendCreamStroke(pt.x, pt.y);
        } else {
          icingManager.extendStroke(pt.x, pt.y);
        }
      } else if (activeDrawKind) {
        finishActiveStroke();
      }
    };

    const finishPointerStroke = (e: PointerEvent) => {
      if (!isPointerDown) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      isPointerDown = false;
      activePointerId = null;
      try {
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      finishActiveStroke();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', finishPointerStroke);
    renderer.domElement.addEventListener('pointercancel', finishPointerStroke);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync
            ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
            : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const { bakeLevel: liveBake, step: liveStep } = propsRef.current;

      // 1. Smooth clay scale pop-in on shape switch
      currentScale = THREE.MathUtils.damp(currentScale, 1, 10, delta);
      cookieGroup.scale.setScalar(currentScale);

      // 2. Smooth scripted camera transitions (canceled on user orbit start or arrival)
      if (camTransitionActive) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camGoalPos.x,
          6.8,
          delta,
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camGoalPos.y,
          6.8,
          delta,
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camGoalPos.z,
          6.8,
          delta,
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camGoalTarget.x,
          6.8,
          delta,
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camGoalTarget.y,
          6.8,
          delta,
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camGoalTarget.z,
          6.8,
          delta,
        );

        if (
          camera.position.distanceTo(camGoalPos) < 0.012 &&
          controls.target.distanceTo(camGoalTarget) < 0.012
        ) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          camTransitionActive = false;
        }
      }

      // 3. Celebratory bounce when finished baking
      if (hopOffset > 0 || hopVelocity !== 0) {
        hopVelocity -= 14.5 * delta;
        hopOffset += hopVelocity * delta;
        if (hopOffset <= 0) {
          hopOffset = 0;
          if (Math.abs(hopVelocity) > 0.65) {
            hopVelocity = -hopVelocity * 0.38;
          } else {
            hopVelocity = 0;
          }
        }
      }

      if (celebrateSpin > 0.01) {
        const prevSpin = celebrateSpin;
        celebrateSpin = THREE.MathUtils.damp(celebrateSpin, 0, 5.5, delta);
        cookieGroup.rotation.y += prevSpin - celebrateSpin;
      }

      cookieGroup.position.y = baseCookieY.current + hopOffset;
      const shadowScale = 1 - Math.min(hopOffset * 0.35, 0.25);
      cookieShadowMesh.scale.setScalar(shadowScale);
      cookieShadowMat.opacity = 0.34 * shadowScale;

      // 4. Baked Dough Appearance + Pure Royal Icing Color Preservation
      const bakeIntoTexture = liveStep === 'icing' || icingManager.hasIcing();
      if (bakeIntoTexture) {
        icingManager.setBakedAppearance(getBakedCookieHex(liveBake), true);
        cookieMat.color.set('#FFFFFF');
      } else {
        icingManager.setBakedAppearance('#FFFFFF', false);
        getBakedCookieColor(liveBake, _targetCookieColor);
        cookieMat.color.lerp(_targetCookieColor, 1 - Math.exp(-14 * delta));
      }

      // 5. Oven lighting & atmospheric blend
      const targetOven = liveStep === 'bake' ? 1 : 0;
      ovenBlend = THREE.MathUtils.damp(ovenBlend, targetOven, 5.5, delta);

      const shimmer = 1 + Math.sin(elapsed * 4.2) * 0.08;
      ovenTopGlow.intensity = ovenBlend * 14 * shimmer;
      ovenSideGlowLeft.intensity = ovenBlend * 8.5 * shimmer;
      ovenSideGlowRight.intensity = ovenBlend * 8.5 * shimmer;
      cookieMat.emissiveIntensity = ovenBlend * 0.055;

      if (liveStep === 'icing') {
        _targetBgColor.copy(_icingBgColor);
      } else if (liveStep === 'card' || liveStep === 'unbox') {
        _targetBgColor.copy(_cardBgColor);
      } else if (liveStep === 'baked_ready') {
        _targetBgColor.copy(_readyBgColor);
      } else {
        _targetBgColor.copy(_studioBgColor).lerp(_ovenBgColor, ovenBlend);
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(_targetBgColor, 1 - Math.exp(-6 * delta));
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(scene.background);
        }
      }

      // Switch between Baking Board (Steps 1-3) and Christmas Ceramic Plate (Step 4 & Unbox)
      const showPlate = liveStep === 'card' || liveStep === 'unbox';
      bakingBoardGroup.visible = !showPlate;
      christmasPlateGroup.visible = showPlate;

      // Falling snow particles in Step 4
      const targetSnowOpacity = showPlate ? 0.88 : 0;
      snowMat.opacity = THREE.MathUtils.damp(
        snowMat.opacity,
        targetSnowOpacity,
        5,
        delta,
      );
      snowPoints.visible = snowMat.opacity > 0.01;
      if (snowPoints.visible) {
        const sAttr = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          let sy = sAttr.getY(i) - snowSpeeds[i] * delta;
          if (sy < -1.2) sy = 4.6;
          const sx =
            sAttr.getX(i) + Math.sin(elapsed * 0.9 + snowPhases[i]) * 0.14 * delta;
          sAttr.setY(i, sy);
          sAttr.setX(i, sx);
        }
        sAttr.needsUpdate = true;
      }

      ovenGroup.visible = ovenBlend > 0.02;
      if (ovenGroup.visible) {
        coilMat.color.copy(_coilColdColor).lerp(_coilHotColor, ovenBlend);
        coilMat.emissiveIntensity =
          ovenBlend * (1.8 + Math.sin(elapsed * 3.5) * 0.25);
        ovenGroup.position.y = THREE.MathUtils.lerp(0.5, 0, ovenBlend);
      }

      moteMat.opacity = ovenBlend * 0.55;
      if (ovenBlend > 0.02) {
        const posArr = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          let py = posArr.getY(i) + moteSpeeds[i] * delta;
          if (py > 2.2) py = -0.1;
          posArr.setY(i, py);
        }
        posArr.needsUpdate = true;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => {
      if (!disposed) {
        frameId = requestAnimationFrame(tick);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored,
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', cancelCamTransition);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', finishPointerStroke);
      renderer.domElement.removeEventListener(
        'pointercancel',
        finishPointerStroke,
      );
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored,
      );

      controls.dispose();
      cookieGeometry.dispose();
      cookieMat.dispose();
      icingManager.dispose();
      icingManagerRef.current = null;
      woodTexture.dispose();
      parchmentTexture.dispose();
      contactShadowTex.dispose();
      snowflakeTexture.dispose();
      floorShadowGeo.dispose();
      floorShadowMat.dispose();
      boardGeo.dispose();
      boardMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      paperGeo.dispose();
      paperMat.dispose();
      plateGeo.dispose();
      plateMat.dispose();
      plateRedRimGeo.dispose();
      plateRedRimMat.dispose();
      plateGreenRingGeo.dispose();
      plateGreenRingMat.dispose();
      plateGoldRingGeo.dispose();
      plateGoldRingMat.dispose();
      plateDotGeo.dispose();
      plateDotMat.dispose();
      cookieShadowGeo.dispose();
      cookieShadowMat.dispose();
      coilGeo.dispose();
      coilMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FDF8F2] p-6 text-center">
        <div className="max-w-md rounded-3xl border border-[#8C583A]/15 bg-white p-8 shadow-lg">
          <p className="font-display text-xl font-bold text-[#4A2E1E]">
            {webglError}
          </p>
          <p className="mt-2 text-sm text-[#8C583A]">
            請嘗試使用支援 WebGL 的現代瀏覽器重新開啟「聖誕餅乾工坊」。
          </p>
        </div>
      </div>
    );
  }

  const cursorClass =
    step === 'icing' && icingMode === 'paint'
      ? 'cursor-crosshair'
      : 'cursor-grab active:cursor-grabbing';

  return (
    <div
      ref={mountRef}
      style={{ touchAction: 'none' }}
      className={`h-full w-full select-none ${cursorClass}`}
      aria-label={
        step === 'icing' && icingMode === 'paint'
          ? '3D 糖霜彩繪畫布，直接在餅乾表面塗抹糖霜'
          : '3D 聖誕餅乾檢視視窗，可拖曳旋轉檢視'
      }
    />
  );
});
