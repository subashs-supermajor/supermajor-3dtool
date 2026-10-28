import {
  DynamoDBClient,
  PutItemCommand,
  GetItemCommand,
  DeleteItemCommand,
  ScanCommand,
  DescribeTableCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { ExperienceAssetRecord, ExperienceRecord, WorkspaceSettingsRecord } from '../../types/aws';
import { getAwsConfig } from './awsConfig';

export const createDynamoClient = (customRegion?: string): DynamoDBClient | null => {
  const { accessKeyId, secretAccessKey, region } = getAwsConfig();

  if (!accessKeyId || !secretAccessKey) {
    return null;
  }

  return new DynamoDBClient({
    region: customRegion || region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
};

const LOCAL_STORAGE_PREFIX = 'aws_dynamo_cache_';

const saveToLocalCache = (table: string, key: string, item: any) => {
  try {
    localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${table}_${key}`, JSON.stringify(item));
    const catalogKey = `${LOCAL_STORAGE_PREFIX}${table}_catalog`;
    const catalogRaw = localStorage.getItem(catalogKey) || '[]';
    const catalog: any[] = JSON.parse(catalogRaw);
    const existingIndex = catalog.findIndex((i: any) => i.id === key || i.assetId === key || i.experienceId === key);
    if (existingIndex >= 0) {
      catalog[existingIndex] = item;
    } else {
      catalog.unshift(item);
    }
    localStorage.setItem(catalogKey, JSON.stringify(catalog));
  } catch (err) {
    console.warn('Local DynamoDB cache write failed:', err);
  }
};

const getFromLocalCache = (table: string, key: string): any | null => {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${table}_${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const listFromLocalCache = (table: string): any[] => {
  try {
    const catalogRaw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${table}_catalog`) || '[]';
    return JSON.parse(catalogRaw);
  } catch {
    return [];
  }
};

/**
 * ----------------------------------------------------------------------------------
 * DynamoDB: experience-assets table operations
 * ----------------------------------------------------------------------------------
 */

export const saveAssetMetadata = async (
  asset: ExperienceAssetRecord
): Promise<{ success: boolean; asset: ExperienceAssetRecord; error?: string }> => {
  const { dynamoAssetsTable } = getAwsConfig();
  const client = createDynamoClient();

  // Always save to local cache for instant zero-latency lookup and offline persistence
  saveToLocalCache(dynamoAssetsTable, asset.assetId, asset);

  if (!client) {
    return { success: true, asset };
  }

  try {
    const marshalledItem = marshall(asset, {
      removeUndefinedValues: true,
      convertClassInstanceToMap: true,
    });

    await client.send(
      new PutItemCommand({
        TableName: dynamoAssetsTable,
        Item: marshalledItem,
      })
    );

    // console.log(`[DynamoDB] Asset metadata saved to table '${dynamoAssetsTable}' (assetId: ${asset.assetId})`);
    return { success: true, asset };
  } catch (err: any) {
    console.warn(`[DynamoDB] Failed to save asset ${asset.assetId} to ${dynamoAssetsTable}:`, err?.message || err);
    return { success: false, asset, error: err?.message || String(err) };
  }
};

export const getAssetMetadata = async (
  assetId: string
): Promise<ExperienceAssetRecord | null> => {
  const { dynamoAssetsTable } = getAwsConfig();
  const client = createDynamoClient();

  if (!client) {
    return getFromLocalCache(dynamoAssetsTable, assetId);
  }

  try {
    const res = await client.send(
      new GetItemCommand({
        TableName: dynamoAssetsTable,
        Key: marshall({ assetId }),
      })
    );

    if (res.Item) {
      const record = unmarshall(res.Item) as ExperienceAssetRecord;
      saveToLocalCache(dynamoAssetsTable, assetId, record);
      return record;
    }
  } catch (err) {
    console.warn(`[DynamoDB] getAssetMetadata fallback to cache:`, err);
  }

  return getFromLocalCache(dynamoAssetsTable, assetId);
};

export const deleteAssetMetadata = async (assetId: string): Promise<boolean> => {
  const { dynamoAssetsTable } = getAwsConfig();
  const client = createDynamoClient();

  try {
    localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${dynamoAssetsTable}_${assetId}`);
    const catalog = listFromLocalCache(dynamoAssetsTable).filter((a) => a.assetId !== assetId);
    localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${dynamoAssetsTable}_catalog`, JSON.stringify(catalog));
  } catch {}

  if (!client) return true;

  try {
    await client.send(
      new DeleteItemCommand({
        TableName: dynamoAssetsTable,
        Key: marshall({ assetId }),
      })
    );
    return true;
  } catch (err) {
    console.warn('[DynamoDB] deleteAssetMetadata error:', err);
    return false;
  }
};

/**
 * ----------------------------------------------------------------------------------
 * DynamoDB: experiences table operations
 * ----------------------------------------------------------------------------------
 */

export const saveExperienceRecord = async (
  experience: ExperienceRecord
): Promise<{ success: boolean; experience: ExperienceRecord; error?: string }> => {
  const { dynamoExperiencesTable } = getAwsConfig();
  const client = createDynamoClient();

  // Always update local cache
  saveToLocalCache(dynamoExperiencesTable, experience.experienceId, experience);

  if (!client) {
    return { success: true, experience };
  }

  try {
    const marshalledItem = marshall(experience, {
      removeUndefinedValues: true,
      convertClassInstanceToMap: true,
    });

    await client.send(
      new PutItemCommand({
        TableName: dynamoExperiencesTable,
        Item: marshalledItem,
      })
    );

    // console.log(
    //   `[DynamoDB] Experience record saved to table '${dynamoExperiencesTable}' (experienceId: ${experience.experienceId})`
    // );
    return { success: true, experience };
  } catch (err: any) {
    console.warn(
      `[DynamoDB] Failed to save experience ${experience.experienceId} to ${dynamoExperiencesTable}:`,
      err?.message || err
    );
    return { success: false, experience, error: err?.message || String(err) };
  }
};

export const getExperienceRecord = async (
  experienceId: string
): Promise<ExperienceRecord | null> => {
  const { dynamoExperiencesTable } = getAwsConfig();
  const client = createDynamoClient();

  if (!client) {
    return getFromLocalCache(dynamoExperiencesTable, experienceId);
  }

  try {
    const res = await client.send(
      new GetItemCommand({
        TableName: dynamoExperiencesTable,
        Key: marshall({ experienceId }),
      })
    );

    if (res.Item) {
      const record = unmarshall(res.Item) as ExperienceRecord;
      saveToLocalCache(dynamoExperiencesTable, experienceId, record);
      return record;
    }
  } catch (err) {
    console.warn(`[DynamoDB] getExperienceRecord fallback to cache:`, err);
  }

  return getFromLocalCache(dynamoExperiencesTable, experienceId);
};

export const listAllCachedExperiences = (): ExperienceRecord[] => {
  const { dynamoExperiencesTable } = getAwsConfig();
  return listFromLocalCache(dynamoExperiencesTable);
};

export const listAllCachedAssets = (): ExperienceAssetRecord[] => {
  const { dynamoAssetsTable } = getAwsConfig();
  return listFromLocalCache(dynamoAssetsTable);
};

export const deleteExperienceRecord = async (experienceId: string): Promise<boolean> => {
  const { dynamoExperiencesTable } = getAwsConfig();
  const client = createDynamoClient();

  try {
    localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${dynamoExperiencesTable}_${experienceId}`);
    const catalog = listFromLocalCache(dynamoExperiencesTable).filter((e) => e.experienceId !== experienceId);
    localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${dynamoExperiencesTable}_catalog`, JSON.stringify(catalog));
  } catch {}

  if (!client) return true;

  try {
    await client.send(
      new DeleteItemCommand({
        TableName: dynamoExperiencesTable,
        Key: marshall({ experienceId }),
      })
    );
    return true;
  } catch (err) {
    console.warn('[DynamoDB] deleteExperienceRecord error:', err);
    return false;
  }
};

/**
 * ----------------------------------------------------------------------------------
 * DynamoDB: Workspace Settings persistence
 * ----------------------------------------------------------------------------------
 */

export const saveWorkspaceSettingsToDynamo = async (
  settings: Partial<WorkspaceSettingsRecord>
): Promise<{ success: boolean; settings: WorkspaceSettingsRecord; dynamoSuccess: boolean; error?: string }> => {
  const { dynamoExperiencesTable } = getAwsConfig();
  const client = createDynamoClient();

  const fullSettings: WorkspaceSettingsRecord = {
    workspaceId: 'default',
    workspaceName: settings.workspaceName || 'Aerobar Eyewear',
    workspaceSlug: settings.workspaceSlug || 'aerobar',
    watermark: settings.watermark ?? true,
    publicShare: settings.publicShare ?? true,
    embedDomains: settings.embedDomains || [],
    budgets: settings.budgets || {
      Eyewear: 50000,
      Watches: 75000,
      Jewelry: 60000,
      Handbags: 45000,
      Footwear: 80000,
      Other: 50000,
    },
    maxFileSize: settings.maxFileSize || 25,
    brandTheme: settings.brandTheme || 'Adaptive Light',
    apiKeys: settings.apiKeys || [
      { id: 'k1', name: 'Shopify Storefront WebXR', key: 'sm_live_8f7b2c9e10a4b3d7', created: '2026-08-12' },
    ],
    updatedAt: new Date().toISOString(),
    persistedInDynamo: false,
    ...settings,
  };

  // Local storage cache write
  saveToLocalCache(dynamoExperiencesTable, 'workspace_settings', fullSettings);

  if (!client) {
    return { success: true, settings: fullSettings, dynamoSuccess: false };
  }

  try {
    const itemToSave = {
      ...fullSettings,
      id: `workspace_${fullSettings.workspaceId}`,
      pk: `WORKSPACE#${fullSettings.workspaceId}`,
      sk: 'SETTINGS',
      experienceId: `workspace_${fullSettings.workspaceId}`,
    };

    const marshalled = marshall(itemToSave, {
      removeUndefinedValues: true,
      convertClassInstanceToMap: true,
    });

    await client.send(
      new PutItemCommand({
        TableName: dynamoExperiencesTable,
        Item: marshalled,
      })
    );

    fullSettings.persistedInDynamo = true;
    saveToLocalCache(dynamoExperiencesTable, 'workspace_settings', fullSettings);
    return { success: true, settings: fullSettings, dynamoSuccess: true };
  } catch (err: any) {
    console.warn(`[DynamoDB] Failed to save workspace settings to ${dynamoExperiencesTable}:`, err?.message || err);
    return { success: true, settings: fullSettings, dynamoSuccess: false, error: err?.message || String(err) };
  }
};

export const getWorkspaceSettingsFromDynamo = async (): Promise<WorkspaceSettingsRecord | null> => {
  const { dynamoExperiencesTable } = getAwsConfig();
  const client = createDynamoClient();

  const cached = getFromLocalCache(dynamoExperiencesTable, 'workspace_settings');

  if (!client) {
    return cached;
  }

  const candidateKeys = [
    { workspaceId: 'default' },
    { id: 'workspace_default' },
    { pk: 'WORKSPACE#default' },
    { experienceId: 'workspace_default' },
  ];

  for (const key of candidateKeys) {
    try {
      const res = await client.send(
        new GetItemCommand({
          TableName: dynamoExperiencesTable,
          Key: marshall(key),
        })
      );

      if (res.Item) {
        const item = unmarshall(res.Item) as any;
        const record: WorkspaceSettingsRecord = {
          workspaceId: item.workspaceId || 'default',
          workspaceName: item.workspaceName || 'Aerobar Eyewear',
          workspaceSlug: item.workspaceSlug || 'aerobar',
          watermark: item.watermark ?? true,
          publicShare: item.publicShare ?? true,
          embedDomains: item.embedDomains || [],
          budgets: item.budgets || {},
          maxFileSize: item.maxFileSize || 25,
          brandTheme: item.brandTheme || 'Adaptive Light',
          apiKeys: item.apiKeys || [],
          updatedAt: item.updatedAt || new Date().toISOString(),
          persistedInDynamo: true,
        };
        saveToLocalCache(dynamoExperiencesTable, 'workspace_settings', record);
        return record;
      }
    } catch {
      continue;
    }
  }

  return cached;
};

/**
 * ----------------------------------------------------------------------------------
 * Diagnostic & Connection Test
 * ----------------------------------------------------------------------------------
 */

export const testDynamoConnection = async (): Promise<{
  success: boolean;
  latencyMs?: number;
  message: string;
  tables?: { experiences: boolean; assets: boolean };
}> => {
  const { dynamoExperiencesTable, dynamoAssetsTable, region } = getAwsConfig();
  const client = createDynamoClient();

  if (!client) {
    return {
      success: false,
      message: 'AWS Access Key ID and Secret Access Key are required to connect to DynamoDB.',
    };
  }

  const startTime = performance.now();
  const tableStatus = { experiences: false, assets: false };

  try {
    // 1. Check experiences table
    try {
      await client.send(new DescribeTableCommand({ TableName: dynamoExperiencesTable }));
      tableStatus.experiences = true;
    } catch (e: any) {
      console.warn(`[DynamoDB Test] Table ${dynamoExperiencesTable} check:`, e?.message);
    }

    // 2. Check assets table
    try {
      await client.send(new DescribeTableCommand({ TableName: dynamoAssetsTable }));
      tableStatus.assets = true;
    } catch (e: any) {
      console.warn(`[DynamoDB Test] Table ${dynamoAssetsTable} check:`, e?.message);
    }

    const latency = Math.round(performance.now() - startTime);

    if (tableStatus.experiences || tableStatus.assets) {
      return {
        success: true,
        latencyMs: latency,
        message: `Connected to DynamoDB (${region}) in ${latency}ms. Verified tables: ${[
          tableStatus.experiences ? dynamoExperiencesTable : '',
          tableStatus.assets ? dynamoAssetsTable : '',
        ]
          .filter(Boolean)
          .join(', ')}.`,
        tables: tableStatus,
      };
    }

    // Try a lightweight query/scan test
    await client.send(
      new ScanCommand({
        TableName: dynamoExperiencesTable,
        Limit: 1,
      })
    );

    return {
      success: true,
      latencyMs: latency,
      message: `DynamoDB service is reachable (${latency}ms). Ready for experience persistence.`,
      tables: { experiences: true, assets: true },
    };
  } catch (err: any) {
    const latency = Math.round(performance.now() - startTime);
    return {
      success: false,
      latencyMs: latency,
      message: `DynamoDB connection check failed: ${err?.message || err}`,
      tables: tableStatus,
    };
  }
};
