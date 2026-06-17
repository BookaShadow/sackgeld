import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// WICHTIG: base muss dem GitHub-Repository-Namen entsprechen.
// Das Repository muss also 'sackgeld' heissen.
export default defineConfig({
  base: "/sackgeld/",
  plugins: [react()],
});
