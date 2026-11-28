import { useEffect, useRef } from 'react';
import { getBoardDimensions, tileTransform } from '../engine/boardMath';
import type { MapDefinition } from '../engine/types';

interface MapPreviewCanvasProps {
  map: MapDefinition;
  size?: number;
}

/**
 * Mini top-down 2D canvas preview of each map drawn procedurally.
 */
export function MapPreviewCanvas({ map, size = 96 }: MapPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bgByMap: Record<string, string> = {
      metros: '#ECEAE3',
      india: '#F4EDE4',
      neotokyo: '#E5ECF3',
      island: '#E6F2F5',
      'kmitians-only': '#EBE5F4',
      'ipl-cricket-universe': '#E6EFEA',
    };
    const centerByMap: Record<string, string> = {
      metros: '#F7F5EF',
      india: '#FAF6F0',
      neotokyo: '#F1F5F9',
      island: '#F0F9FF',
      'kmitians-only': '#F5F0FC',
      'ipl-cricket-universe': '#F0F9F4',
    };

    ctx.fillStyle = bgByMap[map.id] ?? '#ECEAE3';
    ctx.fillRect(0, 0, size, size);

    const dim = getBoardDimensions(map);
    const pad = 7;
    const scale = (size - pad * 2) / dim.outerSize;
    const cx = size / 2;
    const cy = size / 2;

    const innerPx = dim.innerSize * scale;
    ctx.fillStyle = centerByMap[map.id] ?? '#F7F5EF';
    ctx.fillRect(cx - innerPx / 2, cy - innerPx / 2, innerPx, innerPx);

    const groupColor = new Map(map.groups.map((g) => [g.id, g.color]));

    for (const tile of map.tiles) {
      const tf = tileTransform(tile.index, map);
      const px = cx + tf.x * scale;
      const py = cy + tf.z * scale;
      const rw = (tf.side === 1 || tf.side === 3 ? tf.depth : tf.width) * scale;
      const rh = (tf.side === 1 || tf.side === 3 ? tf.width : tf.depth) * scale;

      let fill = '#D6D3CB';
      if (tile.kind === 'property' && tile.group) {
        fill = groupColor.get(tile.group) ?? '#94A3B8';
      } else if (tile.kind === 'start') fill = '#10B981';
      else if (tile.kind === 'jail') fill = '#F59E0B';
      else if (tile.kind === 'goToJail') fill = '#EF4444';
      else if (tile.kind === 'freeParking') fill = '#0EA5E9';
      else if (tile.kind === 'hack') fill = '#A855F7';
      else if (tile.kind === 'transport') fill = '#78716C';
      else if (tile.kind === 'card') fill = '#FDBA74';
      else if (tile.kind === 'tax') fill = '#F87171';

      ctx.fillStyle = fill;
      ctx.fillRect(px - rw / 2 + 0.5, py - rh / 2 + 0.5, Math.max(2, rw - 1), Math.max(2, rh - 1));
    }

    ctx.fillStyle = '#27272A';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${map.tileCount}`, cx, cy - 5);
    ctx.fillStyle = '#71717A';
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillText(map.currency, cx, cy + 7);
  }, [map, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="rounded-xl border border-stone-200 shrink-0"
      aria-label={`${map.name} top-down board preview`}
    />
  );
}
