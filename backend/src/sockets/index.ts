import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { verifyAccessToken, AuthUser } from '../middleware/auth';
import { prisma } from '../config/prisma';

let io: Server | null = null;

interface AuthedSocket extends Socket {
  user?: AuthUser;
}

export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: { origin: env.corsOrigins, credentials: true },
  });

  io.use((socket: AuthedSocket, next) => {
    try {
      const token = (socket.handshake.auth?.token as string) || (socket.handshake.headers.authorization?.replace('Bearer ', '') ?? '');
      if (!token) return next(new Error('Unauthorized socket connection'));
      socket.user = verifyAccessToken(token);
      return next();
    } catch {
      return next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const user = socket.user;
    if (!user) return socket.disconnect();
    socket.join(`user:${user.id}`);

    socket.on('join_conversation', async (conversationId: string) => {
      if (!conversationId) return;
      const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
      if (conv && (conv.farmerId === user.id || conv.buyerId === user.id || user.role === 'admin')) {
        socket.join(`conv:${conversationId}`);
      }
    });
  });

  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(conversationId: string, event: string, payload: unknown) {
  io?.to(`conv:${conversationId}`).emit(event, payload);
}
