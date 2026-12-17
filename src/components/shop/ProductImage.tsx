import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

/** Imagem de produto ou categoria. Sem foto, usa a estampa da marca em vez de um quadro quebrado. */
export function ProductImage({
  src,
  alt,
  className,
  eager,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  if (!src)
    return (
      <span
        className={cn("ago-pattern grid h-full w-full place-items-center", className)}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
      >
        <Package className="h-1/4 max-h-12 w-1/4 max-w-12 text-cream/80" aria-hidden />
      </span>
    );
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
