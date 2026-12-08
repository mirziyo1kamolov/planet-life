import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";

// Three.js touches `document` at construction time, so the whole experience is
// loaded lazily on the client only.
const UniverseExperience = lazy(() => import("@/components/universe/UniverseExperience"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AETHER · Interactive 3D Universe & Earth Explorer" },
      {
        name: "description",
        content:
          "Fly through galaxies, tour the Solar System and explore a photoreal 3D Earth with clouds, auroras, night city lights and instant country fly-to.",
      },
      { property: "og:title", content: "AETHER · Interactive 3D Universe & Earth Explorer" },
      {
        property: "og:description",
        content:
          "A cinematic real-time WebGL journey from deep space to street level on Earth. Built with Three.js and GSAP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function LaunchScreen() {
  return (
    <div className="grid h-screen w-screen place-items-center bg-background">
      <div className="text-center">
        <p className="font-display text-3xl font-black tracking-[0.3em] text-gradient animate-sheen">
          AETHER
        </p>
        <p className="hud-label mt-4">Loading stellar cartography…</p>
      </div>
    </div>
  );
}

function Index() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  return (
    <main>
      <h1 className="sr-only">AETHER — interactive 3D universe and Earth explorer</h1>
      {hydrated ? (
        <Suspense fallback={<LaunchScreen />}>
          <UniverseExperience />
        </Suspense>
      ) : (
        <LaunchScreen />
      )}
    </main>
  );
}
