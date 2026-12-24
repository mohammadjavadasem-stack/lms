import { Injectable, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as fs from 'fs';

@Injectable()
export class S3StorageService {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly internalClient: S3Client;
  private readonly publicClient: S3Client;

  constructor() {
    const region = process.env.S3_REGION || 'us-east-1';
    const credentials = {
      accessKeyId: process.env.S3_ACCESS_KEY || 'lms_minio_admin',
      secretAccessKey: process.env.S3_SECRET_KEY || 'lms_minio_password_123',
    };

    const internalEndpoint = process.env.S3_ENDPOINT || 'http://localhost:9000';
    const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || internalEndpoint;

    this.internalClient = new S3Client({
      endpoint: internalEndpoint,
      region,
      credentials,
      forcePathStyle: true,
    });

    // کلاینت اختصاصی تولید Presigned URL با آدرس عمومی قابل دسترس از مرورگر کاربر
    this.publicClient = new S3Client({
      endpoint: publicEndpoint,
      region,
      credentials,
      forcePathStyle: true,
    });
  }

  async createMultipartUpload(bucket: string, key: string, contentType: string): Promise<string> {
    const res = await this.internalClient.send(
      new CreateMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
      }),
    );
    if (!res.UploadId) throw new Error('Failed to initialize multipart upload');
    return res.UploadId;
  }

  async getPresignedUploadPartUrl(
    bucket: string,
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn = 600,
  ): Promise<string> {
    const cmd = new UploadPartCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    });
    return getSignedUrl(this.publicClient, cmd, { expiresIn });
  }

  async completeMultipartUpload(
    bucket: string,
    key: string,
    uploadId: string,
    parts: Array<{ partNumber: number; eTag: string }>,
  ): Promise<void> {
    await this.internalClient.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: [...parts]
            .sort((a, b) => a.partNumber - b.partNumber)
            .map((p) => ({ PartNumber: p.partNumber, ETag: p.eTag })),
        },
      }),
    );
  }

  async abortMultipartUpload(bucket: string, key: string, uploadId: string): Promise<void> {
    await this.internalClient.send(
      new AbortMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
  }

  async getHeadBytes(bucket: string, key: string, maxByte = 4095): Promise<Uint8Array> {
    const res = await this.internalClient.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        Range: `bytes=0-${maxByte}`,
      }),
    );
    return res.Body!.transformToByteArray();
  }

  async uploadFileStream(
    bucket: string,
    key: string,
    localFilePath: string,
    contentType: string,
  ): Promise<void> {
    const stream = fs.createReadStream(localFilePath);
    await this.internalClient.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: stream,
        ContentType: contentType,
      }),
    );
  }

  async uploadBuffer(
    bucket: string,
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<void> {
    await this.internalClient.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
  }

  async getObjectBuffer(bucket: string, key: string): Promise<{ buffer: Buffer; contentType?: string }> {
    const res = await this.internalClient.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    const bytes = await res.Body!.transformToByteArray();
    return { buffer: Buffer.from(bytes), contentType: res.ContentType };
  }

  async getObjectAsText(bucket: string, key: string): Promise<string> {
    const res = await this.internalClient.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    return res.Body!.transformToString('utf-8');
  }

  async getPresignedGetUrl(
    bucket: string,
    key: string,
    expiresIn = 120,
    downloadFileName?: string,
  ): Promise<string> {
    const cmd = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ...(downloadFileName
        ? {
            ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(downloadFileName)}`,
          }
        : {}),
    });
    return getSignedUrl(this.publicClient, cmd, { expiresIn });
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    try {
      await this.internalClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch (err: any) {
      this.logger.warn(`Failed to delete S3 object ${bucket}/${key}: ${err.message}`);
    }
  }

  async deletePrefix(bucket: string, prefix: string): Promise<void> {
    let continuationToken: string | undefined;
    try {
      do {
        const list = await this.internalClient.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          }),
        );
        const objects = (list.Contents || [])
          .filter((o) => Boolean(o.Key))
          .map((o) => ({ Key: o.Key! }));
        if (objects.length > 0) {
          await this.internalClient.send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: objects },
            }),
          );
        }
        continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
      } while (continuationToken);
    } catch (err: any) {
      this.logger.warn(`Failed to delete prefix ${bucket}/${prefix}: ${err.message}`);
    }
  }
}
