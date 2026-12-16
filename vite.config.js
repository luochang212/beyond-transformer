import { defineConfig } from "vite";

export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.model/**",
        "**/.venv/**",
      ],
    },
    watch: { ignored: ["**/.model/**", "**/.venv/**"] },
  },
});
