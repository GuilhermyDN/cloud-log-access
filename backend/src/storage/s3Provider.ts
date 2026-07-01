import { Readable } from 'node:stream';
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '../config';
import type { DownloadResult, LogObject, StorageProvider } from './provider';

type S3Settings = typeof config.s3;

export class S3Provider implements StorageProvider {
  readonly id = 'aws';

  private readonly client: S3Client;
  private readonly signingClient: S3Client;

  constructor(settings: S3Settings = config.s3) {
    const credentials = {
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
    };

    this.client = new S3Client({
      region: settings.region,
      endpoint: settings.endpoint,
      forcePathStyle: settings.forcePathStyle,
      credentials,
    });

    this.signingClient = new S3Client({
      region: settings.region,
      endpoint: settings.publicEndpoint,
      forcePathStyle: settings.forcePathStyle,
      credentials,
    });
  }

  async listLogs(bucket: string, prefix?: string): Promise<LogObject[]> {
    const objects: LogObject[] = [];
    let continuationToken: string | undefined;

    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );

      for (const item of response.Contents ?? []) {
        if (!item.Key || item.Key.endsWith('/')) continue;
        objects.push({
          key: item.Key,
          size: item.Size ?? 0,
          lastModified: item.LastModified ? item.LastModified.toISOString() : null,
        });
      }

      continuationToken = response.IsTruncated ? response.NextContinuationToken : undefined;
    } while (continuationToken);

    return objects.sort((a, b) => a.key.localeCompare(b.key));
  }

  async download(bucket: string, key: string): Promise<DownloadResult> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );

    return {
      body: response.Body as Readable,
      contentType: response.ContentType ?? 'application/octet-stream',
      contentLength: response.ContentLength,
    };
  }

  async getPresignedUrl(bucket: string, key: string, expiresInSeconds: number): Promise<string> {
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(this.signingClient, command, { expiresIn: expiresInSeconds });
  }
}
