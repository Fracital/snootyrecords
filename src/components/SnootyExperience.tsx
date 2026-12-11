"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SnootyProvider } from "@/context/SnootyContext";
import { SnootyHUD } from "@/components/hud/SnootyHUD";

const SnootyCanvas = dynamic(
  () => import("@/components/scene/SnootyCanvas").then((mod) => mod.SnootyCanvas),
  { ssr: false }
);

export function SnootyExperience() {
  const [sceneReady, setSceneReady] = useState(false);
  const [hideHudForCapture, setHideHudForCapture] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("backdrop=1")) {
      setHideHudForCapture(true);
    }
  }, []);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  return (
    <SnootyProvider>
      <div className="relative h-screen w-screen overflow-hidden bg-[#080707]">
        {/* Live 3D WebGL2 Canvas (mounts client-side behind the static 3D world preview) */}
        <SnootyCanvas onReady={handleSceneReady} />

        {/* Instant SSR static view of the 3D world so visitors immediately see the exact 3D scene
            while WebGL2 downloads, compiles shaders, and paints its first frames */}
        <div
          aria-hidden={sceneReady}
          className={`pointer-events-none fixed inset-0 z-[5] transition-opacity duration-700 ease-out ${
            sceneReady ? "opacity-0" : "opacity-100"
          }`}
        >
          <img
            src="/artwork/scene-backdrop.jpg"
            alt=""
            decoding="async"
            fetchPriority="high"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-24 flex justify-center">
            <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-black/60 px-4 py-1.5 font-mono-quiet text-[10px] tracking-[0.22em] uppercase text-[#DFD5CD] backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D4B7AE] animate-pulse" />
              <span>LOADING 3D HIGHWAY</span>
            </div>
          </div>
        </div>

        {!hideHudForCapture && <SnootyHUD />}
      </div>
    </SnootyProvider>
  );
}
