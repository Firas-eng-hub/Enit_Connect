import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { STAGES, type StudentApplication } from '@/entities/application';
import { formatShortDay, formatTime } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { CURVE, buildBoard, type BoardLine } from '../model/board';
import './board.css';

interface BoardChartProps {
  applications: StudentApplication[];
  now: number;
  days: number | null;
  activeId?: string | null;
  onSelect?: (id: string) => void;
  /** Draw the lines as an example: dashed, unnamed, not clickable. */
  example?: boolean;
}

/** Width of an element, kept up to date. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.round(element.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function LineEnd({ line, active, rtl }: { line: BoardLine; active: boolean; rtl: boolean }) {
  const { x, y } = line.end;
  if (line.state === 'closed') {
    return <path className="trk-buffer" d={`M${x} ${y - 6}V${y + 6}`} />;
  }
  if (line.state === 'offer') {
    return (
      <>
        <circle className="trk-halo" cx={x} cy={y} r={13} />
        <circle cx={x} cy={y} r={8} fill="rgb(var(--gold))" />
        <path
          d={`M${x - 3.4} ${y + 0.2}l2.5 2.5 4.6-5`}
          transform={rtl ? `translate(${2 * x}) scale(-1 1)` : undefined}
          fill="none"
          stroke="#0d2136"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    );
  }
  return (
    <>
      {active && <circle className="trk-halo" cx={x} cy={y} r={11} />}
      <circle className={cn('trk-here', active && 'is-active')} cx={x} cy={y} r={5} />
    </>
  );
}

function Stops({ line, className }: { line: BoardLine; className?: string }) {
  return line.stops.map((stop, i) => (
    <circle key={i} className={cn('trk-stop', className)} cx={i === 0 ? stop.x : stop.x + CURVE} cy={stop.y} r={3.5} />
  ));
}

export function BoardChart({ applications, now, days, activeId, onSelect, example }: BoardChartProps) {
  const { t, i18n } = useTranslation();
  const { ref, width } = useWidth();
  const [hoverId, setHoverId] = useState<string | null>(null);
  const rtl = i18n.dir() === 'rtl';
  const board = useMemo(
    () => (width > 0 ? buildBoard(applications, { width, now, days }) : null),
    [applications, width, now, days]
  );
  const compact = width < 640;
  const layer = {
    width: board?.width,
    height: board?.height,
    style: rtl ? { transform: 'scaleX(-1)' } : undefined,
    'aria-hidden': true,
  };
  const focusId = example ? null : hoverId;

  const activeLine = example ? null : board?.lines.find((line) => line.application.id === activeId);
  const names = board?.lines.filter((line) => line.label || line.application.id === (hoverId ?? activeId)) ?? [];

  return (
    <div ref={ref} className="relative" dir={rtl ? 'rtl' : 'ltr'}>
      {!board ? (
        <div className="h-80" aria-hidden="true" />
      ) : (
        <div
          role="group"
          aria-label={t('applications.board.label')}
          className={cn('trk-opening relative', focusId && 'trk-has-focus')}
          style={
            {
              height: board.height,
              '--trk-start': `${board.plotLeft}px`,
              '--trk-today': `${board.todayX}px`,
            } as CSSProperties
          }
        >
          <svg {...layer} className="absolute inset-0">
            {board.stations.map((station) => (
              <path
                key={station.stage}
                className="trk-rail"
                d={`M${compact ? 0 : 20} ${station.top + station.height + 0.5}H${board.width}`}
              />
            ))}
            {board.ticks.map((tick) => (
              <path key={tick.at} className="trk-tick" d={`M${tick.x} 0V${board.height - 30}`} />
            ))}
          </svg>

          {/* A layer of its own, so that the opening can uncover it from the start to today. */}
          <svg {...layer} className="trk-drawn absolute inset-0">
            {board.lines.map((line) => {
              const { id } = line.application;
              return (
                <g key={id} className={cn('trk-group', id === focusId && 'is-focus')}>
                  <path
                    className={cn('trk-line', `trk-line--${line.state}`)}
                    d={line.path}
                    strokeDasharray={example ? '3 7' : undefined}
                  />
                  <Stops line={line} className={line.state === 'closed' ? 'trk-stop--closed' : undefined} />
                </g>
              );
            })}
            {activeLine && (
              <g key={activeId} className={cn('trk-group', activeId === focusId && 'is-focus')}>
                <path className="trk-active" pathLength={1} d={activeLine.path} />
                <Stops line={activeLine} className="trk-stop--active" />
              </g>
            )}
          </svg>

          <svg {...layer} className="absolute inset-0">
            <path className="trk-now" d={`M${board.todayX} 0V${board.height - 26}`} />

            {!example &&
              board.lines.map((line, order) => {
                const { id } = line.application;
                return (
                  <g
                    key={id}
                    className={cn('trk-group trk-late', id === focusId && 'is-focus')}
                    style={{ '--trk-order': order } as CSSProperties}
                  >
                    {line.futurePath && <path className="trk-future" d={line.futurePath} />}
                    {line.marks.map((mark) => (
                      <rect
                        key={mark.at}
                        className={cn('trk-mark', mark.kind === 'agreed' && 'trk-mark--agreed')}
                        x={mark.x - 4.5}
                        y={line.end.y - 4.5}
                        width={9}
                        height={9}
                        transform={`rotate(45 ${mark.x} ${line.end.y})`}
                      />
                    ))}
                    <LineEnd line={line} active={id === activeId} rtl={rtl} />
                    <path
                      className="trk-hit"
                      d={line.path}
                      onClick={() => onSelect?.(id)}
                      onPointerEnter={(event) => event.pointerType === 'mouse' && setHoverId(id)}
                      onPointerLeave={() => setHoverId(null)}
                    />
                  </g>
                );
              })}
          </svg>

          {board.stations.map((station) => (
            <p
              key={station.stage}
              className={cn(
                'pointer-events-none absolute text-[#9FB4CA]',
                compact ? 'start-2.5 rounded-sm bg-[#0d2136] px-1 text-xs' : 'start-5 text-sm'
              )}
              style={{ top: compact ? station.top + 7 : station.top + station.height - 28 }}
            >
              {t(`applications.stages.${STAGES[station.stage]}`)}
            </p>
          ))}

          {board.ticks.map((tick) => (
            <p
              key={tick.at}
              className="pointer-events-none absolute bottom-2 -translate-x-1/2 whitespace-nowrap text-xs text-[#9FB4CA] rtl:translate-x-1/2"
              style={{ insetInlineStart: tick.x }}
            >
              {formatShortDay(tick.at)}
            </p>
          ))}
          <p
            className="pointer-events-none absolute bottom-2 -translate-x-1/2 whitespace-nowrap text-xs font-medium text-gold-300 rtl:translate-x-1/2"
            style={{ insetInlineStart: board.todayX }}
          >
            {t('applications.board.today')}
          </p>

          {!example &&
            names.map((line, order) => {
              const { id, company, offer } = line.application;
              const at = line.label ?? { x: line.end.x + 12, y: line.end.y };
              const agreed = line.marks.find((mark) => mark.kind === 'agreed');
              const isActive = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect?.(id)}
                  onPointerEnter={(event) => event.pointerType === 'mouse' && setHoverId(id)}
                  onPointerLeave={() => setHoverId(null)}
                  onFocus={(event) => event.currentTarget.matches(':focus-visible') && setHoverId(id)}
                  onBlur={() => setHoverId(null)}
                  aria-current={isActive || undefined}
                  className={cn(
                    'trk-label trk-late absolute flex h-6 -translate-y-1/2 items-center gap-2 rounded text-start text-sm',
                    isActive ? 'is-active font-semibold' : 'font-medium',
                    id === focusId && 'is-focus',
                    !line.label && 'bg-[#0d2136] px-1.5'
                  )}
                  style={
                    { insetInlineStart: at.x, top: at.y, maxWidth: board.width - at.x - 10, '--trk-order': order } as CSSProperties
                  }
                >
                  <span className="truncate">{company?.name ?? offer.title}</span>
                  {!compact && agreed && (
                    <span className="shrink-0 text-xs font-normal text-gold-300">
                      {formatShortDay(agreed.at)}, {formatTime(agreed.at)}
                    </span>
                  )}
                  <span className="sr-only">
                    {offer.title}, {t(`applications.stages.${line.application.status}`)}
                  </span>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
