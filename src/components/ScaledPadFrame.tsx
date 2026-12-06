import { useEffect, useRef, useState, type ReactNode } from "react";

const A4_PX_WIDTH = 794; // 210mm at 96dpi

type Props = {
  children: ReactNode;
  className?: string;
  /** Maximum scale factor when container is wider than an A4 sheet. */
  maxScale?: number;
  /** When false, renders full 210mm width inside a horizontal scroller. */
  fitWidth?: boolean;
};

/**
 * Scales the A4 prescription sheet cleanly inside narrow phone viewports and editor
 * side panes while reserving exact scaled height (no blank space below).
 */
export function ScaledPadFrame({ children, className = "", maxScale = 1, fitWidth = true }: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(fitWidth ? 0.5 : 1);
  const [naturalHeight, setNaturalHeight] = useState(1123);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const measure = () => {
      if (fitWidth) {
        const w = outer.clientWidth;
        if (w > 0) setScale(Math.min(maxScale, w / A4_PX_WIDTH));
      } else {
        setScale(1);
      }
      const h = inner.offsetHeight;
      if (h > 0) setNaturalHeight(h);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [fitWidth, maxScale]);

  if (!fitWidth) {
    return (
      <div className={`overflow-auto rounded-lg border bg-muted/40 p-2 ${className}`}>
        <div className="mx-auto" style={{ width: "210mm" }}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div ref={outerRef} className={`w-full overflow-hidden ${className}`}>
      <div
        className="mx-auto relative"
        style={{
          width: `${Math.round(A4_PX_WIDTH * scale)}px`,
          height: `${Math.ceil(naturalHeight * scale)}px`,
        }}
      >
        <div
          ref={innerRef}
          style={{
            width: `${A4_PX_WIDTH}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
