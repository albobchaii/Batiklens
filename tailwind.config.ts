import type { Config } from "tailwindcss";

// Palet: sogan (cokelat soga), indigo (nila), mori (kain putih)
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.ts"],
  theme: {
    extend: {
      colors: {
        sogan: { 50: "#F7EFE7", 100: "#EEDDCB", 300: "#D2A877", 500: "#8B5A2B", 700: "#6B4421", 900: "#3F2814" },
        indigo: { 50: "#ECEEF6", 100: "#D6DAEC", 500: "#2E3A6E", 700: "#242E57", 900: "#171D38" },
        mori: "#F7F5F0",
        ink: "#171D38",
        paper: "#FFFFFF",
      },
      keyframes: {
        // garis progres saat mendeteksi
        scan: { "0%": { transform: "translateX(-100%)" }, "100%": { transform: "translateX(300%)" } },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
