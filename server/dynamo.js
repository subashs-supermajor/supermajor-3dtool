import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DynamoDBClient,
  PutItemCommand,
  GetItemCommand,
  DescribeTableCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, 'data');
const SETTINGS_FILE = join(DATA_DIR, 'workspace-settings.json');

const region = process.env.AWS_REGION || process.env.VITE_AWS_REGION || 'eu-north-1';
const accessKeyId = process.env.AWS_ACCESS_KEY_ID || process.env.VITE_AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || process.env.VITE_AWS_SECRET_ACCESS_KEY;
export const DYNAMO_TABLE =
  process.env.DYNAMODB_SETTINGS_TABLE ||
  process.env.VITE_AWS_DYNAMODB_EXPERIENCES_TABLE ||
  'supermajor-ModelTracking';

const hasCreds = Boolean(accessKeyId && secretAccessKey);

export const dynamo = hasCreds
  ? new DynamoDBClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    })
  : null;

// Default workspace settings blueprint
const DEFAULT_SETTINGS = {
  workspaceId: 'default',
  workspaceName: 'Aerobar Eyewear',
  workspaceSlug: 'aerobar',
  watermark: true,
  publicShare: true,
  embedDomains: ['aerobar.com', 'shop.aerobar.com'],
  budgets: {
    Eyewear: 50000,
    Watches: 75000,
    Jewelry: 60000,
    Handbags: 45000,
    Footwear: 80000,
    Other: 50000,
  },
  maxFileSize: 25,
  brandTheme: 'Adaptive Light',
  apiKeys: [
    {
      id: 'k1',
      name: 'Shopify Storefront WebXR',
      key: 'sm_live_8f7b2c9e10a4b3d7',
      created: '2026-08-12',
    },
  ],
  updatedAt: new Date().toISOString(),
  persistedInDynamo: false,
};

// Fallback local file storage
function readFromFile() {
  try {
    if (existsSync(SETTINGS_FILE)) {
      const raw = readFileSync(SETTINGS_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[dynamo local cache] read failed:', err?.message || err);
  }
  return { ...DEFAULT_SETTINGS };
}

function writeToFile(data) {
  try {
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
    }
    writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[dynamo local cache] write failed:', err?.message || err);
  }
}

/**
 * Fetch workspace settings: checks DynamoDB first, falls back to local cache.
 */
export async function getWorkspaceSettings(workspaceId = 'default') {
  const localData = readFromFile();

  if (!dynamo) {
    return { ...localData, persistedInDynamo: false, source: 'local_storage' };
  }

  // Try candidate partition keys in case of various schema definitions
  const candidateKeys = [
    { workspaceId },
    { id: `workspace_${workspaceId}` },
    { pk: `WORKSPACE#${workspaceId}` },
    { experienceId: `workspace_${workspaceId}` },
  ];

  for (const key of candidateKeys) {
    try {
      const res = await dynamo.send(
        new GetItemCommand({
          TableName: DYNAMO_TABLE,
          Key: marshall(key),
        })
      );

      if (res.Item) {
        const item = unmarshall(res.Item);
        const merged = { ...localData, ...item, persistedInDynamo: true, source: 'dynamodb' };
        writeToFile(merged);
        return merged;
      }
    } catch (err) {
      // IAM permission error or key mismatch — try next candidate or proceed to fallback
      if (err.name === 'ValidationException') continue;
      // Not authorized or networking issue
      break;
    }
  }

  return { ...localData, persistedInDynamo: false, source: 'local_fallback' };
}

/**
 * Save workspace settings to DynamoDB (and local backup cache).
 */
export async function saveWorkspaceSettings(settings, workspaceId = 'default') {
  const now = new Date().toISOString();
  const merged = {
    ...readFromFile(),
    ...settings,
    workspaceId,
    // Universal keys for DynamoDB schema compatibility
    id: `workspace_${workspaceId}`,
    pk: `WORKSPACE#${workspaceId}`,
    sk: 'SETTINGS',
    experienceId: `workspace_${workspaceId}`,
    updatedAt: now,
  };

  // 1. Always save to local cache
  writeToFile(merged);

  // 2. Persist to DynamoDB if client is available
  if (dynamo) {
    try {
      const marshalled = marshall(merged, {
        removeUndefinedValues: true,
        convertClassInstanceToMap: true,
      });

      await dynamo.send(
        new PutItemCommand({
          TableName: DYNAMO_TABLE,
          Item: marshalled,
        })
      );

      // console.log(`[DynamoDB] Workspace settings saved successfully to '${DYNAMO_TABLE}'`);
      merged.persistedInDynamo = true;
      merged.source = 'dynamodb';
      writeToFile(merged);
      return { success: true, settings: merged, dynamoSuccess: true };
    } catch (err) {
      console.warn(`[DynamoDB] Save to '${DYNAMO_TABLE}' failed:`, err?.message || err);
      return {
        success: true,
        settings: { ...merged, persistedInDynamo: false },
        dynamoSuccess: false,
        warning: `Saved locally. DynamoDB sync notice: ${err?.message || 'Access Denied'}`,
      };
    }
  }

  return {
    success: true,
    settings: { ...merged, persistedInDynamo: false },
    dynamoSuccess: false,
    warning: 'Saved locally. DynamoDB client is not configured with AWS credentials.',
  };
}

/**
 * Test connection to DynamoDB
 */
export async function testDynamoDb() {
  if (!dynamo) {
    return { ok: false, error: 'No AWS credentials configured for DynamoDB' };
  }
  try {
    await dynamo.send(new DescribeTableCommand({ TableName: DYNAMO_TABLE }));
    return { ok: true, table: DYNAMO_TABLE, region };
  } catch (err) {
    return { ok: false, table: DYNAMO_TABLE, region, error: err?.message || String(err) };
  }
}
