<script lang="ts">

  // TODO(virtual-cursor): route this map's pan/zoom/rotate through MapGestureController,
  //   a CONSUMER of the virtual cursor layer.
  //   DESIGN: documentation/designs/virtual-cursor-layer.md §4,§5,§6,§9
  //   import { MapGestureController } from '$lib/input/MapGestureController';
  //   onMount: const map = new MapGestureController();
  //            const detach = map.attach(canvasGL!);   // pointer/touch/wheel
  //            map.onChange(cam => { /* drive tileRenderer pan/scale/rotation */ });
  //   Replaces the ad-hoc `panning` drag below with: reversible edge-autoscroll (§4),
  //   inertial "throw" + immediate brake-to-catch (§5), and seamless multitouch
  //   pan/zoom/rotate pivot with finger add/remove handoff (§6).

  import { onMount, onDestroy } from 'svelte';
  import {
    createMapTileRenderer,
    type MapTileRendererBackend,
    type TileRenderer,
  } from '@micropolis/tile-renderer';
  import { MicropolisSimulator } from '$lib/MicropolisSimulator';
  import { commandBus, shortcutFromKeyboardEvent } from '$lib/CommandBus';
  import { commandRecorder } from '$lib/CommandRecorder';
  import { registerMicropolisCommands, type MicropolisCommandContext } from '$lib/micropolisCommands';
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  import { toolState } from '$lib/ToolState.svelte';
  import { editorModeState } from '$lib/EditorMode.svelte';
  import { resolveEditingTool, resolveDirectBuildingCenterTile, agriculturalLevelForTool, agriculturalProductionModeForTool, agriculturalSpecializationForTool, civicFacilityTypeForTool, findScenarioBuildingAtTile, runToolWithTemporaryEditorFunds, toolCursor, TOOL_BY_SHORTCUT } from '$lib/gameTools';
  import { createUndeterminedAgriculturalZone, loadScenarioData, removeAgriculturalZone, removeCivicFacility, saveScenarioData, upsertAgriculturalZone, upsertCivicFacility } from '$lib/smcity/scenarioData';
  import { civicFacilityCatalog } from '$lib/smcity/civicFacilities';
  import { civicFacilityAtlasCell, civicFacilityMapTileIds } from '$lib/smcity/civicFacilityAtlas';
  import {
    syncViewportScreenScale,
    panToKeepWorldAtScreen,
    cssPixelsPerTile,
  } from '$lib/input/viewportSync';
  import {
    DEFAULT_KEY_PAN_RAMP,
    keyPanScreenDeltaCombined,
    type KeyPanDirection,
    type KeyPanRampPolicy,
  } from '$lib/input/keyPanRamp';

  /** Tweak arrow-key scroll ramp (full speed, ramp duration, curve). */
  const KEY_PAN_RAMP: KeyPanRampPolicy = { ...DEFAULT_KEY_PAN_RAMP };

  // Tile Sets
  import tileLayer_all10 from '$lib/images/tilesets/all.png';

  // all.png contains ten 32×32 tilesets stacked vertically.
  // Map tile IDs are 10-bit values (0–1023); MOP data selects the tileset (0–9).
  // Keeping tileCount and tilesPerSet at 1024 makes the renderer calculate
  // 32 rows per set and select the correct 512×512 block from the atlas.
  // Nine unused engine tile IDs reserved for scenario overlays; avoid 841–843 (fountain animation).
  // MOP values 1–24 identify crop/stage variants; 25+ identify civic facilities.
  // BIO and conventional parcels deliberately share the same sprite series:
  // their differences belong to the simulation, not to a post-render colour filter.
  // In all.png, each crop occupies six adjacent 3×3 groups (D0–D5):
  // columns 3–20; MAR rows 31–33, ELE rows 34–36, CER rows 37–39,
  // and VIT rows 40–42. Rows 32+ continue in the next 512px atlas tileset.
  const agricultureMapTileIds = [53, 54, 55, 223, 610, 611, 1020, 1021, 1022] as const;
  const agriculturalCropRowStart: Record<'MAR' | 'ELE' | 'CER' | 'VIT', number> = {
    MAR: 31,
    ELE: 34,
    CER: 37,
    VIT: 40,
  };
  const agricultureTileAliases: Record<string, { tileId: number; tileSet: number }> = {};
  for (const [specialization, firstRow] of Object.entries(agriculturalCropRowStart) as Array<[keyof typeof agriculturalCropRowStart, number]>) {
    for (let stage = 0; stage < 6; stage++) {
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const sourceColumn = 3 + stage * 3 + dx;
          const sourceRow = firstRow + dy;
          const sourceSet = Math.floor(sourceRow / 32);
          const sourceLocalRow = sourceRow % 32;
          const sourceTileId = sourceLocalRow * 32 + sourceColumn;
          const mapTileId = agricultureMapTileIds[dy * 3 + dx];
          agricultureTileAliases[`${stage + 1 + (specialization === 'MAR' ? 0 : specialization === 'ELE' ? 6 : specialization === 'CER' ? 12 : 18)}:${mapTileId}`] = {
            tileId: sourceTileId,
            tileSet: sourceSet,
          };
        }
      }
    }
  }
  // Civic buildings use the next atlas rows after agriculture (row 42), with
  // one 3×3 group per facility and MOP values 25+ to keep both families distinct.
  for (const facility of civicFacilityCatalog) {
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const cell = civicFacilityAtlasCell(facility.id, dx, dy);
      if (cell) agricultureTileAliases[`${cell.mopValue}:${cell.mapTileId}`] = {
        tileId: cell.atlasTileId,
        tileSet: cell.tileSet,
      };
    }
  }

  const tileLayers = [
    {
      url: tileLayer_all10,
      tileCount: 1024,
      tilesPerSet: 1024,
      tileAliases: agricultureTileAliases,
    },
  ];

  const tileWidth = 16;
  const tileHeight = 16;
  const tileSetCount = 10;
  let tileSet: number = 0;

  let canvasGL: HTMLCanvasElement | null = null;
  let ctxGL: WebGL2RenderingContext | null = null;
  let rendererBackend: MapTileRendererBackend | null = null;
  let tileRenderer: TileRenderer<unknown> | null = null;
  let initialized = false;
  /** True only after tileRenderer.initialize() finishes (atlas loaded). */
  let renderReady = false;

  let panning = $state(false);
  let panButton = $state<number | null>(null);
  let panGrabWorld: [number, number] | null = null;
  let toolDragging = false;
  // Future drawing autoscroll should be time-driven/world-tile based; pan autoscroll runs the opposite direction.
  let lastAppliedToolTile: [number, number] | null = null;
  let shiftPanHeld = $state(false);
  let screenPos: [number, number] = [0, 0];
  let tilePos: [number, number] = [0, 0];
  let screenPosLast: [number, number] = [0, 0];
  let tilePosLast: [number, number] = [0, 0];
  let screenPosDown: [number, number] = [0, 0];
  let tilePosDown: [number, number] = [0, 0];
  let panDown: [number, number] = [0, 0];
  let initialTouchX: number = 0;
  let initialTouchY: number = 0;
  let leftKeyDown = false;
  let rightKeyDown = false;
  let upKeyDown = false;
  let downKeyDown = false;
  let inKeyDown = false;
  let outKeyDown = false;
  let keyZoomScale = 0.025;
  let wheelZoomScale = 0.05;

  let autoRepeatIntervalId: ReturnType<typeof setInterval> | null = null;
  let autoRepeatDelay = 1000 / 60;
  let autoRepeatKeys: string[] = [];

  let keyPanRafId: number | null = null;
  let keyPanLastTime = 0;
  const keyPanHoldStart: Partial<Record<KeyPanDirection, number>> = {};

  let heatFlowRangeLow = 4;
  let heatFlowRangeHigh = 100;

  let micropolisSimulator: MicropolisSimulator | null = null;

  let isMounted = false;
  let resizeObserver: ResizeObserver | null = null;
  let lastCameraKey = '';

  function canvasOffsetFromEvent(event: MouseEvent): [number, number] {
    if (!canvasGL) return [0, 0];
    const rect = canvasGL.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function handlePanMouseMove(event: MouseEvent): void {
    if (!tileRenderer || !panning || !panGrabWorld) return;
    syncViewportScreenScale(tileRenderer, false);
    screenPos = canvasOffsetFromEvent(event);
    if (event.shiftKey !== shiftPanHeld) {
      shiftPanHeld = event.shiftKey;
    }
    panToKeepWorldAtScreen(tileRenderer, panGrabWorld, screenPos);
    syncCameraRevision();
    render();
  }

  function stopPan(event?: MouseEvent): void {
    if (!panning) return;
    if (event && panButton !== null && event.button !== panButton) return;
    panning = false;
    panButton = null;
    panGrabWorld = null;
    window.removeEventListener('mousemove', handlePanMouseMove);
    window.removeEventListener('mouseup', stopPan);
    render();
  }

  function startPanCapture(): void {
    window.addEventListener('mousemove', handlePanMouseMove);
    window.addEventListener('mouseup', stopPan);
  }

  function autoRepeatCommandContext(): MicropolisCommandContext {
    return {
      source: 'keyboard',
      simulator: micropolisSimulator,
      tileRenderer,
      tileLayersLength: tileLayers.length,
      heatFlowRangeLow,
      heatFlowRangeHigh,
      args: {},
    };
  }

  function keyPanActive(): boolean {
    return leftKeyDown || rightKeyDown || upKeyDown || downKeyDown;
  }

  function heldMsByDirection(now: number): Partial<Record<KeyPanDirection, number>> {
    const held: Partial<Record<KeyPanDirection, number>> = {};
    if (leftKeyDown && keyPanHoldStart.left != null) held.left = now - keyPanHoldStart.left;
    if (rightKeyDown && keyPanHoldStart.right != null) held.right = now - keyPanHoldStart.right;
    if (upKeyDown && keyPanHoldStart.up != null) held.up = now - keyPanHoldStart.up;
    if (downKeyDown && keyPanHoldStart.down != null) held.down = now - keyPanHoldStart.down;
    return held;
  }

  function applyKeyPanDelta(dtSec: number, now = performance.now()): boolean {
    if (!tileRenderer || !micropolisSimulator || dtSec <= 0) return false;
    const held = heldMsByDirection(now);
    if (Object.keys(held).length === 0) return false;

    syncViewportScreenScale(tileRenderer, false);
    const ppt = cssPixelsPerTile(tileRenderer);
    if (ppt <= 0) return false;

    const { screenDx, screenDy } = keyPanScreenDeltaCombined(held, dtSec, KEY_PAN_RAMP);
    if (screenDx === 0 && screenDy === 0) return false;

    tileRenderer.panBy(screenDx / ppt, screenDy / ppt);
    syncCameraRevision();
    render();
    return true;
  }

  function tickKeyPan(now: number): void {
    if (!keyPanActive() || !tileRenderer || !micropolisSimulator) {
      keyPanRafId = null;
      keyPanLastTime = 0;
      return;
    }

    keyPanRafId = requestAnimationFrame(tickKeyPan);

    const prev = keyPanLastTime;
    keyPanLastTime = now;
    if (prev <= 0) return;

    applyKeyPanDelta(Math.min((now - prev) / 1000, 0.05), now);
  }

  function ensureKeyPanLoop(): void {
    if (typeof window === 'undefined') return;
    if (keyPanRafId !== null) return;
    keyPanLastTime = 0;
    keyPanRafId = requestAnimationFrame(tickKeyPan);
  }

  function stopKeyPanLoop(): void {
    if (keyPanRafId !== null && typeof window !== 'undefined') {
      cancelAnimationFrame(keyPanRafId);
      keyPanRafId = null;
    }
    keyPanLastTime = 0;
  }

  function beginKeyPan(direction: KeyPanDirection): void {
    const now = performance.now();
    keyPanHoldStart[direction] = now;
    applyKeyPanDelta(1 / 60, now);
    ensureKeyPanLoop();
  }

  function endKeyPan(direction: KeyPanDirection): void {
    delete keyPanHoldStart[direction];
    if (!keyPanActive()) stopKeyPanLoop();
  }

  function startAutoRepeat(key: string): void {
    if (autoRepeatKeys.indexOf(key) < 0) {
      autoRepeatKeys.push(key);
    }
    if (autoRepeatIntervalId === null) {
      autoRepeatIntervalId = setInterval(handleAutoRepeat, autoRepeatDelay);
    }
  }

  function stopAutoRepeat(key: string | null): void {
    if (key === null) {
      autoRepeatKeys = [];
    } else if (autoRepeatKeys.indexOf(key) >= 0) {
      autoRepeatKeys.splice(autoRepeatKeys.indexOf(key), 1);
    }
    if (autoRepeatKeys.length === 0 && autoRepeatIntervalId !== null) {
      clearInterval(autoRepeatIntervalId);
      autoRepeatIntervalId = null;
    }
  }

  function handleAutoRepeat(): void {
    if (!tileRenderer || !micropolisSimulator) return;
    const ctx = autoRepeatCommandContext();
    if (inKeyDown) void commandBus.dispatch('view.zoom-in', ctx);
    if (outKeyDown) void commandBus.dispatch('view.zoom-out', ctx);
  }

  function syncCameraRevision(): void {
    const vp = tileRenderer?.viewport;
    if (!vp) return;
    const key = `${vp.panX},${vp.panY},${vp.zoom},${vp.screenWidth},${vp.screenHeight},${vp.screenZoomFactor}`;
    if (key === lastCameraKey) return;
    lastCameraKey = key;
    micropolisReactive.bumpMapCameraRevision();
  }

  registerMicropolisCommands();
  commandRecorder.attach(commandBus);

  $effect(() => {
    micropolisReactive.mapRevision;
    if (renderReady && tileRenderer) {
      render();
    }
  });

  export async function initialize(micropolisSimulator_: MicropolisSimulator): Promise<void> {
    console.log("TileView.svelte: initialize:", "micropolisSimulator:", micropolisSimulator_);
  
    micropolisSimulator = micropolisSimulator_;

    if (!micropolisSimulator || !canvasGL) return;

    // Prevent double-initialization when remounting/showing tab again
    if (initialized && tileRenderer) {
      console.log('TileView.svelte: initialize skipped (already initialized)');
      resizeCanvas();
      return;
    }

    if (canvasGL == null) {
      console.log('TileView.svelte: initialize: canvasGL is null!');
      return;
    }

    // Playable batch 1: canvas software renderer (reliable with all.png atlas).
    // WebGL opt-in via prefer: ['webgl', 'canvas'] for parity tests; holodeck is batch 2.
    const created = createMapTileRenderer(canvasGL, { prefer: ['canvas'] });
    if (created == null) {
      console.log('TileView.svelte: initialize: no supported renderer backend!');
      return;
    }

    rendererBackend = created.backend;
    ctxGL = created.webglContext;
    console.log(`TileView.svelte: using ${rendererBackend} tile renderer`);

    const eng = micropolisSimulator.micropolisengine;
    if (!eng) return;

    const renderer = created.renderer;
    await renderer.initialize(
      canvasGL,
      created.context,
      micropolisSimulator.mapData!,
      micropolisSimulator.mopData!,
      eng.WORLD_W,
      eng.WORLD_H,
      tileWidth,
      tileHeight,
      tileLayers);

    tileRenderer = renderer;
    renderReady = true;

    tileRenderer.panTo(eng.WORLD_W * 0.5, eng.WORLD_H * 0.5);
    tileRenderer.zoomTo(1.0);
    tileRenderer.tileLayer = 0;

    micropolisSimulator.fillMopTiles(tileSet);

    micropolisReactive.registerMapPan((x, y) => {
      tileRenderer?.panTo(x, y);
      render();
    });

    if (typeof window != "undefined") {
      canvasGL.addEventListener('wheel', onwheel, {passive: false});
    }

    isMounted = true;
    initialized = true;

    resizeCanvas();
    refocusCanvas();

    // Visibility-based pause/resume to avoid ticking when hidden
    if (typeof document !== 'undefined') {
      const onVis = () => {
        const hidden = document.hidden;
        if (micropolisSimulator) {
          micropolisSimulator.setPaused(hidden || editorModeState.active);
        }
        if (!hidden) requestAnimationFrame(() => { resizeCanvas(); render(); });
      };
      document.addEventListener('visibilitychange', onVis);
    }

    // Observe the canvas's PARENT element for size changes
    const parentElement = canvasGL?.parentElement;
    if (parentElement && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(entries => {
        // We are only observing one element
        // const entry = entries[0];
        // console.log("ResizeObserver triggered", entry.contentRect);
        requestAnimationFrame(resizeCanvas); // Debounce slightly with rAF
      });
      resizeObserver.observe(parentElement);
      console.log("TileView.svelte: ResizeObserver attached to parent.");

      // Initial size check
       requestAnimationFrame(resizeCanvas);

    } else {
       console.warn("TileView.svelte: ResizeObserver not supported or parentElement not found. Falling back to window resize.");
       // Fallback for older browsers or if parent isn't immediately available
       if (typeof window !== 'undefined') {
           window.addEventListener('resize', handleWindowResize);
       }
       // Initial size check
       requestAnimationFrame(resizeCanvas);
    }

  }

  function syncAgriculturalZonesToMap(): void {
    const simulator = micropolisSimulator;
    const engine = simulator?.micropolisengine;
    const map = simulator?.mapData;
    const mop = simulator?.mopData;
    if (!engine || !map || !mop) return;

    const reservedIds = new Set<number>(agricultureMapTileIds);
    // Clear stale agricultural cells first. The placement operation already
    // turns the underlying 3×3 parcel into dirt, so dirt is the safe base tile.
    for (let index = 0; index < map.length; index++) {
      if (reservedIds.has(map[index] & engine.MapTileBits.LOMASK.value)) {
        map[index] = engine.Tiles.DIRT.value;
        mop[index] = tileSet;
      }
    }

    const scenarioId = micropolisReactive.cityFileName || micropolisReactive.cityName || 'default';
    const zones = Object.values(loadScenarioData(scenarioId).agriculturalZones ?? {});
    for (const zone of zones) {
      const left = zone.x - 1;
      const top = zone.y - 1;
      if (left < 0 || top < 0 || left + 3 > engine.WORLD_W || top + 3 > engine.WORLD_H) continue;
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const index = (left + dx) * engine.WORLD_H + top + dy;
          map[index] = agricultureMapTileIds[dy * 3 + dx];
          // MOP ranges 1–6, 7–12, 13–18 and 19–24 select MAR, ELE, CER and VIT.
          // BIO and CONV share the same range and therefore the same sprites.
          const cropOffset = zone.specialization === 'ELE' ? 6
            : zone.specialization === 'CER' ? 12
              : zone.specialization === 'VIT' ? 18 : 0;
          mop[index] = zone.level + 1 + cropOffset;
        }
      }
    }
    // Civic facilities are stored as scenario placements, not native Micropolis
    // zones. They share the reserved 3×3 map IDs but use MOP 25+ for atlas groups.
    const civicFacilities = Object.values(loadScenarioData(scenarioId).civicFacilities ?? {});
    for (const facility of civicFacilities) {
      const left = facility.x - 1;
      const top = facility.y - 1;
      if (left < 0 || top < 0 || left + 3 > engine.WORLD_W || top + 3 > engine.WORLD_H) continue;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
        const cell = civicFacilityAtlasCell(facility.typeId, dx, dy);
        if (!cell) continue;
        const index = (left + dx) * engine.WORLD_H + top + dy;
        map[index] = cell.mapTileId;
        mop[index] = cell.mopValue;
      }
    }
  }

  export function render(): void {
    if (!renderReady || !tileRenderer || !micropolisSimulator) return;
    if (!micropolisSimulator.syncMapViews()) return;
    syncAgriculturalZonesToMap();
    tileRenderer.mapData = micropolisSimulator.mapData!;
    tileRenderer.mopData = micropolisSimulator.mopData!;
    try {
      tileRenderer.render();
      syncCameraRevision();
    } catch (e) {
      console.warn('TileView.svelte: render failed:', e);
    }
  }

  /** Viewport for cursor DOM frames — scale synced on read; pan bounds only on resize/zoom. */
  export function getMapViewport() {
    if (tileRenderer) syncViewportScreenScale(tileRenderer, false);
    return tileRenderer?.viewport ?? null;
  }

  // Function to resize the canvas to match the screen size.
  function resizeCanvas() {
    if (!canvasGL || !tileRenderer) {
      return;
    }

    // Get the size the browser is actually displaying the canvas element at
    const layout = canvasGL.getBoundingClientRect();
    const displayWidth = layout.width;
    const displayHeight = layout.height;

    // Check if the canvas's drawing buffer size matches the display size (scaled by DPR)
    const deviceRatio = window.devicePixelRatio || 1;
    const requiredWidth = Math.round(displayWidth * deviceRatio);
    const requiredHeight = Math.round(displayHeight * deviceRatio);

    // Only resize if needed to prevent flicker and unnecessary work
    // Or if sizes are very small, force a minimum size to prevent issues
    if (canvasGL.width !== requiredWidth || 
        canvasGL.height !== requiredHeight ||
        requiredWidth < 100 ||
        requiredHeight < 100) {
      
      // Ensure minimum reasonable size
      const finalWidth = Math.max(requiredWidth, 100);
      const finalHeight = Math.max(requiredHeight, 100);
      
      // Set the canvas drawing buffer size.
      canvasGL.width = finalWidth;
      canvasGL.height = finalHeight;

      console.log(`TileView.svelte: Resized canvas drawing buffer to ${canvasGL.width}x${canvasGL.height}`);

      if (ctxGL) {
        ctxGL.viewport(0, 0, canvasGL.width, canvasGL.height);
      }

      // Canvas 2D context is reset when the drawing buffer size changes.
      if (rendererBackend === 'canvas') {
        const ctx2d = canvasGL.getContext('2d');
        if (ctx2d) tileRenderer.context = ctx2d;
      }

      // Tell the TileRenderer the new CSS display size (use actual backing-store scale)
      const backingScale = displayWidth > 0 ? canvasGL.width / displayWidth : deviceRatio;
      tileRenderer.setScreenSize(displayWidth, displayHeight, backingScale, true);

      // Re-render the scene with the new sizes
      render();
    } else {
      // Even if buffer size is correct, CSS size might have changed, update renderer
      const backingScale = displayWidth > 0 ? canvasGL.width / displayWidth : deviceRatio;
      tileRenderer.setScreenSize(displayWidth, displayHeight, backingScale, true);
      render(); // Always render to ensure display is updated
    }
  }

  export function trackMouse(event: MouseEvent) {
    screenPosLast = screenPos;
    tilePosLast = tilePos;

    screenPos = canvasOffsetFromEvent(event);

    if (event.shiftKey !== shiftPanHeld) {
      shiftPanHeld = event.shiftKey;
    }

    if (tileRenderer != null) {
      syncViewportScreenScale(tileRenderer, false);
      tilePos = tileRenderer.viewport.screenToWorldTile(screenPos);
      toolState.setHoverTile(tilePos);
    }
  }

  function toolResultMessage(result: { value: number } | number): string | null {
    const eng = micropolisSimulator?.micropolisengine;
    if (!eng) return null;
    const v = typeof result === 'number' ? result : result.value;
    const tr = eng.ToolResult;
    if (v === tr.TOOLRESULT_NO_MONEY.value) return 'Insufficient funds';
    if (v === tr.TOOLRESULT_NEED_BULLDOZE.value) return 'Bulldoze first';
    if (v === tr.TOOLRESULT_FAILED.value) return 'Cannot build here';
    return null;
  }

  function applyToolAt(tx: number, ty: number): void {
    const simulator = micropolisSimulator;
    const eng = simulator?.micropolisengine;
    const micropolis = simulator?.micropolis;
    if (!eng || !simulator || !micropolis) return;

    const tileX = Math.floor(tx);
    const tileY = Math.floor(ty);
    if (lastAppliedToolTile?.[0] === tileX && lastAppliedToolTile[1] === tileY) return;
    lastAppliedToolTile = [tileX, tileY];

    const mapBefore = micropolisReactive.memory.mapU16;
    const before = mapBefore ? new Uint16Array(mapBefore) : null;
    const fundsBefore = micropolis.totalFunds;
    const runEngineTool = (run: () => { value: number } | number) =>
      runToolWithTemporaryEditorFunds(editorModeState.active, micropolis.totalFunds, (funds) => micropolis.setFunds(funds), run);
    const agriculturalLevel = agriculturalLevelForTool(toolState.activeToolId);
    const agriculturalProductionMode = agriculturalProductionModeForTool(toolState.activeToolId);
    const agriculturalSpecialization = agriculturalSpecializationForTool(toolState.activeToolId);
    const civicFacilityType = civicFacilityTypeForTool(toolState.activeToolId);
    const agriculturalScenarioId = micropolisReactive.cityFileName || micropolisReactive.cityName || 'default';
    const agriculturalDataBefore = loadScenarioData(agriculturalScenarioId);
    const directBuildingCenter = editorModeState.active
      ? resolveDirectBuildingCenterTile(eng, toolState.activeToolId)
      : null;
    const isDemolitionTool = toolState.activeToolId === 'bulldoze' ||
      (editorModeState.active && toolState.activeToolId === 'clear');
    const customBuilding = isDemolitionTool
      ? findScenarioBuildingAtTile(agriculturalDataBefore, tileX, tileY)
      : null;
    let result: { value: number } | number;
    if (customBuilding) {
      // Civic facilities and farms are virtual 3×3 scenario placements painted by
      // the renderer. The native Micropolis bulldozer cannot see those atlas tiles,
      // so clear the complete underlying footprint; the metadata cleanup below
      // removes the placement itself and its recurring maintenance costs.
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        micropolisReactive.poke.setTile(customBuilding.x + dx, customBuilding.y + dy, eng.Tiles.DIRT.value);
      }
      micropolisReactive.poke.updateMaps();
      result = eng.ToolResult.TOOLRESULT_OK;
    } else if (editorModeState.active && toolState.activeToolId === 'clear') {
      // CLEAR removes a whole structure through the engine, then restores the selected cell to bare dirt.
      runEngineTool(() => micropolisReactive.poke.doTool(eng.EditingTool.TOOL_BULLDOZER, tileX, tileY));
      micropolisReactive.poke.setTile(tileX, tileY, eng.Tiles.DIRT.value);
      micropolisReactive.poke.updateMaps();
      result = eng.ToolResult.TOOLRESULT_OK;
    } else if (editorModeState.active && (
      toolState.activeToolId === 'terrain-paint' ||
      toolState.activeToolId === 'water' ||
      toolState.activeToolId === 'land' ||
      toolState.activeToolId === 'forest'
    )) {
      // In Maquettiste mode, the dedicated Water / Land / Forest tools must use
      // the same terrain-aware brush as the palette. The engine's legacy water
      // tool only places its classic tile and does not reliably excavate a
      // complete solid-land shoreline with the local contour reconstruction.
      const brush = toolState.activeToolId === 'terrain-paint'
        ? toolState.activeTerrainBrush
        : toolState.activeToolId;
      const currentTile = micropolis.getTile(tileX, tileY) & eng.MapTileBits.LOMASK.value;
      const wasWater = currentTile >= eng.Tiles.WATER_LOW.value && currentTile <= eng.Tiles.WATER_HIGH.value;
      const wasTree = currentTile >= eng.Tiles.WOODS_LOW.value && currentTile <= eng.Tiles.WOODS_HIGH.value;
      const isNaturalTerrain = currentTile === eng.Tiles.DIRT.value || wasWater || wasTree;

      // Remove a complete existing structure/network when possible; the selected cell
      // is then replaced unconditionally, so the brush works on every map cell.
      if (!isNaturalTerrain) {
        runEngineTool(() => micropolisReactive.poke.doTool(eng.EditingTool.TOOL_BULLDOZER, tileX, tileY));
      }

      const tileValue = brush === 'forest'
        ? (eng.Tiles.WOODS.value | eng.MapTileBits.BLBNBIT.value)
        : brush === 'water'
          ? eng.Tiles.RIVER.value
          : eng.Tiles.DIRT.value;
      micropolisReactive.poke.setTile(tileX, tileY, tileValue);

      micropolisReactive.poke.rebuildTerrainForEditor(
        tileX,
        tileY,
        brush === 'water' || wasWater,
        brush === 'forest' || wasTree,
        brush === 'forest'
      );
      result = eng.ToolResult.TOOLRESULT_OK;
    } else if (civicFacilityType !== null) {
      const left = tileX - 1;
      const top = tileY - 1;
      const spec = civicFacilityCatalog.find((facility) => facility.id === civicFacilityType);
      if (!spec || left < 0 || top < 0 || left + 3 > eng.WORLD_W || top + 3 > eng.WORLD_H) {
        result = eng.ToolResult.TOOLRESULT_FAILED;
      } else {
        const existingAtCenter = agriculturalDataBefore.civicFacilities?.[`${tileX},${tileY}`];
        let buildable = true;
        for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
          const tile = micropolis.getTile(left + dx, top + dy) & eng.MapTileBits.LOMASK.value;
          const isOwnCivicTile = existingAtCenter && civicFacilityMapTileIds.some((reservedId) => reservedId === tile);
          const isBuildableNaturalGround = tile === eng.Tiles.DIRT.value ||
            // Match the agricultural placement rule: natural woodland and cleared rubble are valid land.
            // The interval starts after the water tiles, so rivers/lakes remain protected.
            (tile >= eng.Tiles.WOODS_LOW.value && tile <= eng.Tiles.LASTRUBBLE.value) ||
            isOwnCivicTile;
          if (!isBuildableNaturalGround) buildable = false;
        }
        const overlapsAgriculture = Object.values(agriculturalDataBefore.agriculturalZones ?? {}).some((zone) =>
          Math.abs(zone.x - tileX) < 3 && Math.abs(zone.y - tileY) < 3
        );
        const overlapsCivic = Object.values(agriculturalDataBefore.civicFacilities ?? {}).some((facility) =>
          !(facility.x === tileX && facility.y === tileY) &&
          Math.abs(facility.x - tileX) < 3 && Math.abs(facility.y - tileY) < 3
        );
        const cost = editorModeState.active ? 0 : spec.constructionCost;
        if (!buildable || overlapsAgriculture || overlapsCivic) result = eng.ToolResult.TOOLRESULT_FAILED;
        else if (micropolis.totalFunds < cost) result = eng.ToolResult.TOOLRESULT_NO_MONEY;
        else {
          for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
            micropolisReactive.poke.setTile(left + dx, top + dy, eng.Tiles.DIRT.value);
          }
          saveScenarioData(upsertCivicFacility(agriculturalDataBefore, {
            id: `${tileX},${tileY}`, typeId: civicFacilityType, x: tileX, y: tileY
          }));
          if (cost > 0) micropolisReactive.poke.setFunds(micropolis.totalFunds - cost);
          micropolisReactive.poke.updateMaps();
          result = eng.ToolResult.TOOLRESULT_OK;
        }
      }
    } else if (agriculturalLevel !== null) {
      const left = tileX - 1;
      const top = tileY - 1;
      if (left < 0 || top < 0 || left + 3 > eng.WORLD_W || top + 3 > eng.WORLD_H) {
        result = eng.ToolResult.TOOLRESULT_FAILED;
      } else {
        let buildable = true;
        const existingZoneAtCenter = agriculturalDataBefore?.agriculturalZones?.[`${tileX},${tileY}`];
        for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
          const tile = micropolis.getTile(left + dx, top + dy) & eng.MapTileBits.LOMASK.value;
          // Accept bare soil, every tree/forest variant (including WOODS2–5),
          // cleared rubble, and this parcel's own virtual agricultural tiles.
          // Water, fire/flood tiles, roads, networks and buildings stay protected.
          const isOwnAgriculturalTile = existingZoneAtCenter !== undefined &&
            agricultureMapTileIds.some((reservedId) => reservedId === tile);
          const isBuildableNaturalGround = tile === eng.Tiles.DIRT.value ||
            (tile >= eng.Tiles.WOODS_LOW.value && tile <= eng.Tiles.LASTRUBBLE.value) ||
            isOwnAgriculturalTile;
          if (!isBuildableNaturalGround) buildable = false;
        }
        const overlaps = Object.values(agriculturalDataBefore?.agriculturalZones ?? {}).some((zone) =>
          !(zone.x === tileX && zone.y === tileY) && Math.abs(zone.x - tileX) < 3 && Math.abs(zone.y - tileY) < 3
        );
        const cost = editorModeState.active ? 0 : 100;
        if (!buildable || overlaps) result = eng.ToolResult.TOOLRESULT_FAILED;
        else if (micropolis.totalFunds < cost) result = eng.ToolResult.TOOLRESULT_NO_MONEY;
        else {
          for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
            micropolisReactive.poke.setTile(left + dx, top + dy, eng.Tiles.DIRT.value);
          }
          // Normal gameplay first places an anonymous Zone A / D0. Its crop
          // and BIO/conventional mode are drawn only when the first development
          // stage is reached; editor tools keep their explicit assignments.
          const newParcel = editorModeState.active
            ? {
                id: `${tileX},${tileY}`, x: tileX, y: tileY,
                level: agriculturalLevel, monthsInStage: 0,
                specialization: agriculturalSpecialization ?? 'MAR',
                productionMode: agriculturalProductionMode ?? 'BIO'
              }
            : createUndeterminedAgriculturalZone(tileX, tileY);
          const data = upsertAgriculturalZone(agriculturalDataBefore!, newParcel);
          saveScenarioData(data);
          if (cost > 0) micropolisReactive.poke.setFunds(micropolis.totalFunds - cost);
          micropolisReactive.poke.updateMaps();
          result = eng.ToolResult.TOOLRESULT_OK;
        }
      }
    } else if (directBuildingCenter !== null) {
      const left = tileX - 1;
      const top = tileY - 1;
      if (left < 0 || top < 0 || left + 3 > eng.WORLD_W || top + 3 > eng.WORLD_H) {
        result = eng.ToolResult.TOOLRESULT_FAILED;
      } else {
        // Let the engine bulldozer remove any existing multi-tile structure first.
        runEngineTool(() => micropolisReactive.poke.doTool(eng.EditingTool.TOOL_BULLDOZER, tileX, tileY));
        const bits = eng.MapTileBits;
        const firstTile = directBuildingCenter - 4;
        const isHouseLot = toolState.activeToolId === 'res-houses';
        for (let dy = 0; dy < 3; dy++) {
          for (let dx = 0; dx < 3; dx++) {
            const isCenter = dx === 1 && dy === 1;
            const tileId = isHouseLot
              ? (isCenter ? eng.Tiles.FREEZ.value : eng.Tiles.HOUSE.value + ((dy * 3 + dx) % 12))
              : firstTile + dy * 3 + dx;
            const tileFlags = isHouseLot ? bits.BLBNCNBIT.value : bits.BNCNBIT.value;
            let value = tileId + tileFlags;
            if (isCenter) {
              value |= bits.ZONEBIT.value | bits.BULLBIT.value;
              const powered = micropolis.getPowerGrid(tileX, tileY);
              if (powered) value |= bits.PWRBIT.value;
            }
            micropolisReactive.poke.setTile(left + dx, top + dy, value);
          }
        }
        micropolisReactive.poke.updateMaps();
        result = eng.ToolResult.TOOLRESULT_OK;
      }
    } else {
      const tool = resolveEditingTool(eng, toolState.activeToolId);
      result = runEngineTool(() => micropolisReactive.poke.doTool(tool, tileX, tileY));
    }
    if (agriculturalLevel === null && civicFacilityType === null && toolState.activeToolId !== 'query') {
      const resultCode = typeof result === 'number' ? result : result.value;
      if (resultCode === eng.ToolResult.TOOLRESULT_OK.value) {
        const affectedZones = Object.values(agriculturalDataBefore.agriculturalZones ?? {}).filter((zone) =>
          Math.abs(zone.x - tileX) <= 1 && Math.abs(zone.y - tileY) <= 1
        );
        let nextData = agriculturalDataBefore;
        for (const zone of affectedZones) nextData = removeAgriculturalZone(nextData, zone.x, zone.y);
        const affectedCivic = Object.values(agriculturalDataBefore.civicFacilities ?? {}).filter((facility) =>
          Math.abs(facility.x - tileX) <= 1 && Math.abs(facility.y - tileY) <= 1
        );
        for (const facility of affectedCivic) nextData = removeCivicFacility(nextData, facility.x, facility.y);
        if (affectedZones.length || affectedCivic.length) saveScenarioData(nextData);
      }
    }
    const afterMap = micropolisReactive.memory.mapU16;
    const fundsDelta = micropolis.totalFunds - fundsBefore;
    const agriculturalDataAfter = loadScenarioData(agriculturalScenarioId);
    const agriculturalDataChanged =
      JSON.stringify(agriculturalDataBefore.agriculturalZones) !== JSON.stringify(agriculturalDataAfter.agriculturalZones);
    const civicDataChanged =
      JSON.stringify(agriculturalDataBefore.civicFacilities ?? {}) !== JSON.stringify(agriculturalDataAfter.civicFacilities ?? {});
    if (before && afterMap) {
      const changes: Array<{ index: number; before: number; after: number }> = [];
      for (let i = 0; i < Math.min(before.length, afterMap.length); i++) {
        if (before[i] !== afterMap[i]) changes.push({ index: i, before: before[i], after: afterMap[i] });
      }
      if (changes.length || agriculturalDataChanged || civicDataChanged) {
        const restore = (field: 'before' | 'after') => {
          const live = micropolisReactive.memory.mapU16;
          if (!live) return;
          for (const change of changes) {
            const x = Math.floor(change.index / eng.WORLD_H);
            const y = change.index % eng.WORLD_H;
            micropolisReactive.poke.setTile(x, y, change[field]);
          }
          micropolisReactive.poke.updateMaps();
          const currentFunds = micropolisReactive.totalFunds;
          micropolisReactive.poke.setFunds(field === 'before' ? currentFunds - fundsDelta : currentFunds + fundsDelta);
          if (agriculturalDataChanged || civicDataChanged) {
            saveScenarioData(field === 'before' ? agriculturalDataBefore : agriculturalDataAfter);
            micropolisReactive.refreshCityClimateIndex();
            if (civicDataChanged) micropolisReactive.refreshCivicFacilityNeeds();
          }
          simulator.render();
        };
        commandBus.recordUndo({
          label: `Paint ${toolState.activeToolId}`,
          run: () => restore('before'),
          redo: () => restore('after')
        });
      }
    }
    const feedback = toolResultMessage(result as { value: number });
    toolState.setLastToolFeedback(feedback);
    const finalResultCode = typeof result === 'number' ? result : result.value;
    if (finalResultCode === eng.ToolResult.TOOLRESULT_OK.value) micropolisReactive.refreshCivicFacilityNeeds();
    if (editorModeState.active || agriculturalLevel !== null || civicFacilityType !== null) micropolisReactive.refreshCityClimateIndex();
    simulator.render();
  }

  function isPanMouseButton(button: number): boolean {
    return button === 1 || button === 2;
  }

  function shouldPan(event: MouseEvent): boolean {
    return shiftPanHeld || isPanMouseButton(event.button) || (event.button === 0 && event.shiftKey);
  }

  export function onmousedown(event: MouseEvent): void {

    if (!tileRenderer) return;

    trackMouse(event);

    if (shouldPan(event)) {
      event.preventDefault();
      syncViewportScreenScale(tileRenderer, false);
      panning = true;
      panButton = event.button;
      screenPosDown = screenPos;
      panDown = [tileRenderer.panX, tileRenderer.panY];
      panGrabWorld = tileRenderer.viewport.screenToWorldTile(screenPos);
      startPanCapture();
      return;
    }

    if (event.button === 0) {
      lastAppliedToolTile = null;
      toolDragging = true;
      applyToolAt(tilePos[0], tilePos[1]);
    }
  }

  export function onmousemove(event: MouseEvent): void {

    if (!tileRenderer) return;

    trackMouse(event);

    if (panning) {
      return;
    }

    if (toolDragging && event.buttons & 1) {
      applyToolAt(tilePos[0], tilePos[1]);
    }
  }

  export function onmouseup(event: MouseEvent): void {
    if (panning) {
      stopPan(event);
    }
    if (event.button === 0) {
      toolDragging = false;
      lastAppliedToolTile = null;
    }
  }

  export function onkeydown(event: KeyboardEvent): void {
    //console.log('TileView.svelte: onkeydown: event:', event, 'target:', event.target, 'keyCode:', event.keyCode);

    if (!micropolisSimulator || !micropolisSimulator.micropolis || !tileRenderer || !micropolisSimulator) return;

    const key = event.key;

    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) void commandBus.redo(commandContext(event));
      else void commandBus.undo(commandContext(event));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'y') {
      event.preventDefault();
      void commandBus.redo(commandContext(event));
      return;
    }

    if (key === 'Shift') {
      shiftPanHeld = true;
    }

    if (
      key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const toolId = TOOL_BY_SHORTCUT[key.toLowerCase()];
      if (toolId) {
        const terrainTools = ['water', 'land', 'forest'];
        if (terrainTools.includes(toolId) && !editorModeState.active) return;
        toolState.setActiveTool(toolId);
        return;
      }
    }

    switch (key) {

      case " ": // Space is deliberately unbound: it must never rotate or mutate map tiles.
        event.preventDefault();
        break;

      case "ArrowLeft":
        if (!leftKeyDown) {
          leftKeyDown = true;
          beginKeyPan('left');
        }
        break;

      case "ArrowRight":
        if (!rightKeyDown) {
          rightKeyDown = true;
          beginKeyPan('right');
        }
        break;

      case "ArrowUp":
        if (!upKeyDown) {
          upKeyDown = true;
          beginKeyPan('up');
        }
        break;

      case "ArrowDown":
        if (!downKeyDown) {
          downKeyDown = true;
          beginKeyPan('down');
        }
        break;

      case ",":
        if (!inKeyDown) {
          inKeyDown = true;
          void commandBus.dispatch('view.zoom-in', autoRepeatCommandContext());
          startAutoRepeat(key);
        }
        break;

      case ".":
        if (!outKeyDown) {
          outKeyDown = true;
          void commandBus.dispatch('view.zoom-out', autoRepeatCommandContext());
          startAutoRepeat(key);
        }
        break;

      case "+":
        event.preventDefault();
        void commandBus.dispatch('tile-layer.next', commandContext(event));
        break;

      case "_":
        event.preventDefault();
        void commandBus.dispatch('tile-layer.previous', commandContext(event));
        break;

      default:
        void commandBus.dispatchShortcut(shortcutFromKeyboardEvent(event), commandContext(event));
        break;
    }
  }  

  function commandContext(event: KeyboardEvent, args: Record<string, unknown> = {}): MicropolisCommandContext {
    return {
      source: 'keyboard',
      event,
      target: event.target,
      simulator: micropolisSimulator,
      tileRenderer,
      tileLayersLength: tileLayers.length,
      heatFlowRangeLow,
      heatFlowRangeHigh,
      args,
    };
  }

  export function onkeyup(event: KeyboardEvent): void {
  //console.log('TileView.svelte: onkeyup: event:', event, 'target:', event.target, 'keyCode:', event.keyCode);
    const key = event.key;

    if (key === 'Shift') {
      shiftPanHeld = false;
    }

    switch (key) {

      case "ArrowLeft": // left
        leftKeyDown = false;
        endKeyPan('left');
        break;

      case "ArrowRight": // right 
        rightKeyDown = false;
        endKeyPan('right');
        break;

      case "ArrowDown": // down
        downKeyDown = false;
        endKeyPan('down');
        break;

      case "ArrowUp": // up
        upKeyDown = false;
        endKeyPan('up');
        break;

      case ",": // in ,
        inKeyDown = false;
        stopAutoRepeat(key);
        break;

      case ".": // out .
        outKeyDown = false;
        stopAutoRepeat(key);
        break;

    }
  }

  export function onwheel(event: WheelEvent): void {

    if (!tileRenderer || !micropolisSimulator) return;

    // Only prevent default within our canvas
    // This keeps the event from propagating to the page
    event.preventDefault();
    event.stopPropagation();
    
    const delta = event.deltaY > 0 ? -wheelZoomScale : wheelZoomScale; // Change the multiplier as needed
    const zoomFactor = 1 + delta; // Adjust the zoom factor based on the delta
    //console.log('onwheel: event:', event, 'delta:', delta, 'zoomFactor:', zoomFactor);
    
    tileRenderer.zoomBy(zoomFactor);
    
    micropolisSimulator.render();
  }

  export function setTileSet(index: number) {
    
    if (!micropolisSimulator) return;

    tileSet = ((Math.trunc(index) % tileSetCount) + tileSetCount) % tileSetCount;
    micropolisSimulator.fillMopTiles(tileSet);

    micropolisSimulator.render();
  }
  
  export function setTileLayer(index: number) {
    if (!tileRenderer || !micropolisSimulator) return;

    //console.log('setTileLayer:', index);
    tileRenderer.tileLayer = index;
    micropolisSimulator.render();
  }
  
  export function refocusCanvas() {
    if (canvasGL && 
        (document.activeElement !== canvasGL)) {
      canvasGL.focus();
    }
  }

  function handleTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    initialTouchX = touch.clientX;
    initialTouchY = touch.clientY;
    console.log(`MicropolisView: handleTouchStart: event: ${event} initialTouchX": ${initialTouchX} initialTouchY: ${initialTouchY}`);
  }

  function handleTouchMove(event: TouchEvent) {
    const touch = event.touches[0];
    const deltaX = touch.clientX - initialTouchX;
    const deltaY = touch.clientY - initialTouchY;
    console.log(`MicropolisView: handleTouchMove: event: ${event} deltaX": ${deltaX} deltaY: ${deltaY}`);
  }

  function handleTouchEnd(event: TouchEvent) {
    console.log(`MicropolisView: handleTouchEnd: event: ${event}`);
  }

  function handlePan(detail: any) {
    const { deltaX, deltaY } = detail;
    console.log(`TileView: handlePan: event: ${event} deltaX: ${deltaX} deltaY: ${deltaY}`);
  }

  function handlePinch(detail: any) {
    const { scale } = detail;
    console.log(`TileView: handleScale: detail: ${detail}`);
  }

  function handleDeviceMotion(event: DeviceMotionEvent) {
    if (event.rotationRate) {
      const { alpha, beta, gamma } = event.rotationRate;
      console.log(`TileView: handleDeviceMotion: event: ${event} alpha: ${alpha} beta: ${beta} gamma: ${gamma}`);
    }
  }

  onMount(() => {
    console.log("TileView.svelte: onMount");

    if (typeof window != 'undefined') {
/*
      // Touch event listeners
      window.document.addEventListener('touchstart', handleTouchStart, false);
      window.document.addEventListener('touchmove', handleTouchMove, false);
      window.document.addEventListener('touchend', handleTouchEnd, false);
*/
      window.addEventListener('devicemotion', handleDeviceMotion, false);
      
      // Focus the canvas but don't trap all input
      if (canvasGL) {
        // Give focus only when mouse enters the canvas
        const canvas = canvasGL; // Avoid TypeScript null check issues
        canvas.addEventListener('mouseenter', () => {
          canvas.focus();
        });
      }
    }

  });

  onDestroy(() => {
    console.log('TileView.svelte: onDestroy');
    
    stopAutoRepeat(null);
    stopKeyPanLoop();

    if (typeof window !== 'undefined') {
      window.removeEventListener('mousemove', handlePanMouseMove);
      window.removeEventListener('mouseup', stopPan);
/*
      window.document.removeEventListener('touchstart', handleTouchStart);
      window.document.removeEventListener('touchmove', handleTouchMove);
      window.document.removeEventListener('touchend', handleTouchEnd);
*/
      window.removeEventListener('devicemotion', handleDeviceMotion);
      
      // Make sure wheel event listener is removed
      if (canvasGL) {
        const canvas = canvasGL; // Avoid TypeScript null check issues
        canvas.removeEventListener('wheel', onwheel);
        
        // Also remove the mouseenter listener
        canvas.removeEventListener('mouseenter', () => {
          canvas.focus();
        });
      }

      window.removeEventListener('resize', handleWindowResize); // Clean up fallback listener
    }

    isMounted = false;
    initialized = false;
    renderReady = false;
    tileRenderer = null;
    if (resizeObserver) {
      resizeObserver.disconnect();
      console.log("TileView.svelte: ResizeObserver disconnected.");
    }
});

   // Fallback resize handler
   function handleWindowResize() {
       requestAnimationFrame(resizeCanvas);
   }

</script>

<canvas
  class="tileview-canvas"
  bind:this={canvasGL}
  tabindex="0"
  style:cursor={toolCursor(toolState.activeToolId, panning, shiftPanHeld)}
  onmousedown={onmousedown}
  onmousemove={onmousemove}
  onmouseup={onmouseup}
  onkeydown={onkeydown}
  onkeyup={onkeyup}
  onmouseleave={() => { if (!panning) { toolDragging = false; lastAppliedToolTile = null; } }}
  oncontextmenu={(e) => e.preventDefault()}
></canvas>
<!--
  use:pan={{ onPan: (any: any) => handlePan(any) }}
  use:pinch={{ onPinch: (any: any) => handlePinch(any) }}
-->

<style>

  .tileview-canvas {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    background: #2a3548;
    image-rendering: pixelated;
    touch-action: none;
    z-index: 1;
    pointer-events: auto;
  }

</style>
