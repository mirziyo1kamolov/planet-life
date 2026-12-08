/**
 * Static data for the Universe experience.
 * Planet physical/visual parameters + a curated country database.
 */

export type PlanetId =
  | "sun"
  | "mercury"
  | "venus"
  | "earth"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"
  | "moon";

export interface PlanetSpec {
  id: PlanetId;
  name: string;
  /** Visual radius in scene units */
  radius: number;
  /** Orbit radius in scene units (0 for the Sun) */
  distance: number;
  /** Orbital period factor (higher = slower) */
  orbitSpeed: number;
  /** Self rotation speed */
  spinSpeed: number;
  /** Axial tilt in degrees */
  tilt: number;
  /** Base albedo colour used for the procedural texture */
  colors: [string, string, string];
  /** Surface roughness for the PBR material */
  roughness: number;
  ring?: { inner: number; outer: number; color: string };
  facts: { label: string; value: string }[];
  summary: string;
}

export const PLANETS: PlanetSpec[] = [
  {
    id: "sun",
    name: "Sun",
    radius: 14,
    distance: 0,
    orbitSpeed: 0,
    spinSpeed: 0.02,
    tilt: 0,
    colors: ["#fff3c4", "#ffb028", "#ff6a00"],
    roughness: 1,
    summary: "A G-type main-sequence star holding 99.86% of the Solar System's mass.",
    facts: [
      { label: "Type", value: "G2V Yellow Dwarf" },
      { label: "Surface", value: "5,505 °C" },
      { label: "Core", value: "15,000,000 °C" },
      { label: "Diameter", value: "1,392,700 km" },
    ],
  },
  {
    id: "mercury",
    name: "Mercury",
    radius: 1.5,
    distance: 42,
    orbitSpeed: 0.85,
    spinSpeed: 0.05,
    tilt: 0.03,
    colors: ["#b9b3ad", "#79736d", "#4a4643"],
    roughness: 0.95,
    summary: "The smallest planet, scorched by day and frozen by night.",
    facts: [
      { label: "Day length", value: "58.6 Earth days" },
      { label: "Year", value: "88 Earth days" },
      { label: "Moons", value: "0" },
      { label: "Diameter", value: "4,879 km" },
    ],
  },
  {
    id: "venus",
    name: "Venus",
    radius: 3.4,
    distance: 66,
    orbitSpeed: 0.62,
    spinSpeed: -0.018,
    tilt: 177,
    colors: ["#f6e2b3", "#d9a758", "#8c5b25"],
    roughness: 0.7,
    summary: "A runaway greenhouse world wrapped in sulphuric acid clouds.",
    facts: [
      { label: "Surface", value: "465 °C" },
      { label: "Pressure", value: "92 × Earth" },
      { label: "Year", value: "225 Earth days" },
      { label: "Diameter", value: "12,104 km" },
    ],
  },
  {
    id: "earth",
    name: "Earth",
    radius: 3.6,
    distance: 96,
    orbitSpeed: 0.42,
    spinSpeed: 0.06,
    tilt: 23.44,
    colors: ["#8ec9ff", "#2f6ea8", "#123a5c"],
    roughness: 0.55,
    summary: "The only known world with liquid oceans, life and a magnetosphere.",
    facts: [
      { label: "Day", value: "23h 56m" },
      { label: "Year", value: "365.25 days" },
      { label: "Moons", value: "1" },
      { label: "Diameter", value: "12,742 km" },
    ],
  },
  {
    id: "mars",
    name: "Mars",
    radius: 2,
    distance: 132,
    orbitSpeed: 0.32,
    spinSpeed: 0.055,
    tilt: 25.19,
    colors: ["#f0a878", "#c2562c", "#6d2b17"],
    roughness: 0.9,
    summary: "The rust-red desert planet with the tallest volcano in the Solar System.",
    facts: [
      { label: "Day", value: "24h 37m" },
      { label: "Year", value: "687 Earth days" },
      { label: "Moons", value: "2 (Phobos, Deimos)" },
      { label: "Diameter", value: "6,779 km" },
    ],
  },
  {
    id: "jupiter",
    name: "Jupiter",
    radius: 8.5,
    distance: 196,
    orbitSpeed: 0.16,
    spinSpeed: 0.11,
    tilt: 3.13,
    colors: ["#f4e2c8", "#c78d5a", "#7c4a2d"],
    roughness: 0.6,
    summary: "A gas giant whose Great Red Spot storm is wider than Earth.",
    facts: [
      { label: "Day", value: "9h 56m" },
      { label: "Year", value: "11.9 Earth years" },
      { label: "Moons", value: "95 known" },
      { label: "Diameter", value: "139,820 km" },
    ],
  },
  {
    id: "saturn",
    name: "Saturn",
    radius: 7.2,
    distance: 262,
    orbitSpeed: 0.11,
    spinSpeed: 0.1,
    tilt: 26.73,
    colors: ["#f7ecd0", "#d8bd8a", "#9c7b4d"],
    roughness: 0.6,
    ring: { inner: 9.5, outer: 16, color: "#e8dcc0" },
    summary: "Ringed jewel of the Solar System, less dense than water.",
    facts: [
      { label: "Rings", value: "~7 main systems" },
      { label: "Year", value: "29.4 Earth years" },
      { label: "Moons", value: "146 known" },
      { label: "Diameter", value: "116,460 km" },
    ],
  },
  {
    id: "uranus",
    name: "Uranus",
    radius: 5,
    distance: 320,
    orbitSpeed: 0.075,
    spinSpeed: -0.07,
    tilt: 97.77,
    colors: ["#d8f6f7", "#7fd3dd", "#3d8fa1"],
    roughness: 0.5,
    ring: { inner: 6.6, outer: 9, color: "#9fd8e0" },
    summary: "An ice giant tipped on its side, orbiting the Sun like a rolling ball.",
    facts: [
      { label: "Tilt", value: "97.8°" },
      { label: "Year", value: "84 Earth years" },
      { label: "Moons", value: "28 known" },
      { label: "Diameter", value: "50,724 km" },
    ],
  },
  {
    id: "neptune",
    name: "Neptune",
    radius: 4.8,
    distance: 376,
    orbitSpeed: 0.058,
    spinSpeed: 0.075,
    tilt: 28.32,
    colors: ["#cfe4ff", "#3f6fd8", "#1b2f7a"],
    roughness: 0.5,
    summary: "The windiest world known — supersonic storms reach 2,100 km/h.",
    facts: [
      { label: "Winds", value: "2,100 km/h" },
      { label: "Year", value: "164.8 Earth years" },
      { label: "Moons", value: "16 known" },
      { label: "Diameter", value: "49,244 km" },
    ],
  },
];

export const PLANET_BY_ID = Object.fromEntries(PLANETS.map((p) => [p.id, p])) as Record<
  PlanetId,
  PlanetSpec
>;

export interface Country {
  name: string;
  capital: string;
  flag: string;
  population: string;
  area: string;
  lat: number;
  lon: number;
  weather: string;
  continent: string;
  fact: string;
}

/** Curated country database used for the fly-to-country experience. */
export const COUNTRIES: Country[] = [
  { name: "United States", capital: "Washington, D.C.", flag: "🇺🇸", population: "334.9 M", area: "9,833,520 km²", lat: 38.9, lon: -77.04, weather: "Clear · 21 °C", continent: "North America", fact: "Hosts the world's largest network of national parks." },
  { name: "Canada", capital: "Ottawa", flag: "🇨🇦", population: "40.1 M", area: "9,984,670 km²", lat: 45.42, lon: -75.7, weather: "Snow · -6 °C", continent: "North America", fact: "Has more lakes than the rest of the world combined." },
  { name: "Mexico", capital: "Mexico City", flag: "🇲🇽", population: "129 M", area: "1,964,375 km²", lat: 19.43, lon: -99.13, weather: "Sunny · 24 °C", continent: "North America", fact: "Mexico City is sinking about 50 cm every year." },
  { name: "Brazil", capital: "Brasília", flag: "🇧🇷", population: "216 M", area: "8,515,767 km²", lat: -15.79, lon: -47.88, weather: "Storms · 27 °C", continent: "South America", fact: "Holds 60% of the Amazon rainforest." },
  { name: "Argentina", capital: "Buenos Aires", flag: "🇦🇷", population: "46.2 M", area: "2,780,400 km²", lat: -34.6, lon: -58.38, weather: "Breezy · 19 °C", continent: "South America", fact: "Home to Aconcagua, the highest peak outside Asia." },
  { name: "Peru", capital: "Lima", flag: "🇵🇪", population: "34.4 M", area: "1,285,216 km²", lat: -12.05, lon: -77.04, weather: "Fog · 18 °C", continent: "South America", fact: "Machu Picchu sits 2,430 m above sea level." },
  { name: "United Kingdom", capital: "London", flag: "🇬🇧", population: "68.3 M", area: "242,495 km²", lat: 51.51, lon: -0.13, weather: "Drizzle · 11 °C", continent: "Europe", fact: "The Greenwich Meridian defines global time." },
  { name: "France", capital: "Paris", flag: "🇫🇷", population: "68.2 M", area: "551,695 km²", lat: 48.86, lon: 2.35, weather: "Cloudy · 14 °C", continent: "Europe", fact: "Most visited country on Earth." },
  { name: "Germany", capital: "Berlin", flag: "🇩🇪", population: "83.3 M", area: "357,022 km²", lat: 52.52, lon: 13.4, weather: "Overcast · 9 °C", continent: "Europe", fact: "Runs over 25% of its grid on wind power." },
  { name: "Spain", capital: "Madrid", flag: "🇪🇸", population: "48.4 M", area: "505,990 km²", lat: 40.42, lon: -3.7, weather: "Sunny · 22 °C", continent: "Europe", fact: "Second-most mountainous country in Europe." },
  { name: "Italy", capital: "Rome", flag: "🇮🇹", population: "58.8 M", area: "301,340 km²", lat: 41.9, lon: 12.5, weather: "Clear · 23 °C", continent: "Europe", fact: "Has more UNESCO World Heritage sites than any nation." },
  { name: "Norway", capital: "Oslo", flag: "🇳🇴", population: "5.5 M", area: "385,207 km²", lat: 59.91, lon: 10.75, weather: "Aurora · -2 °C", continent: "Europe", fact: "Best place on Earth to watch the northern lights." },
  { name: "Russia", capital: "Moscow", flag: "🇷🇺", population: "144 M", area: "17,098,246 km²", lat: 55.75, lon: 37.62, weather: "Snow · -8 °C", continent: "Europe / Asia", fact: "Spans 11 time zones — the widest country on Earth." },
  { name: "Türkiye", capital: "Ankara", flag: "🇹🇷", population: "85.3 M", area: "783,562 km²", lat: 39.93, lon: 32.86, weather: "Clear · 17 °C", continent: "Europe / Asia", fact: "Istanbul is the only city on two continents." },
  { name: "Egypt", capital: "Cairo", flag: "🇪🇬", population: "112 M", area: "1,010,408 km²", lat: 30.04, lon: 31.24, weather: "Hot · 33 °C", continent: "Africa", fact: "The Great Pyramid stood as the tallest structure for 3,800 years." },
  { name: "Nigeria", capital: "Abuja", flag: "🇳🇬", population: "223 M", area: "923,769 km²", lat: 9.06, lon: 7.49, weather: "Humid · 31 °C", continent: "Africa", fact: "Africa's most populous nation." },
  { name: "Kenya", capital: "Nairobi", flag: "🇰🇪", population: "55 M", area: "580,367 km²", lat: -1.29, lon: 36.82, weather: "Showers · 24 °C", continent: "Africa", fact: "The Great Rift Valley is visible from orbit." },
  { name: "South Africa", capital: "Pretoria", flag: "🇿🇦", population: "60.4 M", area: "1,221,037 km²", lat: -25.75, lon: 28.19, weather: "Sunny · 26 °C", continent: "Africa", fact: "One of only three countries with three capital cities." },
  { name: "Saudi Arabia", capital: "Riyadh", flag: "🇸🇦", population: "36.9 M", area: "2,149,690 km²", lat: 24.71, lon: 46.68, weather: "Dust · 38 °C", continent: "Asia", fact: "Contains the Rub' al Khali, the largest sand desert." },
  { name: "Uzbekistan", capital: "Tashkent", flag: "🇺🇿", population: "36.4 M", area: "448,978 km²", lat: 41.31, lon: 69.24, weather: "Clear · 20 °C", continent: "Asia", fact: "One of only two doubly landlocked countries on Earth." },
  { name: "India", capital: "New Delhi", flag: "🇮🇳", population: "1.43 B", area: "3,287,263 km²", lat: 28.61, lon: 77.21, weather: "Haze · 34 °C", continent: "Asia", fact: "Most populous country on the planet." },
  { name: "China", capital: "Beijing", flag: "🇨🇳", population: "1.41 B", area: "9,596,961 km²", lat: 39.9, lon: 116.4, weather: "Smog · 18 °C", continent: "Asia", fact: "The Great Wall stretches over 21,000 km." },
  { name: "Japan", capital: "Tokyo", flag: "🇯🇵", population: "123.3 M", area: "377,975 km²", lat: 35.68, lon: 139.69, weather: "Rain · 16 °C", continent: "Asia", fact: "Tokyo's night lights are among the brightest seen from the ISS." },
  { name: "Indonesia", capital: "Jakarta", flag: "🇮🇩", population: "277 M", area: "1,904,569 km²", lat: -6.21, lon: 106.85, weather: "Monsoon · 29 °C", continent: "Asia", fact: "An archipelago of more than 17,000 islands." },
  { name: "Australia", capital: "Canberra", flag: "🇦🇺", population: "26.6 M", area: "7,692,024 km²", lat: -35.28, lon: 149.13, weather: "Sunny · 28 °C", continent: "Oceania", fact: "The Great Barrier Reef is the largest living structure on Earth." },
  { name: "New Zealand", capital: "Wellington", flag: "🇳🇿", population: "5.2 M", area: "268,021 km²", lat: -41.29, lon: 174.78, weather: "Windy · 15 °C", continent: "Oceania", fact: "Has more sheep than people, nine to one." },
];

export interface GalaxySpec {
  id: string;
  name: string;
  type: string;
  distance: string;
  position: [number, number, number];
  color: string;
  color2: string;
  arms: number;
  size: number;
}

export const GALAXIES: GalaxySpec[] = [
  { id: "milkyway", name: "Milky Way", type: "Barred Spiral", distance: "0 ly (home)", position: [0, -900, -2600], color: "#9fc6ff", color2: "#ffd39f", arms: 4, size: 1500 },
  { id: "andromeda", name: "Andromeda", type: "Spiral · M31", distance: "2.5 M ly", position: [2400, 620, -2100], color: "#a5b8ff", color2: "#ffb1e0", arms: 2, size: 900 },
  { id: "sombrero", name: "Sombrero", type: "Lenticular · M104", distance: "29 M ly", position: [-2600, 900, -1800], color: "#ffe0a8", color2: "#8fd8ff", arms: 5, size: 700 },
  { id: "whirlpool", name: "Whirlpool", type: "Spiral · M51", distance: "31 M ly", position: [-1800, -1100, 2400], color: "#b7ffe6", color2: "#c9a4ff", arms: 3, size: 780 },
  { id: "cartwheel", name: "Cartwheel", type: "Ring Galaxy", distance: "500 M ly", position: [2200, -800, 2300], color: "#ffc4c4", color2: "#a8c6ff", arms: 6, size: 640 },
];

export interface DeepObject {
  id: string;
  name: string;
  kind: "Nebula" | "Black Hole" | "Quasar";
  detail: string;
  position: [number, number, number];
  color: string;
  size: number;
}

export const DEEP_OBJECTS: DeepObject[] = [
  { id: "orion", name: "Orion Nebula", kind: "Nebula", detail: "1,344 ly · stellar nursery", position: [-1300, 420, -1500], color: "#ff6fb1", size: 620 },
  { id: "carina", name: "Carina Nebula", kind: "Nebula", detail: "8,500 ly · hydrogen clouds", position: [1500, -320, -1200], color: "#6fd0ff", size: 700 },
  { id: "eagle", name: "Eagle Nebula", kind: "Nebula", detail: "5,700 ly · Pillars of Creation", position: [600, 780, 1600], color: "#c08cff", size: 560 },
  { id: "sgra", name: "Sagittarius A*", kind: "Black Hole", detail: "4.3 M solar masses", position: [-900, -520, 1500], color: "#ffb347", size: 120 },
  { id: "3c273", name: "Quasar 3C 273", kind: "Quasar", detail: "2.4 B ly · 4 trillion suns", position: [1900, 1000, 900], color: "#9fe8ff", size: 90 },
];

export const SATELLITES = [
  { name: "ISS", altitude: 0.55, speed: 0.62, inclination: 51.6, color: "#eaf4ff" },
  { name: "Hubble", altitude: 0.72, speed: 0.5, inclination: 28.5, color: "#ffe6b0" },
  { name: "Starlink-A", altitude: 0.42, speed: 0.78, inclination: 70, color: "#a9ffe0" },
  { name: "Sentinel-2", altitude: 0.9, speed: 0.4, inclination: 98.6, color: "#cbb7ff" },
];
