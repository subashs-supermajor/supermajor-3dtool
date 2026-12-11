import { AwsConfig } from '../../types/aws';

const STORAGE_KEYS = {
  ACCESS_KEY_ID: 'aws_access_key_id',
  SECRET_ACCESS_KEY: 'aws_secret_access_key',
  REGION: 'aws_region',
  S3_BUCKET: 'aws_s3_bucket',
  DYNAMO_EXPERIENCES: 'aws_dynamo_experiences_table',
  DYNAMO_ASSETS: 'aws_dynamo_assets_table',
  CLOUDFRONT: 'aws_cloudfront_domain',
  MAX_UPLOAD_MB: 'aws_max_upload_size_mb',
};

// Credentials typed into System Settings are kept in memory for the connection
// test only and are never written to the browser's storage. Ones saved there by
// earlier versions are removed.
let sessionCredentials: { accessKeyId: string; secretAccessKey: string } | null = null;
try {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_KEY_ID);
  localStorage.removeItem(STORAGE_KEYS.SECRET_ACCESS_KEY);
} catch { }

/** Uses these credentials until the page is reloaded; nothing is stored. */
export const setSessionAwsCredentials = (accessKeyId: string, secretAccessKey: string): void => {
  sessionCredentials =
    accessKeyId.trim() && secretAccessKey.trim()
      ? { accessKeyId: accessKeyId.trim(), secretAccessKey: secretAccessKey.trim() }
      : null;
};

export const getAwsConfig = (): AwsConfig => {
  const metaEnv = (import.meta as any).env || {};

  // NOTE: never hardcode credentials here — anything in frontend code (including
  // VITE_* env vars) ships to the browser. Publishing goes through the secure
  // backend (backend/); these values only feed the SuperAdmin diagnostics panel.
  let accessKeyId = (sessionCredentials?.accessKeyId || metaEnv.VITE_AWS_ACCESS_KEY_ID || '').trim();
  let secretAccessKey = (sessionCredentials?.secretAccessKey || metaEnv.VITE_AWS_SECRET_ACCESS_KEY || '').trim();

  // If Access Key ID and Secret Access Key were accidentally swapped in input/storage:
  if (accessKeyId.length > 30 && (secretAccessKey.startsWith('AKIA') || secretAccessKey.startsWith('ASIA'))) {
    const temp = accessKeyId;
    accessKeyId = secretAccessKey;
    secretAccessKey = temp;
  }

  const region = (
    localStorage.getItem(STORAGE_KEYS.REGION) ||
    metaEnv.VITE_AWS_REGION ||
    'eu-north-1'
  ).trim();

  const s3Bucket = (
    localStorage.getItem(STORAGE_KEYS.S3_BUCKET) ||
    metaEnv.VITE_AWS_S3_BUCKET ||
    'supermajor-3d'
  ).trim();

  const dynamoExperiencesTable = (
    localStorage.getItem(STORAGE_KEYS.DYNAMO_EXPERIENCES) ||
    metaEnv.VITE_AWS_DYNAMODB_EXPERIENCES_TABLE ||
    'supermajor-ModelTracking'
  ).trim();

  const dynamoAssetsTable = (
    localStorage.getItem(STORAGE_KEYS.DYNAMO_ASSETS) ||
    metaEnv.VITE_AWS_DYNAMODB_ASSETS_TABLE ||
    'supermajor-ModelTracking'
  ).trim();

  const cloudFrontDomain = (
    localStorage.getItem(STORAGE_KEYS.CLOUDFRONT) ||
    metaEnv.VITE_AWS_CLOUDFRONT_DOMAIN ||
    ''
  ).trim();

  const maxUploadSizeMb = Number(
    localStorage.getItem(STORAGE_KEYS.MAX_UPLOAD_MB) ||
    metaEnv.VITE_AWS_MAX_UPLOAD_MB ||
    '50'
  );

  return {
    accessKeyId: accessKeyId.trim(),
    secretAccessKey: secretAccessKey.trim(),
    region: region.trim(),
    s3Bucket: s3Bucket.trim(),
    dynamoExperiencesTable: dynamoExperiencesTable.trim(),
    dynamoAssetsTable: dynamoAssetsTable.trim(),
    cloudFrontDomain: cloudFrontDomain.trim(),
    maxUploadSizeMb,
  };
};

export const saveAwsConfig = (config: Partial<AwsConfig>): void => {
  if (config.region !== undefined) {
    localStorage.setItem(STORAGE_KEYS.REGION, config.region.trim());
  }
  if (config.s3Bucket !== undefined) {
    localStorage.setItem(STORAGE_KEYS.S3_BUCKET, config.s3Bucket.trim());
  }
  if (config.dynamoExperiencesTable !== undefined) {
    localStorage.setItem(STORAGE_KEYS.DYNAMO_EXPERIENCES, config.dynamoExperiencesTable.trim());
  }
  if (config.dynamoAssetsTable !== undefined) {
    localStorage.setItem(STORAGE_KEYS.DYNAMO_ASSETS, config.dynamoAssetsTable.trim());
  }
  if (config.cloudFrontDomain !== undefined) {
    localStorage.setItem(STORAGE_KEYS.CLOUDFRONT, config.cloudFrontDomain.trim());
  }
  if (config.maxUploadSizeMb !== undefined) {
    localStorage.setItem(STORAGE_KEYS.MAX_UPLOAD_MB, String(config.maxUploadSizeMb));
  }
};

export const resetAwsConfigToDefaults = (): void => {
  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
};

export const getIamPolicyJson = (config?: Partial<AwsConfig>): string => {
  const current = { ...getAwsConfig(), ...config };
  const bucketName = current.s3Bucket || 'spatialstudio-models-prod';
  const region = current.region || 'us-east-1';
  const expTable = current.dynamoExperiencesTable || 'experiences';
  const assetTable = current.dynamoAssetsTable || 'experience-assets';

  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'AllowListAndManageS3BucketObjects',
        Effect: 'Allow',
        Action: [
          's3:PutObject',
          's3:GetObject',
          's3:DeleteObject',
          's3:ListBucket',
          's3:PutObjectAcl',
          's3:GetBucketLocation',
        ],
        Resource: [
          `arn:aws:s3:::${bucketName}`,
          `arn:aws:s3:::${bucketName}/*`,
        ],
      },
      {
        Sid: 'AllowDynamoDbTableAccess',
        Effect: 'Allow',
        Action: [
          'dynamodb:PutItem',
          'dynamodb:GetItem',
          'dynamodb:UpdateItem',
          'dynamodb:Query',
          'dynamodb:Scan',
          'dynamodb:DeleteItem',
          'dynamodb:DescribeTable',
        ],
        Resource: [
          `arn:aws:dynamodb:${region}:*:table/${expTable}`,
          `arn:aws:dynamodb:${region}:*:table/${assetTable}`,
        ],
      },
    ],
  };

  return JSON.stringify(policy, null, 2);
};
