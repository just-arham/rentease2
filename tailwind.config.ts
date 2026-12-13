import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
                ink: "#33401E", paper: "#EEF0EB", forest: "#33401E", saffron: "#EBC874", mist: "#D9DCD6", muted: "#5E6650",
        bark: "#8A4A1E", sage: "#A9B09A", olive: "#EBC874", sand: "#EBC874", coral: "#E5563B", orange: "#DB8238",
      },
      fontFamily: { display: ['"Young Serif"', "Georgia", "serif"], sans: ['"Instrument Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
