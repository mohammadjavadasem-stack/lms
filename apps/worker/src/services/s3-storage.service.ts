import { Injectable } from '@nestjs/common';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import * as fs from 'fs';
import * as path from 'path';
import { pipeline } from 'stream/promises';

@Injectable()
export class S3StorageService {
  private readonly s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    region: process.env.S3_REGION || 'us-east-1',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || 'lms_minio_admin',
      secretAccessKey: process.env.S3_SECRET_KEY || 'lms_minio_password_123',
    },
    forcePathStyle: true,
  });

  async downloadToFile(bucket: string, key: string, destinationPath: string): Promise<void> {
    const res = await this.s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const writeStream = fs.createWriteStream(destinationPath);
    await pipeline(res.Body as NodeJS.ReadableStream, writeStream);
  }

  async uploadDirectory(bucket: string, s3Prefix: string, localDir: string): Promise<number> {
    let totalBytes = 0;

    const walk = async (currentDir: string) => {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else {
          const relPath = path.relative(localDir, fullPath).replace(/\\/g, '/');
          const key = `${s3Prefix}/${relPath}`;
          const stat = fs.statSync(fullPath);
          totalBytes += stat.size;

          const contentType = entry.name.endsWith('.m3u8')
            ? 'application/vnd.apple.mpegurl'
            : entry.name.endsWith('.ts')
              ? 'video/MP2T'
              : 'application/octet-stream';

          await this.s3.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: key,
              Body: fs.createReadStream(fullPath),
              ContentType: contentType,
            }),
          );
        }
      }
    };

    await walk(localDir);
    return totalBytes;
  }
}
