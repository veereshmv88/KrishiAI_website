import { Router } from 'express';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AuthedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const documentsRouter = Router();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_BYTES = 5 * 1024 * 1024;

function getS3Client(): S3Client | null {
  if (!env.s3Endpoint || !env.s3AccessKey || !env.s3SecretKey) return null;
  return new S3Client({
    region: env.s3Region,
    endpoint: env.s3Endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: env.s3AccessKey, secretAccessKey: env.s3SecretKey },
  });
}

const presignSchema = z.object({
  fileName: z.string().min(1).max(160),
  mimeType: z.string().refine((m) => ALLOWED_MIME.has(m), 'Unsupported file type'),
  sizeBytes: z.number().int().positive().max(MAX_BYTES),
  docType: z.enum(['crop_image', 'receipt', 'land_doc', 'profile']).default('crop_image'),
});

documentsRouter.post('/presign', requireAuth, validateBody(presignSchema), async (req: AuthedRequest, res) => {
  const { fileName, mimeType, sizeBytes, docType } = req.body;
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `${docType}/${req.user!.id}/${Date.now()}_${safeName}`;
  const s3 = getS3Client();

  if (s3) {
    const cmd = new PutObjectCommand({ Bucket: env.s3Bucket, Key: objectKey, ContentType: mimeType });
    const uploadUrl = await getSignedUrl(s3, cmd, { expiresIn: 300 });
    const publicUrl = `${env.s3Endpoint.replace(/\/$/, '')}/${env.s3Bucket}/${objectKey}`;
    const doc = await prisma.document.create({
      data: { ownerId: req.user!.id, docType, objectKey, url: publicUrl, mimeType, sizeBytes },
    });
    return res.status(201).json({ storage: 's3', uploadUrl, publicUrl, document: doc });
  }

  return res.status(201).json({
    storage: 'local_fallback',
    objectKey,
    note: 'Configure S3_ENDPOINT/S3_ACCESS_KEY/S3_SECRET_KEY for S3 presigned URLs. Use POST /api/v1/documents/upload-local for dev uploads.',
  });
});

documentsRouter.post('/upload-local', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    fileName: z.string().min(1),
    mimeType: z.string().refine((m) => ALLOWED_MIME.has(m), 'Unsupported file type'),
    docType: z.enum(['crop_image', 'receipt', 'land_doc', 'profile']).default('crop_image'),
    base64Data: z.string().min(10),
  });
  const body = schema.parse(req.body);
  const b64 = body.base64Data.includes(',') ? body.base64Data.split(',')[1] : body.base64Data;
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_BYTES) return res.status(400).json({ error: 'File exceeds 5MB limit' });

  const baseUploadRoot = process.env.VERCEL ? '/tmp/krishiai-uploads' : path.resolve(__dirname, '../../../uploads');
  const uploadDir = path.join(baseUploadRoot, req.user!.id);
  fs.mkdirSync(uploadDir, { recursive: true });
  const safeName = `${Date.now()}_${body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fullPath = path.join(uploadDir, safeName);
  fs.writeFileSync(fullPath, buf);

  const objectKey = `local/${req.user!.id}/${safeName}`;
  const publicUrl = `/uploads/${req.user!.id}/${safeName}`;
  const doc = await prisma.document.create({
    data: { ownerId: req.user!.id, docType: body.docType, objectKey, url: publicUrl, mimeType: body.mimeType, sizeBytes: buf.length },
  });
  return res.status(201).json({ document: doc });
});

documentsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const documents = await prisma.document.findMany({ where: { ownerId: req.user!.id }, orderBy: { createdAt: 'desc' } });
  return res.json({ documents });
});

documentsRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const doc = await prisma.document.findUnique({ where: { id: String(req.params.id) } });
  if (!doc || (doc.ownerId !== req.user!.id && req.user!.role !== 'admin')) return res.status(404).json({ error: 'Document not found' });
  const s3 = getS3Client();
  if (s3 && !doc.objectKey.startsWith('local/')) {
    await s3.send(new DeleteObjectCommand({ Bucket: env.s3Bucket, Key: doc.objectKey })).catch(() => undefined);
  }
  await prisma.document.delete({ where: { id: doc.id } });
  return res.json({ ok: true });
});
