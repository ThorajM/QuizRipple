import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_API_URL');
  const api = (env.REACT_APP_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (process.env.VERCEL === '1') {
    const url = URL.canParse(api) && new URL(api);
    if (!url || url.protocol !== 'https:' || url.origin !== api ||
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('Set REACT_APP_API_URL to the public HTTPS API origin in Vercel, then redeploy.');
    }
  }
  const target = 'http://127.0.0.1:5000';
  return {
    plugins: [react()],
    define: { 'process.env.REACT_APP_API_URL': JSON.stringify(api) },
    server: {
      host: '0.0.0.0',
      port: Number(process.env.PORT || 3000),
      proxy: { '/api': target, '/data': target }
    },
    build: { outDir: 'build', assetsDir: 'static' }
  };
});
