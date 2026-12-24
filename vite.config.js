import react from "@vitejs/plugin-react";
export default {
  base: "/__studio/",
  plugins: [react()],
  build: {
    rolldownOptions: { input: ["index.html", "projects.html", "design.html"] },
  },
};
