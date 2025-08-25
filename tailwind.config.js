module.exports = {
  purge: ["./src/**/*.{js,jsx,ts,tsx}", "./public/index.html"],
  darkMode: false, // or 'media' or 'class'
  theme: {
    extend: {
      colors: {
        cta_color: "#247E45",
        primary_color: "#349633",
        secondary_color: "#D9F0DE",
        black_text_color: "#000000",
      },
    },
  },
  variants: {
    extend: {},
  },
  plugins: [],
};
