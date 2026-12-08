import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Gauge,
  Globe2,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  Play,
  Plane as PlaneIcon,
  Search,
  Settings2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import {
  COUNTRIES,
  DEEP_OBJECTS,
  GALAXIES,
  PLANETS,
  SATELLITES,
  type Country,
  type PlanetId,
} from "@/lib/universe/data";
import { SpaceAudio } from "@/lib/universe/audio";
import type { EngineStats, UniverseEngine, ViewMode } from "@/lib/universe/engine";

type SidePanelTab = "planets" | "countries" | "galaxies" | "deep";

interface SearchHit {
  label: string;
  sub: string;
  kind: "Planet" | "Country" | "Galaxy" | "Deep Sky" | "Satellite";
  run: (e: UniverseEngine) => void;
}

const NAV: { id: string; label: string; mode?: ViewMode; action?: string }[] = [
  { id: "home", label: "Home", mode: "universe" },
  { id: "universe", label: "Universe", mode: "universe" },
  { id: "solar", label: "Solar System", mode: "solar" },
  { id: "earth", label: "Earth", mode: "earth" },
  { id: "planets", label: "Planets", action: "planets" },
  { id: "gallery", label: "Gallery", action: "gallery" },
  { id: "about", label: "About", action: "about" },
];

export default function UniverseExperience() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<UniverseEngine | null>(null);
  const audioRef = useRef<SpaceAudio | null>(null);

  const [ready, setReady] = useState(false);
  const [launched, setLaunched] = useState(false);
  const [mode, setMode] = useState<ViewMode>("intro");
  const [stats, setStats] = useState<EngineStats>({
    fps: 0,
    distance: 0,
    lat: 0,
    lon: 0,
    position: [0, 0, 0],
    heading: 0,
  });
  const [country, setCountry] = useState<Country | null>(null);
  const [planet, setPlanet] = useState<PlanetId | null>(null);
  const [tab, setTab] = useState<SidePanelTab>("planets");
  const [panelOpen, setPanelOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(45);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [quality, setQuality] = useState<"low" | "medium" | "ultra">("ultra");
  const [bloom, setBloom] = useState(85);
  const [autoTour, setAutoTour] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [flying, setFlying] = useState(false);
  const [throttle, setThrottle] = useState(35);

  /* ------------------------------------------------- engine bootstrapping */

  useEffect(() => {
    let engine: UniverseEngine | null = null;
    let cancelled = false;

    // Imported lazily so Three.js never runs during server rendering.
    void import("@/lib/universe/engine").then(({ UniverseEngine: Engine }) => {
      if (cancelled || !mountRef.current) return;
      engine = new Engine(mountRef.current, {
        onStats: setStats,
        onCountrySelect: (c) => {
          setCountry(c);
          if (c) audioRef.current?.focus();
        },
        onPlanetSelect: (p) => {
          setPlanet(p);
          audioRef.current?.focus();
        },
        onReady: () => setReady(true),
      });
      engineRef.current = engine;
      engine.playIntro();
    });

    audioRef.current = new SpaceAudio();

    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
      audioRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* -------------------------------------------------------------- helpers */

  const engine = () => engineRef.current;
  const click = () => audioRef.current?.click();
  const hover = () => audioRef.current?.hover();

  const goMode = (next: ViewMode) => {
    click();
    if (flying) {
      setFlying(false);
      engine()?.setFlight(false);
    }
    setMode(next);
    setCountry(null);
    engine()?.setMode(next);
    if (next === "earth") setTab("countries");
    if (next === "solar") setTab("planets");
    if (next === "universe") setTab("galaxies");
  };

  const launch = () => {
    click();
    audioRef.current?.startAmbient();
    setLaunched(true);
    setMode("solar");
    engine()?.setMode("solar");
  };

  const searchHits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [
      ...PLANETS.map((p) => ({
        label: p.name,
        sub: p.summary,
        kind: "Planet" as const,
        run: (e: UniverseEngine) => e.focusPlanet(p.id),
      })),
      ...COUNTRIES.map((c) => ({
        label: c.name,
        sub: `${c.capital} · ${c.continent}`,
        kind: "Country" as const,
        run: (e: UniverseEngine) => e.flyToCountry(c),
      })),
      ...GALAXIES.map((g) => ({
        label: g.name,
        sub: `${g.type} · ${g.distance}`,
        kind: "Galaxy" as const,
        run: (e: UniverseEngine) => e.focusGalaxy(g.id),
      })),
      ...DEEP_OBJECTS.map((o) => ({
        label: o.name,
        sub: `${o.kind} · ${o.detail}`,
        kind: "Deep Sky" as const,
        run: (e: UniverseEngine) => e.focusDeepObject(o.id),
      })),
      ...SATELLITES.map((s) => ({
        label: s.name,
        sub: `Earth orbit · ${s.inclination}° inclination`,
        kind: "Satellite" as const,
        run: (e: UniverseEngine) => e.setMode("earth"),
      })),
      {
        label: "Moon",
        sub: "Earth's only natural satellite",
        kind: "Planet" as const,
        run: (e: UniverseEngine) => e.setMode("earth"),
      },
    ];
    return hits.filter((h) => h.label.toLowerCase().includes(q) || h.sub.toLowerCase().includes(q)).slice(0, 7);
  }, [query]);

  const runHit = (hit: SearchHit) => {
    click();
    const e = engine();
    if (!e) return;
    hit.run(e);
    setMode(e.getMode());
    setQuery("");
  };

  const toggleFullscreen = () => {
    click();
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  /* --------------------------------------------------------- flight mode */

  const toggleFlight = useCallback(() => {
    click();
    setFlying((v) => {
      const next = !v;
      engineRef.current?.setFlight(next);
      if (next) {
        setMode("earth");
        setTab("countries");
        setPanelOpen(false);
        setCountry(null);
      }
      return next;
    });
  }, []);

  const input = (i: Partial<{ turn: number; pitch: number; throttle: number }>) =>
    engineRef.current?.setFlightInput(i);

  // Close the mobile side sheet by default on small screens.
  useEffect(() => {
    if (window.innerWidth < 768) setPanelOpen(false);
  }, []);



  const selectedPlanet = PLANETS.find((p) => p.id === planet) ?? null;
  const fmt = (n: number) => n.toFixed(1);
  const coord = (v: number, pos: string, neg: string) =>
    `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;

  /* ------------------------------------------------------------ rendering */

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-background">
      {/* WebGL canvas host */}
      <div
        ref={mountRef}
        className="cinema-vignette absolute inset-0"
        role="application"
        aria-label="3D universe viewport. Drag to orbit, scroll to zoom, click a marker to fly to a country."
      />

      {/* ---------------------------------------------------- intro overlay */}
      {!launched && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center px-6 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,var(--background)_92%)]" />
          <div className="animate-star-fade relative">
            <p className="hud-label animate-star-fade mb-6">
              {ready ? "Systems nominal · WebGL online" : "Initialising deep field telemetry"}
            </p>
            <h1 className="font-display text-4xl leading-none font-black tracking-[0.14em] sm:text-7xl lg:text-8xl">
              <span className="text-gradient animate-sheen">AETHER</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm text-muted-foreground sm:text-lg">
              An interactive observatory. Travel from the edge of the observable universe down to
              the city lights of Earth — in real time, in your browser.
            </p>
            <button
              onClick={launch}
              onMouseEnter={hover}
              disabled={!ready}
              className="animate-pulse-ring group mt-10 inline-flex items-center gap-3 rounded-full border border-primary/40 bg-primary/15 px-6 py-3.5 sm:px-8 sm:py-4 font-display text-sm tracking-[0.2em] uppercase text-primary-foreground backdrop-blur-xl transition-all duration-500 hover:bg-primary/30 hover:tracking-[0.28em] disabled:opacity-40"
            >
              <Play className="h-4 w-4 transition-transform duration-500 group-hover:scale-125" />
              Explore the Universe
            </button>
            <p className="hud-label mt-8">Drag · Scroll · Double-click · Arrow keys</p>
          </div>
        </div>
      )}

      {launched && (
        <>
          {/* ------------------------------------------------ top navigation */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center gap-2 p-2 sm:gap-3 sm:p-4 lg:p-5">
            <div className="glass pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent sm:h-4 sm:w-4" />
              <span className="font-display text-[11px] font-bold tracking-[0.2em] sm:text-sm sm:tracking-[0.24em]">
                AETHER
              </span>
            </div>

            <nav
              aria-label="Primary"
              className="glass pointer-events-auto order-4 hidden items-center gap-1 rounded-full px-2 py-1.5 lg:order-2 lg:flex"
            >
              {NAV.map((item) => {
                const active = item.mode === mode;
                return (
                  <button
                    key={item.id}
                    onMouseEnter={hover}
                    onClick={() => {
                      if (item.mode) return goMode(item.mode);
                      click();
                      if (item.action === "gallery") setGalleryOpen(true);
                      if (item.action === "about") setAboutOpen(true);
                      if (item.action === "planets") {
                        setTab("planets");
                        setPanelOpen(true);
                      }
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-4 py-2 text-xs font-medium tracking-wide transition-all duration-300 ${
                      active
                        ? "bg-primary/25 text-foreground shadow-[var(--shadow-glow)]"
                        : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="glass pointer-events-auto order-2 ml-auto flex shrink-0 items-center gap-0.5 rounded-full p-1 sm:gap-1 sm:p-1.5 lg:order-4 lg:ml-0">
              <IconBtn label="Toggle side panel" onClick={() => { click(); setPanelOpen((v) => !v); }} onHover={hover}>
                <Layers className="h-4 w-4" />
              </IconBtn>
              <IconBtn
                label={muted ? "Unmute audio" : "Mute audio"}
                onClick={() => {
                  click();
                  setMuted((m) => {
                    audioRef.current?.setMuted(!m);
                    return !m;
                  });
                }}
                onHover={hover}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </IconBtn>
              <IconBtn label="Settings" onClick={() => { click(); setSettingsOpen((v) => !v); }} onHover={hover}>
                <Settings2 className="h-4 w-4" />
              </IconBtn>
              <IconBtn label="Toggle fullscreen" onClick={toggleFullscreen} onHover={hover}>
                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </IconBtn>
            </div>

            {/* Search */}
            <div className="pointer-events-auto relative order-3 w-full min-w-0 lg:ml-auto lg:w-72">
              <div className="glass flex items-center gap-2 rounded-full px-3 py-2 sm:px-4 sm:py-2.5">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search planet, country…"
                  aria-label="Search the universe"
                  className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
                {query && (
                  <button aria-label="Clear search" onClick={() => setQuery("")}>
                    <X className="h-3.5 w-3.5 shrink-0 text-muted-foreground hover:text-foreground" />
                  </button>
                )}
              </div>
              {searchHits.length > 0 && (
                <ul className="glass animate-rise-in absolute z-40 mt-2 w-full overflow-hidden rounded-2xl p-1.5">
                  {searchHits.map((hit) => (
                    <li key={`${hit.kind}-${hit.label}`}>
                      <button
                        onMouseEnter={hover}
                        onClick={() => runHit(hit)}
                        className="flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-secondary/70"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{hit.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">{hit.sub}</span>
                        </span>
                        <span className="hud-label mt-1 shrink-0">{hit.kind}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </header>

          {/* --------------------------------------------------- mobile modes */}
          <div className="glass pointer-events-auto absolute top-[6.75rem] left-1/2 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 gap-0.5 overflow-x-auto rounded-full p-1 sm:top-[7.25rem] lg:top-20">
            {(["universe", "solar", "earth"] as ViewMode[]).map((m) => (
              <button
                key={m}
                onClick={() => goMode(m)}
                className={`shrink-0 rounded-full px-2.5 py-1.5 text-[11px] capitalize transition-colors sm:px-4 sm:text-xs ${
                  mode === m && !flying ? "bg-primary/25 text-foreground" : "text-muted-foreground"
                }`}
              >
                {m}
              </button>
            ))}
            <button
              onClick={toggleFlight}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] transition-colors sm:px-4 sm:text-xs ${
                flying ? "bg-aurora/25 text-aurora" : "text-muted-foreground"
              }`}
            >
              <PlaneIcon className="h-3.5 w-3.5" /> Flight
            </button>
          </div>


          {/* ------------------------------------------------------ side panel */}
          {panelOpen && (
            <aside className="glass animate-rise-in absolute inset-x-2 bottom-[8.5rem] z-20 max-h-[52vh] overflow-hidden rounded-3xl md:inset-x-auto md:top-24 md:bottom-auto md:left-4 md:z-30 md:w-72">
              <div className="flex border-b border-border/60">
                {(
                  [
                    ["planets", "Planets"],
                    ["countries", "Countries"],
                    ["galaxies", "Galaxies"],
                    ["deep", "Deep Sky"],
                  ] as [SidePanelTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onMouseEnter={hover}
                    onClick={() => { click(); setTab(id); }}
                    className={`flex-1 px-1 py-3 text-[10px] font-medium tracking-widest uppercase transition-colors ${
                      tab === id ? "bg-primary/15 text-accent" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="scroll-thin max-h-[32vh] overflow-y-auto overscroll-contain p-2 md:max-h-[46vh]">
                {tab === "planets" &&
                  PLANETS.map((p) => (
                    <ListRow
                      key={p.id}
                      title={p.name}
                      sub={p.id === "sun" ? "Star" : `${p.distance} AU-scale · ${p.facts[1]?.value}`}
                      active={planet === p.id}
                      onHover={hover}
                      onClick={() => {
                        click();
                        engine()?.focusPlanet(p.id);
                        setMode(p.id === "earth" ? "earth" : "solar");
                      }}
                    />
                  ))}

                {tab === "countries" &&
                  COUNTRIES.map((c) => (
                    <ListRow
                      key={c.name}
                      title={`${c.flag}  ${c.name}`}
                      sub={`${c.capital} · ${c.population}`}
                      active={country?.name === c.name}
                      onHover={hover}
                      onClick={() => {
                        click();
                        engine()?.flyToCountry(c);
                        setMode("earth");
                      }}
                    />
                  ))}

                {tab === "galaxies" &&
                  GALAXIES.map((g) => (
                    <ListRow
                      key={g.id}
                      title={g.name}
                      sub={`${g.type} · ${g.distance}`}
                      onHover={hover}
                      onClick={() => {
                        click();
                        engine()?.focusGalaxy(g.id);
                        setMode("universe");
                      }}
                    />
                  ))}

                {tab === "deep" &&
                  DEEP_OBJECTS.map((o) => (
                    <ListRow
                      key={o.id}
                      title={o.name}
                      sub={`${o.kind} · ${o.detail}`}
                      onHover={hover}
                      onClick={() => {
                        click();
                        engine()?.focusDeepObject(o.id);
                        setMode("universe");
                      }}
                    />
                  ))}
              </div>

              {/* Mini map: orthographic schematic of the Solar System */}
              <div className="hidden border-t border-border/60 p-3 md:block">
                <p className="hud-label mb-2">Mini map</p>
                <div className="relative h-24 rounded-2xl bg-[radial-gradient(circle_at_50%_50%,oklch(0.3_0.08_250/40%),transparent_70%)]">
                  <span className="absolute top-1/2 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--solar)] shadow-[0_0_14px_4px_var(--solar)]" />
                  {PLANETS.filter((p) => p.distance > 0).map((p, i) => {
                    const r = 8 + (p.distance / 376) * 44;
                    const a = (i / 9) * Math.PI * 2 + i;
                    return (
                      <span
                        key={p.id}
                        title={p.name}
                        className={`absolute top-1/2 left-1/2 h-1.5 w-1.5 rounded-full ${
                          p.id === "earth" ? "bg-accent shadow-[var(--shadow-glow)]" : "bg-muted-foreground"
                        }`}
                        style={{
                          transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${
                            Math.sin(a) * r * 0.55
                          }px))`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </aside>
          )}

          {/* ------------------------------------------------- info: country */}
          {country && (
            <section className="glass animate-rise-in animate-float-slow absolute top-[7.5rem] right-2 z-30 w-[calc(100vw-1rem)] max-w-[22rem] sm:top-28 sm:right-4 lg:top-24 overflow-hidden rounded-3xl">
              <div className="flex items-start gap-3 border-b border-border/60 p-4">
                <span className="text-4xl leading-none">{country.flag}</span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg leading-tight font-bold">{country.name}</h2>
                  <p className="hud-label mt-1">{country.continent}</p>
                </div>
                <button
                  aria-label="Close country card"
                  onClick={() => { click(); setCountry(null); }}
                  className="ml-auto rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-px bg-border/40">
                <Stat label="Capital" value={country.capital} />
                <Stat label="Population" value={country.population} />
                <Stat label="Area" value={country.area} />
                <Stat label="Weather" value={country.weather} />
                <Stat label="Latitude" value={coord(country.lat, "N", "S")} />
                <Stat label="Longitude" value={coord(country.lon, "E", "W")} />
              </dl>
              <p className="flex gap-2 p-4 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                {country.fact}
              </p>
            </section>
          )}

          {/* -------------------------------------------------- info: planet */}
          {!country && selectedPlanet && (
            <section className="glass animate-rise-in absolute top-[7.5rem] right-2 z-30 w-[calc(100vw-1rem)] max-w-[20rem] sm:top-28 sm:right-4 lg:top-24 overflow-hidden rounded-3xl">
              <div className="flex items-center gap-3 border-b border-border/60 p-4">
                <Orbit className="h-5 w-5 text-accent" />
                <h2 className="font-display text-lg font-bold">{selectedPlanet.name}</h2>
                <button
                  aria-label="Close planet card"
                  onClick={() => { click(); setPlanet(null); }}
                  className="ml-auto rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="p-4 text-xs leading-relaxed text-muted-foreground">{selectedPlanet.summary}</p>
              <dl className="grid grid-cols-2 gap-px bg-border/40">
                {selectedPlanet.facts.map((f) => (
                  <Stat key={f.label} label={f.label} value={f.value} />
                ))}
              </dl>
              {selectedPlanet.id === "earth" && (
                <button
                  onClick={() => goMode("earth")}
                  onMouseEnter={hover}
                  className="m-4 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-full bg-primary/20 py-2.5 text-xs tracking-[0.18em] uppercase transition-colors hover:bg-primary/35"
                >
                  <Globe2 className="h-4 w-4" /> Enter Earth mode
                </button>
              )}
            </section>
          )}

          {/* ------------------------------------------------- bottom HUD bar */}
          <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-stretch gap-2 p-2 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-3 sm:p-4">
            <div className="glass pointer-events-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2 font-mono text-[10px] sm:gap-x-5 sm:gap-y-2 sm:px-4 sm:py-3 sm:text-[11px]">
              <Readout label="Lat" value={coord(stats.lat, "N", "S")} />
              <Readout label="Lon" value={coord(stats.lon, "E", "W")} />
              {flying ? (
                <>
                  <Readout label="Alt" value={`${Math.round(stats.altitudeKm ?? 0)} km`} />
                  <Readout label="Spd" value={`${Math.round(stats.speedKmh ?? 0)} km/h`} />
                  <Readout label="Hdg" value={`${Math.round(stats.heading)}°`} accent />
                </>
              ) : (
                <>
                  <Readout label="Alt" value={`${fmt(stats.distance)} u`} />
                  <span className="hidden sm:contents">
                    <Readout label="Cam" value={stats.position.map((v) => v.toFixed(0)).join(" / ")} />
                  </span>
                </>
              )}
              <Readout label="FPS" value={`${stats.fps}`} accent />
            </div>

            {flying ? (
              <div className="pointer-events-auto flex items-end justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-1.5">
                  <HoldBtn
                    label="Bank left"
                    onDown={() => input({ turn: -1 })}
                    onUp={() => input({ turn: 0 })}
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </HoldBtn>
                  <div className="flex flex-col gap-1.5">
                    <HoldBtn
                      label="Climb"
                      onDown={() => input({ pitch: 1 })}
                      onUp={() => input({ pitch: 0 })}
                    >
                      <ChevronUp className="h-5 w-5" />
                    </HoldBtn>
                    <HoldBtn
                      label="Descend"
                      onDown={() => input({ pitch: -1 })}
                      onUp={() => input({ pitch: 0 })}
                    >
                      <ChevronDown className="h-5 w-5" />
                    </HoldBtn>
                  </div>
                  <HoldBtn
                    label="Bank right"
                    onDown={() => input({ turn: 1 })}
                    onUp={() => input({ turn: 0 })}
                  >
                    <ChevronRight className="h-5 w-5" />
                  </HoldBtn>
                </div>

                <div className="glass flex min-w-[7rem] flex-col gap-2 rounded-2xl px-3 py-2.5 sm:min-w-[10rem]">
                  <span className="hud-label">Throttle · {throttle}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={throttle}
                    aria-label="Engine throttle"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setThrottle(v);
                      input({ throttle: v / 100 });
                    }}
                    className="h-1 w-full cursor-pointer touch-none appearance-none rounded-full bg-secondary accent-[var(--aurora)]"
                  />
                  <button
                    onClick={toggleFlight}
                    className="flex items-center justify-center gap-1.5 rounded-full bg-aurora/20 py-1.5 text-[10px] tracking-[0.16em] uppercase text-foreground transition-colors hover:bg-aurora/35"
                  >
                    <PlaneIcon className="h-3.5 w-3.5" /> Exit
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-2">
                {/* Compass */}
                <div className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full sm:h-14 sm:w-14" title="Heading">
                  <Compass
                    className="h-5 w-5 text-accent transition-transform duration-300 sm:h-6 sm:w-6"
                    style={{ transform: `rotate(${stats.heading}deg)` }}
                  />
                </div>
                <div className="glass flex shrink-0 flex-col rounded-2xl p-1">
                  <IconBtn label="Zoom in" onClick={() => { click(); engine()?.zoomBy(-stats.distance * 0.28); }} onHover={hover}>
                    <ZoomIn className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn label="Zoom out" onClick={() => { click(); engine()?.zoomBy(stats.distance * 0.35); }} onHover={hover}>
                    <ZoomOut className="h-4 w-4" />
                  </IconBtn>
                </div>
                <button
                  onClick={toggleFlight}
                  onMouseEnter={hover}
                  className="glass flex shrink-0 items-center gap-2 rounded-2xl px-3 py-3 text-[10px] tracking-[0.16em] uppercase text-muted-foreground transition-colors hover:text-foreground sm:text-xs"
                >
                  <PlaneIcon className="h-4 w-4" /> Fly
                </button>
                <button
                  onMouseEnter={hover}
                  onClick={() => {
                    click();
                    setAutoTour((v) => {
                      engine()?.setAutoTour(!v);
                      return !v;
                    });
                  }}
                  className={`glass ml-auto flex shrink-0 items-center gap-2 rounded-2xl px-3 py-3 text-[10px] tracking-[0.16em] uppercase transition-colors sm:px-4 sm:text-xs ${
                    autoTour ? "text-accent" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Gauge className="h-4 w-4" />
                  <span className="hidden sm:inline">{autoTour ? "Tour on" : "Tour"}</span>
                </button>
              </div>
            )}
          </footer>


          {/* -------------------------------------------------- settings pane */}
          {settingsOpen && (
            <section className="glass animate-rise-in absolute top-[7.5rem] right-2 z-40 max-h-[70vh] w-[calc(100vw-1rem)] max-w-[20rem] overflow-y-auto sm:top-28 sm:right-4 lg:top-24 rounded-3xl p-5">
              <div className="mb-4 flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-accent" />
                <h2 className="font-display text-sm tracking-[0.2em] uppercase">Settings</h2>
                <button aria-label="Close settings" onClick={() => { click(); setSettingsOpen(false); }} className="ml-auto">
                  <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                </button>
              </div>

              <p className="hud-label mb-2">Render quality</p>
              <div className="mb-5 flex gap-1 rounded-full bg-secondary/50 p-1">
                {(["low", "medium", "ultra"] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      click();
                      setQuality(q);
                      engine()?.setQuality(q);
                    }}
                    className={`flex-1 rounded-full py-1.5 text-xs capitalize transition-colors ${
                      quality === q ? "bg-primary/30 text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <Slider
                label={`Bloom · ${bloom}%`}
                value={bloom}
                onChange={(v) => {
                  setBloom(v);
                  engine()?.setBloom(v / 100);
                }}
              />
              <Slider
                label={`Volume · ${volume}%`}
                value={volume}
                onChange={(v) => {
                  setVolume(v);
                  audioRef.current?.setVolume(v / 100);
                }}
              />
              <button
                onClick={() => { click(); engine()?.resetView(); }}
                className="mt-4 w-full rounded-full bg-secondary/60 py-2.5 text-xs tracking-[0.18em] uppercase transition-colors hover:bg-secondary"
              >
                Reset camera
              </button>
            </section>
          )}

          {/* ------------------------------------------------------- gallery */}
          {galleryOpen && (
            <Modal title="Gallery" onClose={() => { click(); setGalleryOpen(false); }}>
              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3">
                {[...PLANETS, ...GALAXIES.map((g) => ({ id: g.id, name: g.name, summary: g.type }))].map(
                  (item) => (
                    <button
                      key={item.id}
                      onMouseEnter={hover}
                      onClick={() => {
                        click();
                        const e = engine();
                        if (!e) return;
                        if (PLANETS.some((p) => p.id === item.id)) e.focusPlanet(item.id as PlanetId);
                        else e.focusGalaxy(item.id);
                        setGalleryOpen(false);
                        setMode(e.getMode());
                      }}
                      className="group overflow-hidden rounded-2xl border border-border/60 bg-secondary/30 p-4 text-left transition-all hover:border-accent/50 hover:bg-secondary/60"
                    >
                      <Moon className="mb-3 h-5 w-5 text-accent transition-transform group-hover:scale-110" />
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{item.summary}</p>
                    </button>
                  ),
                )}
              </div>
            </Modal>
          )}

          {/* --------------------------------------------------------- about */}
          {aboutOpen && (
            <Modal title="About AETHER" onClose={() => { click(); setAboutOpen(false); }}>
              <p className="text-sm leading-relaxed text-muted-foreground">
                AETHER is a real-time WebGL observatory rendered entirely in your browser with
                Three.js, GSAP camera choreography and a post-processing stack (bloom, ACES filmic
                tone mapping, atmospheric scattering shaders). Star fields, nebulae, galaxies and
                every planetary surface are generated procedurally — no gigabytes of textures.
              </p>
              <ul className="mt-4 grid gap-2 text-xs text-muted-foreground">
                <li>· 53,000 shader-twinkled stars across three parallax shells</li>
                <li>· 5 spiral galaxies, 3 nebulae, a black hole and a quasar with jets</li>
                <li>· Full Solar System with PBR materials, shadows and ring systems</li>
                <li>· Earth with day/night terminator, city lights, clouds, auroras, satellites</li>
                <li>· Click any marker or continent to fly to a country</li>
              </ul>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------- small UI parts */

/** Press-and-hold control used by the flight HUD (works with touch + mouse). */
function HoldBtn({
  children,
  label,
  onDown,
  onUp,
}: {
  children: React.ReactNode;
  label: string;
  onDown: () => void;
  onUp: () => void;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onDown();
      }}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
      onBlur={onUp}
      className="glass grid h-12 w-12 shrink-0 touch-none place-items-center rounded-2xl text-foreground transition-colors select-none active:bg-primary/35 sm:h-13 sm:w-13"
    >
      {children}
    </button>
  );
}

function IconBtn({

  children,
  label,
  onClick,
  onHover,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  onHover?: () => void;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      onMouseEnter={onHover}
      className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-all duration-300 hover:bg-secondary/70 hover:text-foreground"
    >
      {children}
    </button>
  );
}

function ListRow({
  title,
  sub,
  active,
  onClick,
  onHover,
}: {
  title: string;
  sub?: string;
  active?: boolean;
  onClick: () => void;
  onHover?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={onHover}
      className={`mb-1 w-full rounded-2xl px-3 py-2.5 text-left transition-all duration-300 ${
        active ? "bg-primary/20 text-foreground" : "hover:bg-secondary/60"
      }`}
    >
      <span className="block text-sm font-medium">{title}</span>
      {sub && <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card/40 p-3">
      <dt className="hud-label">{label}</dt>
      <dd className="mt-1 text-xs font-medium">{value}</dd>
    </div>
  );
}

function Readout({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <span className="flex items-baseline gap-2">
      <span className="hud-label">{label}</span>
      <span className={accent ? "text-accent" : "text-foreground"}>{value}</span>
    </span>
  );
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mb-4 block">
      <span className="hud-label mb-2 block">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[var(--accent)]"
      />
    </label>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={onClose} />
      <section className="glass animate-rise-in relative max-h-[80vh] w-[min(94vw,44rem)] overflow-y-auto rounded-3xl p-6">
        <div className="mb-5 flex items-center">
          <h2 className="font-display text-base tracking-[0.2em] uppercase">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="ml-auto">
            <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
