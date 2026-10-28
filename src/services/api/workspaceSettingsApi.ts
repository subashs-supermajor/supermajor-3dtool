import { WorkspaceSettingsRecord } from '../../types/aws';
import {
  saveWorkspaceSettingsToDynamo,
  getWorkspaceSettingsFromDynamo,
} from '../aws/dynamoService';

const PUBLISH_API_URL = ((import.meta as any).env?.VITE_PUBLISH_API_URL || '/api').replace(/\/+$/, '');

export interface SaveSettingsResponse {
  success: boolean;
  settings: WorkspaceSettingsRecord;
  dynamoSuccess?: boolean;
  source?: 'dynamodb' | 'local_fallback' | 'local_storage';
  warning?: string;
  error?: string;
}

export const workspaceSettingsApi = {
  /**
   * Fetch current workspace settings from backend DynamoDB (or local cache fallback)
   */
  async getSettings(workspaceId: string = 'default'): Promise<WorkspaceSettingsRecord> {
    try {
      const res = await fetch(`${PUBLISH_API_URL}/workspace-settings?workspaceId=${encodeURIComponent(workspaceId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.workspaceName) {
          return data as WorkspaceSettingsRecord;
        }
      }
    } catch (err) {
      console.warn('[workspaceSettingsApi] backend fetch error, trying client DynamoDB fallback:', err);
    }

    // Fallback to client-side DynamoDB / local cache
    const fallback = await getWorkspaceSettingsFromDynamo();
    if (fallback) return fallback;

    return {
      workspaceId: 'default',
      workspaceName: 'Aerobar Eyewear',
      workspaceSlug: 'aerobar',
      watermark: true,
      publicShare: true,
      embedDomains: [],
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
        { id: 'k1', name: 'Shopify Storefront WebXR', key: 'sm_live_8f7b2c9e10a4b3d7', created: '2026-08-12' },
      ],
      updatedAt: new Date().toISOString(),
      persistedInDynamo: false,
    };
  },

  /**
   * Save workspace settings to backend DynamoDB and sync local/client cache
   */
  async updateSettings(
    settings: Partial<WorkspaceSettingsRecord>,
    workspaceId: string = 'default'
  ): Promise<SaveSettingsResponse> {
    let backendResult: SaveSettingsResponse | null = null;

    try {
      const res = await fetch(`${PUBLISH_API_URL}/workspace-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, ...settings }),
      });

      if (res.ok) {
        backendResult = await res.json();
      }
    } catch (err) {
      console.warn('[workspaceSettingsApi] backend save error, falling back to direct DynamoDB client:', err);
    }

    // Also persist client-side
    const clientResult = await saveWorkspaceSettingsToDynamo(settings);

    if (backendResult && backendResult.success) {
      return {
        ...backendResult,
        dynamoSuccess: backendResult.dynamoSuccess || clientResult.dynamoSuccess,
      };
    }

    return {
      success: true,
      settings: clientResult.settings,
      dynamoSuccess: clientResult.dynamoSuccess,
      warning: clientResult.error ? `DynamoDB: ${clientResult.error}` : undefined,
    };
  },
};
