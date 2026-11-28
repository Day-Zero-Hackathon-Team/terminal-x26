import { createRequire } from "module";
const require = createRequire(import.meta.url);
/** @type {import('tailwindcss').Config} */
// HALO palette only, matching the Figma "Halo" page variables (04 · Colour). Semantic roles map onto it in src/index.css.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    // The built-in width breakpoints are replaced by textScaledScreens (bottom of this file).
    screens: {},
    extend: {
      colors: {
        sky: { 900: "#0A35B8", 700: "#2457DB", 500: "#5B83EA", 300: "#A8BFF5", 100: "#E3EBFD" },
        ink: "#0D1747",
        lime: "#EEF8B4",
        paper: "#F5F7FE",
      },
      fontFamily: {
        // Inter for headings and UI chrome.
        display: ['"Inter"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        // Patient reading text (bullets, warnings, answers): Atkinson Hyperlegible, ACCESSIBILITY.md §3.
        body: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"],
        // Instrument Serif only for the "halo" wordmark.
        brand: ['"Instrument Serif"', "Georgia", "serif"],
        // ACCESSIBILITY.md §3: Atkinson Hyperlegible is for reading mode.
        reading: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      // Figma: cards 24px, glass widgets 32px, list rows 20px, buttons fully rounded.
      borderRadius: { card: "1.5rem", glass: "2rem", row: "1.25rem" },
      boxShadow: {
        glass: "0 20px 50px 0 rgba(10, 53, 184, 0.12)",
        lift: "0 30px 80px -30px rgba(10, 53, 184, 0.45)",
      },
      keyframes: {
        glow: { "0%": { boxShadow: "0 0 0 0 rgba(36,87,219,.55)" }, "100%": { boxShadow: "0 0 0 10px rgba(36,87,219,0)" } },
        slidein: { "0%": { opacity: 0, transform: "translateY(-8px)" }, "100%": { opacity: 1, transform: "none" } },
        drift: { "0%": { transform: "translate(0, 0) rotate(0deg)" }, "100%": { transform: "translate(-1.5rem, 1rem) rotate(-4deg)" } },
        fadeup: { "0%": { opacity: 0, transform: "translateY(8px)" }, "100%": { opacity: 1, transform: "none" } },
        pop: { "0%": { opacity: 0, transform: "scale(.5)" }, "60%": { opacity: 1, transform: "scale(1.12)" }, "100%": { transform: "scale(1)" } },
        float: { "0%, 100%": { transform: "rotate(3deg) translateY(0)" }, "50%": { transform: "rotate(3deg) translateY(-12px)" } },
      },
      animation: {
        glow: "glow 1.2s ease-out 3",
        slidein: "slidein .35s ease-out",
        drift: "drift 14s ease-in-out infinite alternate",
        fadeup: "fadeup .32s cubic-bezier(.22,.61,.36,1) both",
        pop: "pop .36s cubic-bezier(.22,.61,.36,1) both",
        arrive: "slidein .35s ease-out, glow 1.2s ease-out .2s 1",
        float: "float 7s ease-in-out infinite",
      },
    },
  },
  plugins: [require("@tailwindcss/container-queries"), textScaledScreens],
};

/**
 * sm / md / lg / xl / 2xl that respect the Larger-text setting.
 *
 * The whole app is rem-based and the text-size menu scales the root font (index.css, --text-scale),
 * but media queries only see the window's pixel width. So at 150% text on a 1024px window, `lg:` used
 * to switch on the three-column desktop layout that only fits at 100%, and the voice rail and header
 * overflowed off-screen with no way to scroll to them. Here each breakpoint is multiplied by the text
 * scale: at 150%, `lg:` starts at 1536px. `:where()` keeps the specificity of a plain media query.
 */
function textScaledScreens({ addVariant }) {
  const BREAKPOINTS = [["sm", 640], ["md", 768], ["lg", 1024], ["xl", 1280], ["2xl", 1536]];
  const SCALES = [
    [':root:not([data-text]), :root[data-text="100"]', 1],
    [':root[data-text="125"]', 1.25],
    [':root[data-text="150"]', 1.5],
    [':root[data-text="200"]', 2],
  ];
  // Registered smallest first, so a wider breakpoint wins over a narrower one, as with the built-ins.
  for (const [name, px] of BREAKPOINTS) {
    addVariant(name, SCALES.map(([root, scale]) => `@media (min-width: ${px * scale}px) { :where(${root}) & }`));
  }
}
