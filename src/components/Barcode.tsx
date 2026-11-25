import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

type Props = {
  value: string;
  displayValue?: boolean;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
};

export function Barcode({
  value,
  displayValue = false,
  height = 36,
  width = 1.4,
  fontSize = 10,
  className,
}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: "CODE128",
        displayValue,
        height,
        width,
        fontSize,
        margin: 0,
        background: "#ffffff",
        lineColor: "#000000",
      });
      // Force explicit black fill on bars so print engines never drop them.
      const svg = ref.current;
      svg.setAttribute("fill", "#000000");
      svg.querySelectorAll("rect, path").forEach((el) => {
        const node = el as SVGElement;
        if (node.tagName.toLowerCase() === "rect" && node.getAttribute("fill") === "#ffffff")
          return;
        node.setAttribute("fill", "#000000");
      });
    } catch {
      // ignore invalid payloads
    }
  }, [value, displayValue, height, width, fontSize]);
  return (
    <svg
      ref={ref}
      className={className}
      style={{
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
        display: "block",
        color: "#000",
      }}
    />
  );
}
