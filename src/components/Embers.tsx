import type { CSSProperties } from "react";

/** Étincelles qui montent, ou sable poussé par le vent, devant une photo. Purement décoratif (CSS). */
export function Embers({ kind = "embers", count = 16 }: { kind?: "embers" | "sand"; count?: number }) {
  return (
    <div className={`dust dust-${kind}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        // Suite fixe : même décor à chaque rendu.
        const r = (n: number) => ((Math.sin((i + 1) * 12.9898 * n) * 43758.5453) % 1 + 1) % 1;
        return <i key={i} style={{ "--x": `${r(1) * 100}%`, "--y": `${r(4) * 90}%`, "--s": `${2 + r(2) * 3}px`, "--d": `${7 + r(3) * 8}s`, "--w": `${-r(5) * 15}s` } as CSSProperties} />;
      })}
    </div>
  );
}
