import {
  ArrowLeft,
  AlertTriangle,
  CarFront,
  ClipboardList,
  Coffee,
  Cpu,
  Flame,
  Gift,
  HelpCircle,
  Lock,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Train,
  Zap,
} from 'lucide-react';
import type { GroupDef, MapDefinition, OwnedTile, PlayerState, Tile } from '../engine/types';
import { KMIT_MAP_ID } from '../kmit/kmitTheme';
import { getPropertyVisual } from '../mapThemes';
import type { BoardSide } from './board2dMath';

interface BoardTile2DProps {
  tile: Tile;
  map: MapDefinition;
  salary: number;
  owned?: OwnedTile;
  owner?: PlayerState;
  group?: GroupDef;
  side: BoardSide;
  isCorner: boolean;
  row: number;
  col: number;
  isActiveLanding: boolean;
  isFrozen: boolean;
  onSelect: (index: number) => void;
  onHover: (index: number | null) => void;
}

function HouseIcons({ level }: { level: number }) {
  if (level <= 0) return null;
  if (level === 5) {
    return (
      <span
        className="inline-flex h-[1.45cqw] min-h-[10px] w-[2cqw] min-w-[13px] items-center justify-center rounded-[2px] bg-rose-600 text-[0.95cqw] font-black text-white ring-1 ring-white/90 shadow-xs"
        title="Hotel"
      >
        H
      </span>
    );
  }
  return (
    <span className="flex items-center gap-[0.25cqw]" title={`${level} House(s)`}>
      {Array.from({ length: level }, (_, i) => (
        <span
          key={i}
          className="h-[1.05cqw] w-[1.05cqw] min-h-[6px] min-w-[6px] rounded-[2px] bg-emerald-600 ring-1 ring-white/90 shadow-xs"
        />
      ))}
    </span>
  );
}

export function BoardTile2D({
  tile,
  map,
  salary,
  owned,
  owner,
  group,
  side,
  isCorner,
  row,
  col,
  isActiveLanding,
  isFrozen,
  onSelect,
  onHover,
}: BoardTile2DProps) {
  const isMortgaged = Boolean(owned?.mortgaged);
  const clickable = tile.kind === 'property' || tile.kind === 'transport' || tile.kind === 'utility';
  const hasPhoto = clickable;
  const visual = hasPhoto ? getPropertyVisual(map.id, tile) : null;
  const { layoutConfig } = map;
  const bandPct = layoutConfig.colorBandPct;

  const baseBg = isMortgaged
    ? '#E7E5E0'
    : tile.kind === 'start'
      ? '#ECFDF5'
      : tile.kind === 'jail'
        ? '#FFFBEB'
        : tile.kind === 'freeParking'
          ? '#F0F9FF'
          : tile.kind === 'goToJail'
            ? '#FFF1F2'
            : layoutConfig.boardTheme.tileBg;

  const hasColorBand = !isCorner && tile.kind === 'property' && Boolean(group);
  const isRotatedSide = !isCorner && (side === 1 || side === 3);
  const isTopEdge = !isCorner && side === 2;
  const sideRatio = Math.max(1, layoutConfig.cornerRatio / Math.max(0.5, layoutConfig.edgeTileRatio));

  // Inner edge color bar faces board center; outer edge carries price tag cleanly.
  // Top row (side === 2) reverses stack so Center->Outer order moves strictly upward.
  const outerFlexClass = isTopEdge ? 'flex-col-reverse' : 'flex-col';
  const bandBorderClass = isTopEdge ? 'border-t' : 'border-b';
  const dividerClass = isTopEdge ? 'border-t' : 'border-b';
  const priceDividerClass = isTopEdge ? 'border-b' : 'border-t';

  // Compute safe scaling for both long single words and long multi-word names so names stay bold without clipping
  const words = tile.name.split(/\s+/);
  const maxWordLen = Math.max(...words.map((w) => w.length));
  const longWordFactor =
    !isCorner && maxWordLen >= 13
      ? 0.7
      : !isCorner && maxWordLen >= 10
        ? 0.8
        : !isCorner && maxWordLen >= 8
          ? 0.88
          : 1;
  const totalLenFactor =
    !isCorner && tile.name.length >= 24
      ? 0.78
      : !isCorner && tile.name.length >= 18
        ? 0.86
        : 1;
  const fontFactor = Math.min(longWordFactor, totalLenFactor);

  const interiorCard = !isCorner ? (
    <div
      style={
        isRotatedSide
          ? {
              width: `${(100 / sideRatio).toFixed(4)}%`,
              height: `${(sideRatio * 100).toFixed(4)}%`,
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: `translate(-50%, -50%) rotate(${side === 1 ? 90 : -90}deg)`,
            }
          : undefined
      }
      className={`flex ${outerFlexClass} ${isRotatedSide ? '' : 'h-full w-full'} items-stretch overflow-hidden`}
    >
      {/* Clear Owner Color Strip strictly on very outer edge of owned purchasable tiles */}
      {owner && (
        <span
          data-testid={`tile-owner-bar-${tile.index}`}
          style={{ backgroundColor: owner.color }}
          className={`pointer-events-none absolute inset-x-0 z-20 h-[3px] ${
            isTopEdge ? 'top-0' : 'bottom-0'
          }`}
          title={`Owned by ${owner.name}`}
        />
      )}

      {/* 1. Property color group strip facing board center */}
      {hasColorBand && group && (
        <div
          className={`relative z-10 flex shrink-0 items-center justify-center ${bandBorderClass}`}
          style={{
            height: `${Math.min(15, bandPct)}%`,
            width: '100%',
            backgroundColor: group.color,
            borderColor: layoutConfig.boardTheme.borderColor,
          }}
        >
          {owned && owned.level > 0 && <HouseIcons level={owned.level} />}
        </div>
      )}

      {/* 2. Dedicated Solid Name Strip — NO image behind text, boldest legible font */}
      <div
        style={{
          backgroundColor: baseBg,
          borderColor: layoutConfig.boardTheme.borderColor,
        }}
        className={`relative z-10 flex shrink-0 items-center justify-center px-[3.5%] py-[2.2%] ${
          visual ? dividerClass : 'pt-[5%]'
        }`}
      >
        <span
          style={{
            fontSize: `calc(var(--tile-font-scale, 1) * ${1.22 * fontFactor}cqw)`,
            wordBreak: 'normal',
            overflowWrap: 'normal',
            hyphens: 'none',
            WebkitLineClamp: layoutConfig.maxLabelLines,
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
          }}
          className="w-full overflow-hidden text-center font-black tracking-tight text-black leading-[1.04]"
          title={tile.name}
        >
          {tile.name}
        </span>
      </div>

      {/* 3. Dedicated Unobstructed Image / Icon Container */}
      <div className="relative flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden">
        {visual ? (
          <img
            src={visual.imagePath}
            alt={tile.name}
            loading="eager"
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.src !== visual.fallbackPath) {
                e.currentTarget.src = visual.fallbackPath;
              }
            }}
            style={{ objectPosition: visual.objectPosition ?? 'center' }}
            className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
              isMortgaged ? 'opacity-40 grayscale' : 'opacity-100'
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-[4%]">
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_space:notice_board') && (
              <ClipboardList className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-violet-600 shrink-0" />
            )}
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_space:campus_chaos') && (
              <Flame className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-rose-600 shrink-0" />
            )}
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_space:surprise_internal') && (
              <AlertTriangle className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-rose-600 shrink-0" />
            )}
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_space:lucky_escape') && (
              <ShieldCheck className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-emerald-600 shrink-0" />
            )}
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_space:lab_trouble') && (
              <Cpu className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-amber-600 shrink-0" />
            )}
            {map.id === KMIT_MAP_ID &&
              (tile.flags?.includes('kmit_space:attendance_shortage') ||
                tile.flags?.includes('kmit_space:admin_office') ||
                tile.flags?.includes('kmit_space:assignment_deadline')) && (
                <Sparkles className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-violet-600 shrink-0" />
              )}
            {map.id === KMIT_MAP_ID && tile.flags?.includes('kmit_canteen') && (
              <Coffee className="h-[1.7cqw] w-[1.7cqw] min-h-[10px] min-w-[10px] text-amber-700 shrink-0" />
            )}
            {map.id !== KMIT_MAP_ID && tile.kind === 'card' && tile.deck === 'chance' && (
              <HelpCircle className="h-[2.1cqw] w-[2.1cqw] min-h-[13px] min-w-[13px] text-amber-600 shrink-0" />
            )}
            {map.id !== KMIT_MAP_ID && tile.kind === 'card' && tile.deck === 'chest' && (
              <Gift className="h-[2.1cqw] w-[2.1cqw] min-h-[13px] min-w-[13px] text-sky-600 shrink-0" />
            )}
            {map.id !== KMIT_MAP_ID && tile.kind === 'tax' && (
              <Receipt className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-rose-600 shrink-0" />
            )}
            {map.id !== KMIT_MAP_ID && tile.kind === 'hack' && (
              <Cpu className="h-[2cqw] w-[2cqw] min-h-[12px] min-w-[12px] text-fuchsia-600 shrink-0" />
            )}
          </div>
        )}
      </div>

      {/* 4. Dedicated Outer-Edge Price / Tax Strip — cleanly separated below image */}
      {(tile.price !== undefined || tile.amount !== undefined || isMortgaged || owner) && (
        <div
          style={{
            backgroundColor: baseBg,
            borderColor: layoutConfig.boardTheme.borderColor,
          }}
          className={`relative z-10 flex w-full shrink-0 items-center justify-center gap-1 px-1 py-[2.2%] leading-none ${
            visual ? priceDividerClass : 'pb-[4%]'
          } ${owner ? (isTopEdge ? 'pt-[4%]' : 'pb-[4%]') : ''}`}
        >
          {owner && (
            <span
              className="h-[1.0cqw] w-[1.0cqw] min-h-[6px] min-w-[6px] rounded-full ring-1 ring-black/25 shrink-0"
              style={{ backgroundColor: owner.color }}
              title={`Owned by ${owner.name}`}
            />
          )}
          {tile.kind === 'transport' && (
            <Train className="h-[1.15cqw] w-[1.15cqw] min-h-[8px] min-w-[8px] text-stone-700 shrink-0" />
          )}
          {tile.kind === 'utility' && (
            <Zap className="h-[1.15cqw] w-[1.15cqw] min-h-[8px] min-w-[8px] text-amber-600 shrink-0" />
          )}
          {isMortgaged ? (
            <span
              style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 0.95cqw)' }}
              className="rounded bg-rose-100 px-1 font-extrabold text-rose-700"
            >
              MTG
            </span>
          ) : tile.price !== undefined ? (
            <span
              style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.12cqw)' }}
              className="font-extrabold text-stone-950 tabular-nums"
            >
              {map.currency}
              {tile.price}
            </span>
          ) : tile.amount !== undefined ? (
            <span
              style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.1cqw)' }}
              className="font-extrabold text-rose-700 tabular-nums"
            >
              -{map.currency}
              {tile.amount}
            </span>
          ) : null}
        </div>
      )}
    </div>
  ) : null;

  return (
    <button
      type="button"
      data-testid={`board-tile-${tile.index}`}
      data-owner-id={owner?.id ?? ''}
      data-owner-color={owner?.color ?? ''}
      style={{
        gridRow: row,
        gridColumn: col,
        backgroundColor: baseBg,
        borderColor: owner ? owner.color : layoutConfig.boardTheme.borderColor,
        boxShadow: owner ? `inset 0 0 0 2px ${owner.color}` : undefined,
      }}
      onClick={() => clickable && onSelect(tile.index)}
      onMouseEnter={() => onHover(tile.index)}
      onMouseLeave={() => onHover(null)}
      className={`group relative flex items-stretch overflow-hidden border text-center transition-colors ${
        clickable ? 'cursor-pointer hover:brightness-[1.02]' : 'cursor-default'
      } ${isActiveLanding ? 'ring-2 ring-inset ring-amber-500 z-[2]' : ''} ${
        isFrozen ? 'ring-2 ring-inset ring-fuchsia-500/70' : ''
      }`}
    >
      {/* Corner Tile Layouts */}
      {isCorner ? (
        <div className="relative flex h-full w-full flex-col items-center justify-center p-[6%]">
          {tile.kind === 'start' && (
            <>
              <span
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.9cqw)' }}
                className="font-black uppercase tracking-tight text-emerald-700 leading-none"
              >
                GO
              </span>
              <span
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.05cqw)' }}
                className="mt-0.5 font-semibold text-stone-700 leading-tight line-clamp-1"
              >
                {tile.name}
              </span>
              <div
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.0cqw)' }}
                className="mt-1 flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800"
              >
                <ArrowLeft className="h-[1.2cqw] w-[1.2cqw] min-h-[9px] min-w-[9px]" />
                <span>+{map.currency}{salary}</span>
              </div>
            </>
          )}

          {tile.kind === 'jail' && (
            <div className="relative flex h-full w-full flex-col items-start justify-end p-[4%]">
              <div className="absolute top-0 right-0 flex h-[64%] w-[64%] flex-col items-center justify-center rounded-bl-md border-b border-l border-amber-400/80 bg-amber-100/95 p-0.5">
                <Lock className="h-[1.8cqw] w-[1.8cqw] min-h-[11px] min-w-[11px] text-amber-800" />
                <span
                  style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.05cqw)' }}
                  className="mt-0.5 font-extrabold uppercase text-amber-950 leading-none"
                >
                  Jail
                </span>
              </div>
              <span
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 0.9cqw)' }}
                className="font-bold uppercase tracking-tight text-stone-700 leading-none"
              >
                Just Visiting
              </span>
            </div>
          )}

          {tile.kind === 'freeParking' && (
            <>
              <CarFront className="h-[2.1cqw] w-[2.1cqw] min-h-[14px] min-w-[14px] text-sky-600" />
              <span
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.1cqw)' }}
                className="mt-0.5 font-extrabold uppercase text-sky-950 leading-tight line-clamp-2"
              >
                {tile.name}
              </span>
            </>
          )}

          {tile.kind === 'goToJail' && (
            <>
              <ShieldAlert className="h-[2.1cqw] w-[2.1cqw] min-h-[14px] min-w-[14px] text-rose-600" />
              <span
                style={{ fontSize: 'calc(var(--tile-font-scale, 1) * 1.1cqw)' }}
                className="mt-0.5 font-extrabold uppercase text-rose-950 leading-tight line-clamp-2"
              >
                {tile.name}
              </span>
            </>
          )}
        </div>
      ) : (
        interiorCard
      )}
    </button>
  );
}
