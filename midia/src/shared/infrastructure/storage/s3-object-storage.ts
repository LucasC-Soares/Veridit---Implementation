import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  NotFound,
  PutObjectRetentionCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { createHash } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { ObjectStorage, StoredObject } from './object-storage.port';

const EVIDENCE_BUCKET = 'veridit-evidencias';
const S3_REGION = 'us-east-1';
const RETENTION_MODE = 'GOVERNANCE';
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class S3ObjectStorage implements ObjectStorage, OnModuleInit {
  private readonly client: S3Client;
  private readonly retentionDays: number;

  constructor(config: ConfigService) {
    this.client = new S3Client({
      endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
      region: S3_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY_ID'),
        secretAccessKey: config.getOrThrow<string>('S3_SECRET_ACCESS_KEY'),
      },
    });
    this.retentionDays = Number(
      config.getOrThrow<string>('EVIDENCE_RETENTION_DAYS'),
    );
  }

  async onModuleInit(): Promise<void> {
    if (await this.bucketExists()) {
      return;
    }
    await this.client.send(
      new CreateBucketCommand({
        Bucket: EVIDENCE_BUCKET,
        ObjectLockEnabledForBucket: true,
      }),
    );
  }

  async put(
    key: string,
    content: Readable | Buffer,
    metadata?: Record<string, string>,
  ): Promise<StoredObject> {
    const hash = createHash('sha256');
    let sizeBytes = 0;
    const hashingStream = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        hash.update(chunk);
        sizeBytes += chunk.byteLength;
        callback(null, chunk);
      },
    });

    const source = Buffer.isBuffer(content)
      ? Readable.from([content])
      : content;
    source.on('error', (error) => hashingStream.destroy(error));
    source.pipe(hashingStream);

    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: EVIDENCE_BUCKET,
        Key: key,
        Body: hashingStream,
        Metadata: metadata,
      },
    });
    await upload.done();

    return { key, sizeBytes, sha256: hash.digest('hex') };
  }

  async get(key: string): Promise<Readable> {
    try {
      const object = await this.client.send(
        new GetObjectCommand({ Bucket: EVIDENCE_BUCKET, Key: key }),
      );
      return object.Body as Readable;
    } catch (error) {
      if (error instanceof NoSuchKey) {
        throw new NotFoundException('Artefato não encontrado.');
      }
      throw error;
    }
  }

  async applyRetention(key: string): Promise<void> {
    const retainUntil = new Date(
      Date.now() + this.retentionDays * MILLISECONDS_PER_DAY,
    );
    await this.client.send(
      new PutObjectRetentionCommand({
        Bucket: EVIDENCE_BUCKET,
        Key: key,
        Retention: { Mode: RETENTION_MODE, RetainUntilDate: retainUntil },
      }),
    );
  }

  private async bucketExists(): Promise<boolean> {
    try {
      await this.client.send(
        new HeadBucketCommand({ Bucket: EVIDENCE_BUCKET }),
      );
      return true;
    } catch (error) {
      if (error instanceof NotFound) {
        return false;
      }
      throw error;
    }
  }
}
