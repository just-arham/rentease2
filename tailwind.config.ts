import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#2B2C21", paper: "#F0F1E4", forest: "#2B2C21", saffron: "#D6CBAE", mist: "#DADDC6", muted: "#645B4B",
        bark: "#645B4B", sage: "#858B6C", olive: "#C0C6A5", sand: "#D6CBAE",
      },
      fontFamily: { display: ['"Young Serif"', "Georgia", "serif"], sans: ['"Instrument Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
