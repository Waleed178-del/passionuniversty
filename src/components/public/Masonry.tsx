import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import gsap from 'gsap';
import './Masonry.css';

export interface MasonryItem {
  id: string;
  height: number;
  content: ReactNode;
  href: string;
  onClick?: () => void;
}

interface GridItem extends MasonryItem {
  x: number;
  y: number;
  w: number;
  h: number;
}

function useMedia<T>(queries: string[], values: T[], defaultValue: T): T {
  const get = () => {
    if (typeof window === 'undefined') return defaultValue;
    const index = queries.findIndex((q) => window.matchMedia(q).matches);
    return index === -1 ? defaultValue : (values[index] ?? defaultValue);
  };

  const [value, setValue] = useState<T>(get);

  useEffect(() => {
    const handler = () => setValue(get());
    const mqls = queries.map((q) => window.matchMedia(q));
    mqls.forEach((mql) => mql.addEventListener('change', handler));
    return () => mqls.forEach((mql) => mql.removeEventListener('change', handler));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queries]);

  return value;
}

function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  return [ref, size] as const;
}

interface ColumnBreakpoint {
  query: string;
  columns: number;
}

interface MasonryProps {
  items: MasonryItem[];
  columnsBreakpoints?: ColumnBreakpoint[];
  defaultColumns?: number;
  gap?: number;
  ease?: string;
  duration?: number;
  stagger?: number;
  animateFrom?: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'random';
  scaleOnHover?: boolean;
  hoverScale?: number;
  blurToFocus?: boolean;
  rtl?: boolean;
  className?: string;
  /** Elevate + scale up the hovered card above its masonry neighbors, dimming the rest — an accordion-style focus effect without leaving the packed grid. */
  focusOnHover?: boolean;
}

const DEFAULT_BREAKPOINTS: ColumnBreakpoint[] = [
  { query: '(min-width:1280px)', columns: 4 },
  { query: '(min-width:900px)', columns: 3 },
  { query: '(min-width:600px)', columns: 2 }
];

export default function Masonry({
  items,
  columnsBreakpoints = DEFAULT_BREAKPOINTS,
  defaultColumns = 1,
  gap = 10,
  ease = 'power3.out',
  duration = 0.6,
  stagger = 0.05,
  animateFrom = 'bottom',
  scaleOnHover = true,
  hoverScale = 0.97,
  blurToFocus = true,
  rtl = false,
  className = '',
  focusOnHover = false
}: MasonryProps) {
  const queries = useMemo(() => columnsBreakpoints.map((b) => b.query), [columnsBreakpoints]);
  const values = useMemo(() => columnsBreakpoints.map((b) => b.columns), [columnsBreakpoints]);
  const columns = useMedia(queries, values, defaultColumns);

  const [containerRef, { width }] = useMeasure<HTMLDivElement>();

  const grid = useMemo<GridItem[]>(() => {
    if (!width) return [];

    const colHeights = new Array(columns).fill(0);
    const columnWidth = width / columns;

    return items.map((child) => {
      const col = colHeights.indexOf(Math.min(...colHeights));
      const rawX = columnWidth * col;
      const x = rtl ? width - columnWidth - rawX : rawX;
      const y = colHeights[col];

      colHeights[col] += child.height;

      return { ...child, x, y, w: columnWidth, h: child.height };
    });
  }, [columns, items, width, rtl]);

  const containerHeight = useMemo(
    () => (grid.length ? Math.max(...grid.map((item) => item.y + item.h)) : 0),
    [grid]
  );

  const getInitialPosition = (item: GridItem) => {
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return { x: item.x, y: item.y };

    let direction: string = animateFrom;
    if (direction === 'random') {
      const directions = ['top', 'bottom', 'left', 'right'];
      direction = directions[Math.floor(Math.random() * directions.length)];
    }

    switch (direction) {
      case 'top':
        return { x: item.x, y: -200 };
      case 'bottom':
        return { x: item.x, y: window.innerHeight + 200 };
      case 'left':
        return { x: -200, y: item.y };
      case 'right':
        return { x: window.innerWidth + 200, y: item.y };
      case 'center':
        return {
          x: containerRect.width / 2 - item.w / 2,
          y: containerRect.height / 2 - item.h / 2
        };
      default:
        return { x: item.x, y: item.y + 100 };
    }
  };

  const hasMounted = useRef(false);

  useLayoutEffect(() => {
    if (!grid.length) return;

    grid.forEach((item, index) => {
      const selector = `[data-key="${item.id}"]`;
      const animationProps = {
        x: item.x,
        y: item.y,
        width: item.w,
        height: item.h
      };

      if (!hasMounted.current) {
        const initialPos = getInitialPosition(item);
        const initialState = {
          opacity: 0,
          x: initialPos.x,
          y: initialPos.y,
          width: item.w,
          height: item.h,
          ...(blurToFocus && { filter: 'blur(10px)' })
        };

        gsap.fromTo(selector, initialState as gsap.TweenVars, {
          opacity: 1,
          ...animationProps,
          ...(blurToFocus && { filter: 'blur(0px)' }),
          duration: 0.8,
          ease: 'power3.out',
          delay: index * stagger
        } as gsap.TweenVars);
      } else {
        gsap.to(selector, {
          ...animationProps,
          duration,
          ease,
          overwrite: 'auto'
        });
      }
    });

    hasMounted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, stagger, animateFrom, blurToFocus, duration, ease]);

  const handleMouseEnter = (item: GridItem) => {
    const selector = `[data-key="${item.id}"]`;
    if (scaleOnHover) {
      gsap.to(selector, { scale: hoverScale, duration: 0.35, ease: 'power2.out' });
    }
    if (focusOnHover) {
      gsap.set(selector, { zIndex: 20 });
      gsap.to(`.masonry-item-wrapper:not(${selector})`, {
        opacity: 0.55,
        duration: 0.35,
        ease: 'power2.out'
      });
    }
  };

  const handleMouseLeave = (item: GridItem) => {
    const selector = `[data-key="${item.id}"]`;
    if (scaleOnHover) {
      gsap.to(selector, { scale: 1, duration: 0.35, ease: 'power2.out' });
    }
    if (focusOnHover) {
      gsap.to(`.masonry-item-wrapper:not(${selector})`, {
        opacity: 1,
        duration: 0.35,
        ease: 'power2.out',
        onComplete: () => gsap.set(selector, { zIndex: 1 })
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className={`masonry-list ${className}`.trim()}
      style={{ height: containerHeight || undefined }}
    >
      {grid.map((item) => (
        <a
          key={item.id}
          data-key={item.id}
          className="masonry-item-wrapper group"
          style={{ padding: `${gap / 2}px` }}
          href={item.href}
          onClick={(e) => {
            if (item.onClick) {
              e.preventDefault();
              item.onClick();
            }
          }}
          onMouseEnter={() => handleMouseEnter(item)}
          onMouseLeave={() => handleMouseLeave(item)}
        >
          <div className="masonry-item-content">{item.content}</div>
        </a>
      ))}
    </div>
  );
}
