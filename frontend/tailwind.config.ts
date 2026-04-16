import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#11131A",
        pine: "#1A3B34",
        sea: "#2E6F6B",
        sand: "#F4E7CE",
        ember: "#D66A3A",
      },
      boxShadow: {
        card: "0 20px 45px rgba(17, 19, 26, 0.12)",
      },
      backgroundImage: {
        "hero-radial": "radial-gradient(circle at 10% 10%, #f4e7ce 0%, #dcefe8 28%, #f7fafb 58%, #ffffff 100%)",
      },
    },
  },
  plugins: [],
};

export default config;
