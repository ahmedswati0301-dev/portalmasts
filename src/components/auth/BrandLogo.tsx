import { useState } from "react";
import { FileText } from "lucide-react";

export function BrandLogo({ className = "" }: { className?: string }) {
  const [hasImageError, setHasImageError] = useState(false);

  return (
    <div
      className={`flex h-[68px] w-[270px] items-center justify-center overflow-hidden rounded-xl bg-white px-3 py-2 shadow-[0_8px_24px_rgba(4,14,39,0.16)] ${className}`}
    >
      {hasImageError ? (
        <div className="flex items-center gap-3 text-[#142D70]">
          <span className="grid size-11 place-items-center rounded-lg bg-[#142D70] text-[#FFA51F]">
            <FileText className="size-6" aria-hidden="true" />
          </span>
          <span className="font-display text-left text-sm font-bold leading-4 tracking-wide">
            DOCUMENT
            <br />
            <span className="text-[#FFA51F]">STUDIO</span>
          </span>
        </div>
      ) : (
        <img
          src="/brand/logo.png"
          alt="Muhammad Arif Shafi Technical Services L.L.C."
          className="max-h-full w-full object-contain"
          onError={() => setHasImageError(true)}
        />
      )}
    </div>
  );
}
