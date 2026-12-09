// vitest.config.ts
import { defineConfig } from "file:///sessions/rcw-01cy5cdaatunvc3hsb7bxwap/mnt/litostudio/node_modules/.pnpm/vitest@2.1.9_@types+node@22.19.20_jsdom@25.0.1_lightningcss@1.33.0_sass-embedded@1.100.0_sass@1.100.0_terser@5.49.0/node_modules/vitest/dist/config.js";
import react from "file:///sessions/rcw-01cy5cdaatunvc3hsb7bxwap/mnt/litostudio/node_modules/.pnpm/@vitejs+plugin-react@4.7.0_vite@5.4.21_@types+node@22.19.20_lightningcss@1.33.0_sass-embedded_vd665re6c2hsnu5hsmin5bkjfy/node_modules/@vitejs/plugin-react/dist/index.js";
import path from "path";
var __vite_injected_original_dirname = "/sessions/rcw-01cy5cdaatunvc3hsb7bxwap/mnt/litostudio/apps/cms";
var vitest_config_default = defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/hooks/**", "src/lib/**"]
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__vite_injected_original_dirname, "./src"),
      "@litostudio/templates": path.resolve(__vite_injected_original_dirname, "../../packages/templates/src/index.ts"),
      "@litostudio/template-system": path.resolve(__vite_injected_original_dirname, "../../packages/template-system/src/index.ts")
    }
  }
});
export {
  vitest_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZXN0LmNvbmZpZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIi9zZXNzaW9ucy9yY3ctMDFjeTVjZGFhdHVudmMzaHNiN2J4d2FwL21udC9saXRvc3R1ZGlvL2FwcHMvY21zXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCIvc2Vzc2lvbnMvcmN3LTAxY3k1Y2RhYXR1bnZjM2hzYjdieHdhcC9tbnQvbGl0b3N0dWRpby9hcHBzL2Ntcy92aXRlc3QuY29uZmlnLnRzXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ltcG9ydF9tZXRhX3VybCA9IFwiZmlsZTovLy9zZXNzaW9ucy9yY3ctMDFjeTVjZGFhdHVudmMzaHNiN2J4d2FwL21udC9saXRvc3R1ZGlvL2FwcHMvY21zL3ZpdGVzdC5jb25maWcudHNcIjsvLyBhcHBzL2Ntcy92aXRlc3QuY29uZmlnLnRzXG5pbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tICd2aXRlc3QvY29uZmlnJ1xuaW1wb3J0IHJlYWN0IGZyb20gJ0B2aXRlanMvcGx1Z2luLXJlYWN0J1xuaW1wb3J0IHBhdGggZnJvbSAncGF0aCdcblxuZXhwb3J0IGRlZmF1bHQgZGVmaW5lQ29uZmlnKHtcbiAgcGx1Z2luczogW3JlYWN0KCldLFxuICB0ZXN0OiB7XG4gICAgZW52aXJvbm1lbnQ6ICdqc2RvbScsXG4gICAgZ2xvYmFsczogdHJ1ZSxcbiAgICBzZXR1cEZpbGVzOiBbJy4vc3JjL3Rlc3Qvc2V0dXAudHMnXSxcbiAgICBpbmNsdWRlOiBbJ3NyYy8qKi8qLnt0ZXN0LHNwZWN9Lnt0cyx0c3h9J10sXG4gICAgY292ZXJhZ2U6IHtcbiAgICAgIHByb3ZpZGVyOiAndjgnLFxuICAgICAgcmVwb3J0ZXI6IFsndGV4dCcsICdsY292J10sXG4gICAgICBpbmNsdWRlOiBbJ3NyYy9ob29rcy8qKicsICdzcmMvbGliLyoqJ10sXG4gICAgfSxcbiAgfSxcbiAgcmVzb2x2ZToge1xuICAgIGFsaWFzOiB7XG4gICAgICAnQCc6IHBhdGgucmVzb2x2ZShfX2Rpcm5hbWUsICcuL3NyYycpLFxuICAgICAgJ0BsaXRvc3R1ZGlvL3RlbXBsYXRlcyc6ICAgICAgICBwYXRoLnJlc29sdmUoX19kaXJuYW1lLCAnLi4vLi4vcGFja2FnZXMvdGVtcGxhdGVzL3NyYy9pbmRleC50cycpLFxuICAgICAgJ0BsaXRvc3R1ZGlvL3RlbXBsYXRlLXN5c3RlbSc6ICBwYXRoLnJlc29sdmUoX19kaXJuYW1lLCAnLi4vLi4vcGFja2FnZXMvdGVtcGxhdGUtc3lzdGVtL3NyYy9pbmRleC50cycpLFxuICAgIH0sXG4gIH0sXG59KVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsb0JBQW9CO0FBQzdCLE9BQU8sV0FBVztBQUNsQixPQUFPLFVBQVU7QUFIakIsSUFBTSxtQ0FBbUM7QUFLekMsSUFBTyx3QkFBUSxhQUFhO0FBQUEsRUFDMUIsU0FBUyxDQUFDLE1BQU0sQ0FBQztBQUFBLEVBQ2pCLE1BQU07QUFBQSxJQUNKLGFBQWE7QUFBQSxJQUNiLFNBQVM7QUFBQSxJQUNULFlBQVksQ0FBQyxxQkFBcUI7QUFBQSxJQUNsQyxTQUFTLENBQUMsK0JBQStCO0FBQUEsSUFDekMsVUFBVTtBQUFBLE1BQ1IsVUFBVTtBQUFBLE1BQ1YsVUFBVSxDQUFDLFFBQVEsTUFBTTtBQUFBLE1BQ3pCLFNBQVMsQ0FBQyxnQkFBZ0IsWUFBWTtBQUFBLElBQ3hDO0FBQUEsRUFDRjtBQUFBLEVBQ0EsU0FBUztBQUFBLElBQ1AsT0FBTztBQUFBLE1BQ0wsS0FBSyxLQUFLLFFBQVEsa0NBQVcsT0FBTztBQUFBLE1BQ3BDLHlCQUFnQyxLQUFLLFFBQVEsa0NBQVcsdUNBQXVDO0FBQUEsTUFDL0YsK0JBQWdDLEtBQUssUUFBUSxrQ0FBVyw2Q0FBNkM7QUFBQSxJQUN2RztBQUFBLEVBQ0Y7QUFDRixDQUFDOyIsCiAgIm5hbWVzIjogW10KfQo=
