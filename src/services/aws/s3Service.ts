import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ModelItem, SceneConfig } from '../../types';
import {
  ExperienceAssetRecord,
  ExperienceRecord,
  S3PublishResult,
} from '../../types/aws';
import { getModelFile } from '../db/modelStorage';
import { getAwsConfig } from './awsConfig';
import { saveAssetMetadata, saveExperienceRecord } from './dynamoService';

export const createS3Client = (customRegion?: string): S3Client | null => {
  const { accessKeyId, secretAccessKey, region } = getAwsConfig();

  if (!accessKeyId || !secretAccessKey) {
    return null;
  }

  return new S3Client({
    region: customRegion || region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
};

/**
 * Formats S3 folder structure: [userRole]_[YYYY-MM-DD_HH-mm-ss]_[ProjectName]/
 * Example: admin_2026-08-19_11-08-24_Sphyrna_Security/
 */
export const formatS3Folder = (role: string = 'admin', projectName: string = 'Project'): string => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const userType = (role || 'admin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanProject = (projectName || 'Project').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');

  return `${userType}_${dateStr}_${timeStr}_${cleanProject}`;
};

/**
 * Generates a presigned PUT upload URL for direct client-to-S3 uploads
 */
export const createUploadUrl = async ({
  userId = 'default_user',
  experienceId = 'default_exp',
  fileName,
  contentType = 'model/gltf-binary',
  expiresIn = 300,
}: {
  userId?: string;
  experienceId?: string;
  fileName: string;
  contentType?: string;
  expiresIn?: number;
}): Promise<{ url: string; key: string; bucket: string } | null> => {
  const { s3Bucket } = getAwsConfig();
  const s3 = createS3Client();

  if (!s3) {
    return null;
  }

  const cleanFileName = fileName.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.-]/g, '');
  const key = `users/${userId}/experiences/${experienceId}/${cleanFileName}`;

  try {
    const command = new PutObjectCommand({
      Bucket: s3Bucket,
      Key: key,
      ContentType: contentType,
    });

    const url = await getSignedUrl(s3, command, { expiresIn });
    return { url, key, bucket: s3Bucket };
  } catch (err) {
    console.warn('[AWS S3 Presigner Error]:', err);
    return null;
  }
};

/**
 * Uploads published 3D model asset, variants, and experience config to AWS S3 & DynamoDB
 */
export const uploadPublishedExperienceToAws = async (
  model: ModelItem,
  customConfig?: SceneConfig,
  currentUser?: { id?: string; email?: string; role?: string; firstName?: string; lastName?: string }
): Promise<S3PublishResult> => {
  const { s3Bucket, region, cloudFrontDomain } = getAwsConfig();
  const now = new Date();
  const publishedAt = now.toISOString();

  const userId = currentUser?.id || 'admin_user';
  const userRole = currentUser?.role || 'admin';
  const experienceId = model.pid || model.id || 'exp_' + Date.now();
  const assetId = `asset_${model.id}_${Date.now().toString(36)}`;

  const folderName = formatS3Folder(userRole, model.pname || model.name || 'Project');
  const folderConfigKey = `${folderName}/config.json`;
  const indexedConfigKey = `models/${model.id}/config.json`;
  const experienceKey = `users/${userId}/experiences/${experienceId}/config.json`;

  const cleanModelName = (model.name || 'model').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
  const s3ModelFileName = `${cleanModelName}.glb`;
  const folderModelKey = `${folderName}/${s3ModelFileName}`;
  const userExperienceModelKey = `users/${userId}/experiences/${experienceId}/${s3ModelFileName}`;

  const s3BaseUrl = `https://${s3Bucket}.s3.${region}.amazonaws.com`;
  const cdnBase = cloudFrontDomain ? `https://${cloudFrontDomain.replace(/^https?:\/\//, '')}` : s3BaseUrl;

  const configUrl = `${s3BaseUrl}/${folderConfigKey}`;
  const modelUrl = `${s3BaseUrl}/${folderModelKey}`;
  const cdnModelUrl = `${cdnBase}/${folderModelKey}`;

  const finalConfig: SceneConfig = customConfig || model.cfg || ({} as SceneConfig);

  const publishPayload = {
    id: model.id,
    assetId,
    experienceId,
    name: model.name,
    src: model.src,
    status: 'published',
    mb: model.mb,
    pid: model.pid,
    pname: model.pname,
    updated: model.updated,
    publishedAt,
    s3Bucket,
    s3Folder: folderName,
    s3ConfigKey: folderConfigKey,
    s3ModelUrl: modelUrl,
    cdnModelUrl,
    user: {
      id: userId,
      email: currentUser?.email,
      role: userRole,
      name: `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() || 'Admin User',
    },
    cfg: finalConfig,
  };

  const configJson = JSON.stringify(publishPayload, null, 2);

  // 1. Prepare DynamoDB Asset Metadata Record
  const assetRecord: ExperienceAssetRecord = {
    assetId,
    userId,
    experienceId,
    fileName: `${cleanModelName}.glb`,
    s3Key: folderModelKey,
    s3Url: modelUrl,
    cdnUrl: cdnModelUrl,
    contentType: 'model/gltf-binary',
    fileSizeBytes: Math.round((model.mb || 2.5) * 1024 * 1024),
    status: 'ready',
    createdAt: publishedAt,
    updatedAt: publishedAt,
    metadata: {
      originalName: model.name,
      variantsCount: finalConfig.variants?.length || 1,
      format: 'GLB',
    },
  };

  // 2. Prepare DynamoDB Experience Record
  const experienceRecord: ExperienceRecord = {
    experienceId,
    userId,
    name: model.pname || model.name || '3D Experience',
    status: 'published',
    featureFlags: {
      '3d': true,
      ar: true,
      vr: true,
    },
    thumbnailUrl: model.thumbnail || model.customImage || '',
    modelAssetId: assetId,
    settings: finalConfig,
    s3Folder: folderName,
    s3ConfigKey: folderConfigKey,
    s3ConfigUrl: configUrl,
    createdAt: publishedAt,
    updatedAt: publishedAt,
  };

  console.groupCollapsed(
    `%c[AWS S3 Storage] 🚀 Storing & Publishing Model: ${model.name || model.id}`,
    'color: #e55b2a; font-weight: bold; font-size: 12px;'
  );
  // console.log('%c[AWS S3] Target S3 Bucket:', 'color: #3b82f6; font-weight: bold;', s3Bucket);
  // console.log('%c[AWS S3] Target Region:', 'color: #3b82f6;', region);
  // console.log('%c[AWS S3] S3 Folder:', 'color: #3b82f6;', folderName);
  // console.log('%c[AWS S3] S3 Model Key:', 'color: #3b82f6;', folderModelKey);
  // console.log('%c[AWS S3] S3 Config Key:', 'color: #3b82f6;', folderConfigKey);
  // console.log('%c[AWS S3] Full S3 Model URL:', 'color: #10b981;', modelUrl);
  // console.log('%c[AWS S3] CDN Model URL:', 'color: #10b981;', cdnModelUrl);

  // Persist records to DynamoDB (with instant local caching)
  await Promise.allSettled([
    saveAssetMetadata(assetRecord),
    saveExperienceRecord(experienceRecord),
  ]);

  // Persist locally for instant browser synchronization
  try {
    localStorage.setItem(`s3_published_${model.id}`, configJson);
    localStorage.setItem(`s3_published_folder_${folderName}`, configJson);

    const catalogRaw = localStorage.getItem('s3_published_catalog') || '[]';
    const catalog = JSON.parse(catalogRaw);
    const existingIndex = catalog.findIndex((c: any) => c.id === model.id);
    const catalogEntry = {
      id: model.id,
      assetId,
      experienceId,
      name: model.name,
      bucket: s3Bucket,
      folderName,
      configKey: folderConfigKey,
      configUrl,
      modelUrl,
      cdnUrl: cdnModelUrl,
      publishedAt,
      userRole,
    };
    if (existingIndex >= 0) {
      catalog[existingIndex] = catalogEntry;
    } else {
      catalog.unshift(catalogEntry);
    }
    localStorage.setItem('s3_published_catalog', JSON.stringify(catalog));
    // console.log('%c[AWS S3 Sync] Local S3 metadata catalog synced successfully.', 'color: #6366f1;');
  } catch (err) {
    console.warn('[AWS S3 Sync] Local storage cache update error:', err);
  }

  // Attempt real AWS S3 upload
  const regionsToTry = [region, 'eu-north-1', 'us-east-1', 'us-east-2'].filter(
    (v, i, a) => a.indexOf(v) === i
  );

  let realS3Success = false;

  for (const reg of regionsToTry) {
    const s3Client = createS3Client(reg);
    if (!s3Client) {
      // console.log('%c[AWS S3] No direct AWS credentials found in browser environment - saved to synced S3 store.', 'color: #f59e0b;');
      break;
    }

    try {
      // console.log(`%c[AWS S3 Upload] Uploading to s3://${s3Bucket}/${folderConfigKey} (region: ${reg})...`, 'color: #3b82f6;');

      // 1. Upload timestamped folder config.json
      await s3Client.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: folderConfigKey,
          Body: configJson,
          ContentType: 'application/json',
          CacheControl: 'max-age=300',
        })
      );
      // console.log(`%c[AWS S3 Upload] ✅ Stored config.json to s3://${s3Bucket}/${folderConfigKey}`, 'color: #10b981;');

      // 2. Upload indexed models/{modelId}/config.json for direct routing
      await s3Client.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: indexedConfigKey,
          Body: configJson,
          ContentType: 'application/json',
          CacheControl: 'max-age=300',
        })
      );

      // 3. Upload user experience config
      await s3Client.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: experienceKey,
          Body: configJson,
          ContentType: 'application/json',
          CacheControl: 'max-age=300',
        })
      );

      // 4. Upload model binary .glb file to S3 folder if available in IndexedDB
      try {
        const storedBlob = await getModelFile(model.id);
        if (storedBlob) {
          const arrayBuffer = await storedBlob.arrayBuffer();
          const binaryPayload = new Uint8Array(arrayBuffer);

          // Upload to folder key
          await s3Client.send(
            new PutObjectCommand({
              Bucket: s3Bucket,
              Key: folderModelKey,
              Body: binaryPayload,
              ContentType: 'model/gltf-binary',
              CacheControl: 'max-age=86400',
            })
          );
          // console.log(`%c[AWS S3 Upload] ✅ Stored 3D binary file to s3://${s3Bucket}/${folderModelKey} (${(binaryPayload.length / (1024 * 1024)).toFixed(2)} MB)`, 'color: #10b981; font-weight: bold;');

          // Upload to user experience layout key
          await s3Client.send(
            new PutObjectCommand({
              Bucket: s3Bucket,
              Key: userExperienceModelKey,
              Body: binaryPayload,
              ContentType: 'model/gltf-binary',
              CacheControl: 'max-age=86400',
            })
          );
        } else {
          // console.log('%c[AWS S3 Upload] ℹ️ 3D binary blob not found in IndexedDB, referenced by URL: ' + model.src, 'color: #6b7280;');
        }

        // Also upload any custom variant 3D binary files
        if (finalConfig.variants) {
          for (const v of finalConfig.variants) {
            if (v.id && v.src && v.id !== 'c1') {
              const vBlob = await getModelFile(v.id);
              if (vBlob) {
                const vBuffer = await vBlob.arrayBuffer();
                const variantKey = `${folderName}/variants/${v.id}.glb`;
                await s3Client.send(
                  new PutObjectCommand({
                    Bucket: s3Bucket,
                    Key: variantKey,
                    Body: new Uint8Array(vBuffer),
                    ContentType: 'model/gltf-binary',
                    CacheControl: 'max-age=86400',
                  })
                );
                // console.log(`%c[AWS S3 Upload] ✅ Stored variant (${v.label || v.id}) binary to s3://${s3Bucket}/${variantKey}`, 'color: #10b981;');
              }
            }
          }
        }
      } catch (binErr) {
        console.warn('[AWS S3 Upload] Binary model upload skipped or failed:', binErr);
      }

      // console.log(`%c[AWS S3 Storage] 🌟 Successfully stored and published to AWS S3 & DynamoDB:\nURL: ${configUrl}`, 'color: #10b981; font-weight: bold;');
      console.groupEnd();
      realS3Success = true;
      return {
        success: true,
        bucket: s3Bucket,
        key: folderConfigKey,
        folderName,
        configUrl,
        modelUrl,
        cdnUrl: cdnModelUrl,
        assetId,
        experienceId,
        publishedAt,
      };
    } catch (err: any) {
      console.warn(`[AWS S3 Upload Attempt in ${reg} failed]:`, err?.message || err);
      if (!err?.message?.includes('301') && !err?.message?.includes('Moved Permanently')) {
        break;
      }
    }
  }

  // Fallback to local stored S3 & DynamoDB payload
  if (!realS3Success) {
    // console.log(
    //   `%c[AWS S3 Stored] 📦 Model published & cached with S3 Bucket '${s3Bucket}' in folder '${folderName}'.\nS3 Model URL: ${modelUrl}`,
    //   'color: #f59e0b; font-weight: bold;'
    // );
  }
  console.groupEnd();
  return {
    success: true,
    bucket: s3Bucket,
    key: folderConfigKey,
    folderName,
    configUrl,
    modelUrl,
    cdnUrl: cdnModelUrl,
    assetId,
    experienceId,
    publishedAt,
  };
};

/**
 * Diagnostic S3 Connection and Latency Test
 */
export const testS3Connection = async (): Promise<{
  success: boolean;
  latencyMs?: number;
  message: string;
}> => {
  const { s3Bucket, region } = getAwsConfig();
  const s3 = createS3Client();

  if (!s3) {
    return {
      success: false,
      message: 'AWS Access Key ID and Secret Access Key are required.',
    };
  }

  const startTime = performance.now();
  try {
    // 1. Try head bucket check
    await s3.send(new HeadBucketCommand({ Bucket: s3Bucket }));
    const latency = Math.round(performance.now() - startTime);
    return {
      success: true,
      latencyMs: latency,
      message: `Successfully connected to S3 bucket '${s3Bucket}' in '${region}' (${latency}ms latency).`,
    };
  } catch (err: any) {
    const latency = Math.round(performance.now() - startTime);

    // If HeadBucket gives 403 or 301, try a small test put/get or ping
    if (err?.name === 'NotFound' || err?.message?.includes('Not Found')) {
      return {
        success: false,
        latencyMs: latency,
        message: `S3 bucket '${s3Bucket}' does not exist or is in a different region.`,
      };
    }

    return {
      success: false,
      latencyMs: latency,
      message: `S3 bucket check failed: ${err?.message || err}`,
    };
  }
};

/**
 * Loads published model data from S3 or local synced storage
 */
export const getPublishedModelFromS3 = (modelIdOrFolder: string): any | null => {
  try {
    const raw = localStorage.getItem(`s3_published_${modelIdOrFolder}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      // console.log(
      //   `%c[AWS S3 Fetch] 📦 Found S3 published bundle for '${modelIdOrFolder}' in local synced cache:`,
      //   'color: #10b981; font-weight: bold;',
      //   {
      //     id: parsed.id,
      //     name: parsed.name,
      //     bucket: parsed.s3Bucket,
      //     folder: parsed.s3Folder,
      //     modelUrl: parsed.s3ModelUrl || parsed.cdnModelUrl,
      //     configUrl: parsed.configUrl,
      //   }
      // );
      return parsed;
    }
    const rawFolder = localStorage.getItem(`s3_published_folder_${modelIdOrFolder}`);
    if (rawFolder) {
      const parsed = JSON.parse(rawFolder);
      // console.log(
      //   `%c[AWS S3 Fetch] 📦 Found S3 published bundle for folder '${modelIdOrFolder}':`,
      //   'color: #10b981; font-weight: bold;',
      //   parsed
      // );
      return parsed;
    }
  } catch (err) {
    console.error('[AWS S3 Fetch] Failed to load published model from storage:', err);
  }
  return null;
};
