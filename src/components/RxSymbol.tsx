type RxSymbolProps = {
  size?: number;
  color?: string;
  className?: string;
};

/**
 * Vector calligraphic Rx symbol so Android/Windows/Web/PDF render identically
 * without relying on system fonts carrying Unicode U+211E (℞).
 */
export function RxSymbol({ size = 34, color = "currentColor", className }: RxSymbolProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ display: "inline-block", flexShrink: 0 }}
    >
      {/* Classical serif vertical stem + top flag */}
      <path
        d="M9 9.5H20.5C26.4 9.5 30.2 12.6 30.2 17.3C30.2 21.8 26.8 24.7 21.3 25.3L37.5 41"
        stroke={color}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12.2 9.5V34.5" stroke={color} strokeWidth="3.8" strokeLinecap="round" />
      {/* Serif base & top terminals */}
      <path d="M7.5 9.5H14.5M8 34.5H16.5" stroke={color} strokeWidth="3" strokeLinecap="round" />
      {/* Sweeping diagonal cross-stroke of Rx */}
      <path
        d="M23.5 38.5C27.4 33.4 31.8 28.4 38.5 23.2"
        stroke={color}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M35.8 39.2L39.6 42.2" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
