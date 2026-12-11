import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { initSocketServer } from './sockets';

const app = createApp();

if (!process.env.VERCEL) {
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`KrishiAI Central Backend listening on http://0.0.0.0:${env.port}/api/v1`);
    console.log(`Swagger API Docs available at http://0.0.0.0:${env.port}/api/docs`);
  });
}

export default app;
