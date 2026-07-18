import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/hooks/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#f2efe6",
        ink: "#1e1f1c",
        tide: "#255f5a",
        sand: "#d8c3a5",
        coral: "#c56d4d",
        mist: "#f8f5ee",
      },
      boxShadow: {
        card: "0 20px 50px rgba(28, 40, 39, 0.12)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
