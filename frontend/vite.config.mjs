import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_API_URL');
  const target = 'http://127.0.0.1:5000';
  return {
    plugins: [react()],
    define: { 'process.env.REACT_APP_API_URL': JSON.stringify(env.REACT_APP_API_URL || '') },
    server: {
      host: '0.0.0.0',
      port: Number(process.env.PORT || 3000),
      proxy: { '/api': target, '/data': target }
    },
    build: { outDir: 'build', assetsDir: 'static' }
  };
});
