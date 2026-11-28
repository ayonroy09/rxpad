import { useEffect, useState, type ImgHTMLAttributes } from "react";

import { brandSrc } from "@/lib/branding-assets";

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  /**
   * Shown instead of `src` when the image fails to load — the bundled copy of
   * the artwork. A remote logo that is unreachable (offline device, stale URL)
   * must never leave a broken-image icon on the prescription.
   */
  fallback: string;
};

export function BrandImage({ src, fallback, onError, ...rest }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <img
      {...rest}
      src={brandSrc(src, failed, fallback)}
      onError={(event) => {
        setFailed(true);
        onError?.(event);
      }}
    />
  );
}
