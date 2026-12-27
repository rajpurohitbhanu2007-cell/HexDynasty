import { useEffect, useRef, useState } from 'react';
import {
  HEX_SIZE,
  axialToPixel,
  getNearestEdge,
  hexKey,
  pixelToAxial,
} from '../game/hexMath';
import type {
  CameraState,
  EditorTool,
  HexKey,
  HexMapData,
  MapMode,
  OverlayState,
} from '../game/types';
import { renderHexMap } from '../render/hexRenderer';

interface HexCanvasProps {
  map: HexMapData;
  camera: CameraState;
  onCameraChange: (next: CameraState) => void;
  overlays: OverlayState;
  mapMode: MapMode;
  activeDynastyId: string;
  selectedKey: HexKey | null;
  hoverKey: HexKey | null;
  hoverEdge: number | null;
  onHoverChange: (key: HexKey | null, edge: number | null) => void;
  activeTool: EditorTool;
  brushRadius: number;
  onTileSelect: (key: HexKey) => void;
  onStrokeStart: () => void;
  onPaintAt: (key: HexKey) => void;
  onEraseAt: (key: HexKey) => void;
  onEyedropAt: (key: HexKey) => void;
  onToggleRiverEdge: (key: HexKey, edge: number) => void;
}

export function HexCanvas({
  map,
  camera,
  onCameraChange,
  overlays,
  mapMode,
  activeDynastyId,
  selectedKey,
  hoverKey,
  hoverEdge,
  onHoverChange,
  activeTool,
  brushRadius,
  onTileSelect,
  onStrokeStart,
  onPaintAt,
  onEraseAt,
  onEyedropAt,
  onToggleRiverEdge,
}: HexCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [helpPinned, setHelpPinned] = useState(false);
  const [helpHovered, setHelpHovered] = useState(false);
  const showHelp = helpPinned || helpHovered;

  const dragState = useRef<{
    mode: 'none' | 'pan' | 'paint' | 'erase';
    startX: number;
    startY: number;
    startCamX: number;
    startCamY: number;
    moved: boolean;
    lastKey: HexKey | null;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startCamX: 0,
    startCamY: 0,
    moved: false,
    lastKey: null,
  });

  const spaceHeld = useRef(false);

  // Track spacebar for quick pan from any tool
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spaceHeld.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeld.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Render loop on state/size changes
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const draw = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderHexMap(ctx, {
        map,
        camera,
        overlays,
        mapMode,
        activeDynastyId,
        selectedKey,
        hoverKey,
        hoverEdge,
        activeTool,
        brushRadius,
        width: w,
        height: h,
      });
    };

    draw();

    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [map, camera, overlays, mapMode, activeDynastyId, selectedKey, hoverKey, hoverEdge, activeTool, brushRadius]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - rect.width / 2) / camera.zoom + camera.x,
      y: (sy - rect.height / 2) / camera.zoom + camera.y,
    };
  };

  const hitTest = (clientX: number, clientY: number): { key: HexKey | null; edge: number | null } => {
    const world = screenToWorld(clientX, clientY);
    const axial = pixelToAxial(world.x, world.y, HEX_SIZE);
    const key = hexKey(axial.q, axial.r);
    if (!map.tiles[key]) {
      return { key: null, edge: null };
    }
    const center = axialToPixel(axial.q, axial.r, HEX_SIZE);
    const edge = getNearestEdge(center.x, center.y, world.x, world.y);
    return { key, edge };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const isPanButton = e.button === 1 || e.button === 2 || spaceHeld.current;

    if (isPanButton || (activeTool === 'select' && e.button === 0)) {
      dragState.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camera.x,
        startCamY: camera.y,
        moved: false,
        lastKey: null,
      };
      return;
    }

    if (e.button !== 0) return;

    const hit = hitTest(e.clientX, e.clientY);
    if (!hit.key) return;

    if (activeTool === 'paint') {
      onStrokeStart();
      onPaintAt(hit.key);
      onTileSelect(hit.key);
      dragState.current = {
        mode: 'paint',
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camera.x,
        startCamY: camera.y,
        moved: false,
        lastKey: hit.key,
      };
    } else if (activeTool === 'erase') {
      onStrokeStart();
      onEraseAt(hit.key);
      onTileSelect(hit.key);
      dragState.current = {
        mode: 'erase',
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camera.x,
        startCamY: camera.y,
        moved: false,
        lastKey: hit.key,
      };
    } else if (activeTool === 'eyedropper') {
      onEyedropAt(hit.key);
      onTileSelect(hit.key);
    } else if (activeTool === 'river' && hit.edge !== null) {
      onStrokeStart();
      onToggleRiverEdge(hit.key, hit.edge);
      onTileSelect(hit.key);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragState.current;
    if (ds.mode === 'pan') {
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (Math.hypot(dx, dy) > 4) {
        ds.moved = true;
      }
      onCameraChange({
        ...camera,
        x: ds.startCamX - dx / camera.zoom,
        y: ds.startCamY - dy / camera.zoom,
      });
      return;
    }

    const hit = hitTest(e.clientX, e.clientY);
    onHoverChange(hit.key, hit.edge);

    if (hit.key && hit.key !== ds.lastKey) {
      if (ds.mode === 'paint') {
        onPaintAt(hit.key);
        ds.lastKey = hit.key;
      } else if (ds.mode === 'erase') {
        onEraseAt(hit.key);
        ds.lastKey = hit.key;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragState.current;
    if (ds.mode === 'pan' && !ds.moved && activeTool === 'select' && e.button === 0) {
      const hit = hitTest(e.clientX, e.clientY);
      if (hit.key) {
        onTileSelect(hit.key);
      }
    }
    dragState.current.mode = 'none';
    dragState.current.lastKey = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.min(2.6, Math.max(0.28, camera.zoom * factor));

    // Zoom toward cursor
    const worldBeforeX = (sx - rect.width / 2) / camera.zoom + camera.x;
    const worldBeforeY = (sy - rect.height / 2) / camera.zoom + camera.y;
    const nextCamX = worldBeforeX - (sx - rect.width / 2) / nextZoom;
    const nextCamY = worldBeforeY - (sy - rect.height / 2) / nextZoom;

    onCameraChange({ x: nextCamX, y: nextCamY, zoom: nextZoom });
  };

  const cursor =
    dragState.current.mode === 'pan'
      ? 'grabbing'
      : activeTool === 'select'
        ? 'grab'
        : activeTool === 'eyedropper'
          ? 'crosshair'
          : 'pointer';

  return (
    <div ref={wrapRef} className="canvas-wrap">
      <canvas
        ref={canvasRef}
        style={{ cursor }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          onHoverChange(null, null);
          dragState.current.mode = 'none';
        }}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div
        className="canvas-help-wrap"
        onMouseEnter={() => setHelpHovered(true)}
        onMouseLeave={() => setHelpHovered(false)}
      >
        <button
          className={`canvas-help-btn ${helpPinned ? 'active' : ''}`}
          aria-label="Toggle keyboard shortcuts"
          title="Map controls & keyboard shortcuts"
          onClick={() => setHelpPinned((v) => !v)}
        >
          ?
        </button>
        {showHelp && (
          <div className="canvas-help-popover">
            <kbd>Drag</kbd><span>Pan (or Right/Space + Drag)</span>
            <kbd>Scroll</kbd><span>Zoom in / out</span>
            <kbd>V</kbd><span>Select tool</span>
            <kbd>B</kbd><span>Paint brush</span>
            <kbd>R</kbd><span>River edge brush</span>
            <kbd>I</kbd><span>Eyedropper pick</span>
            <kbd>E</kbd><span>Erase layer</span>
            <kbd>F</kbd><span>Recenter camera</span>
            <kbd>Ctrl+Z</kbd><span>Undo / Ctrl+Y Redo</span>
          </div>
        )}
      </div>
      {mapMode !== 'terrain' && (
        <div className="map-legend">
          {mapMode === 'diplomatic' ? (
            <>
              <span><i style={{ background: '#e2b646' }} /> Your Realm</span>
              <span><i style={{ background: '#3ec781' }} /> Ally</span>
              <span><i style={{ background: '#e0584e' }} /> Claim / Pact / Grudge</span>
              <span><i style={{ background: '#5e6d80' }} /> Neutral</span>
            </>
          ) : mapMode === 'government' ? (
            <>
              <span><i style={{ background: '#c44536' }} /> Feudal</span>
              <span><i style={{ background: '#2b9c7e' }} /> Republic</span>
              <span><i style={{ background: '#4e6e8e' }} /> Tribal</span>
              <span><i style={{ background: '#7a4b9e' }} /> Theocracy</span>
            </>
          ) : mapMode === 'yield' ? (
            <>
              <span><i style={{ background: '#44566e' }} /> Low (&lt;5)</span>
              <span><i style={{ background: '#d0803e' }} /> Fair (5–7)</span>
              <span><i style={{ background: '#e2bc44' }} /> Rich (8–11)</span>
              <span><i style={{ background: '#38d384' }} /> Prime (12+)</span>
            </>
          ) : (
            <>
              <span><i style={{ background: '#4e6074' }} /> Calm (&lt;15)</span>
              <span><i style={{ background: '#e2bc48' }} /> Wary (15–34)</span>
              <span><i style={{ background: '#e87632' }} /> Threat (35–49)</span>
              <span><i style={{ background: '#dc3830' }} /> Critical (50+)</span>
              <span><i style={{ background: '#73c6f0' }} /> Coalition vs You</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
