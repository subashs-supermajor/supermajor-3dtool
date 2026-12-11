import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';

const region = process.env.AWS_REGION || 'eu-north-1';
export const BUCKET = process.env.S3_BUCKET || 'supermajor-3d';

/** Public HTTPS base for reading published assets from the browser. */
export const PUBLIC_BASE_URL = (
  process.env.S3_PUBLIC_BASE_URL ||
  `https://${BUCKET}.s3.${region}.amazonaws.com`
).replace(/\/+$/, '');

const hasCreds = Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

export const s3 = hasCreds
  ? new S3Client({
      region,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    })
  : null;

export const s3Config = { region, bucket: BUCKET, publicBaseUrl: PUBLIC_BASE_URL, configured: hasCreds };

/** True if the object exists in the bucket. */
export async function objectExists(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch (err) {
    if (err?.name === 'NotFound' || err?.$metadata?.httpStatusCode === 404) return false;
    throw err;
  }
}

export async function putObject(key, body, contentType, cacheControl, metadata) {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      ...(cacheControl ? { CacheControl: cacheControl } : {}),
      ...(metadata ? { Metadata: metadata } : {}),
    })
  );
}

/** Returns the object's custom metadata (e.g. `{ sha256 }`), or null if it does not exist. */
export async function getObjectMetadata(key) {
  try {
    const res = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return res.Metadata || null;
  } catch (err) {
    if (err?.name === 'NotFound' || err?.$metadata?.httpStatusCode === 404) return null;
    throw err;
  }
}

/** Returns the object body as a UTF-8 string, or null if it does not exist. */
export async function getObjectText(key) {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return await res.Body.transformToString('utf-8');
  } catch (err) {
    if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return null;
    throw err;
  }
}

export const publicUrlForKey = (key) => `${PUBLIC_BASE_URL}/${key}`;
