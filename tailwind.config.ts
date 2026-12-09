import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#17221E", paper: "#F5F7F4", forest: "#0B3D2E", saffron: "#D9A404", mist: "#E3E9E4", muted: "#5B6B63" },
      fontFamily: { display: ["Georgia", "Cambria", "serif"] },
    },
  },
  plugins: [],
};
export default config;
