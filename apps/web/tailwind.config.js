import { createRequire } from "module";
const require = createRequire(import.meta.url);
/** @type {import('tailwindcss').Config} */
// HALO palette only. Semantic roles (med / flag / done) map onto it in src/index.css.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sky: { 900: "#0A35B8", 700: "#2457DB", 500: "#5B83EA", 300: "#A8BFF5", 100: "#E3EBFD" },
        ink: "#0D1747",
        lime: "#EEF8B4",
        paper: "#F5F7FE",
      },
      fontFamily: {
        display: ['"Instrument Serif"', "Georgia", "serif"],
        sans: ['"Geist Sans"', "system-ui", "sans-serif"],
        body: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { card: "1.5rem" },
      boxShadow: {
        glass: "0 20px 50px -20px rgba(10, 53, 184, 0.25)",
        lift: "0 30px 80px -30px rgba(10, 53, 184, 0.45)",
      },
      keyframes: {
        glow: { "0%": { boxShadow: "0 0 0 0 rgba(36,87,219,.55)" }, "100%": { boxShadow: "0 0 0 10px rgba(36,87,219,0)" } },
        slidein: { "0%": { opacity: 0, transform: "translateY(-8px)" }, "100%": { opacity: 1, transform: "none" } },
        drift: { "0%": { transform: "translate(0, 0) rotate(0deg)" }, "100%": { transform: "translate(-1.5rem, 1rem) rotate(-4deg)" } },
        fadeup: { "0%": { opacity: 0, transform: "translateY(8px)" }, "100%": { opacity: 1, transform: "none" } },
        pop: { "0%": { opacity: 0, transform: "scale(.5)" }, "60%": { opacity: 1, transform: "scale(1.12)" }, "100%": { transform: "scale(1)" } },
      },
      animation: {
        glow: "glow 1.2s ease-out 3",
        slidein: "slidein .35s ease-out",
        drift: "drift 14s ease-in-out infinite alternate",
        fadeup: "fadeup .32s cubic-bezier(.22,.61,.36,1) both",
        pop: "pop .36s cubic-bezier(.22,.61,.36,1) both",
        arrive: "slidein .35s ease-out, glow 1.2s ease-out .2s 1",
      },
    },
  },
  plugins: [require("@tailwindcss/container-queries")],
};
