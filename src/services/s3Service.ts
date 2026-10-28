/**
 * AWS S3 & DynamoDB Service Module for SuperMajor 3D
 * Re-exports the unified AWS services for 3D model uploads, S3 asset distribution, and DynamoDB experience metadata.
 */

export * from './aws/awsConfig';
export * from './aws/dynamoService';
export * from './aws/s3Service';

import {
  uploadPublishedExperienceToAws,
  createUploadUrl,
  testS3Connection,
  getPublishedModelFromS3,
  formatS3Folder,
  createS3Client,
} from './aws/s3Service';
import { getAwsConfig } from './aws/awsConfig';
import {
  saveAssetMetadata,
  getAssetMetadata,
  saveExperienceRecord,
  getExperienceRecord,
  testDynamoConnection,
} from './aws/dynamoService';

// Alias for backward compatibility
export const uploadPublishedModelToS3 = uploadPublishedExperienceToAws;
export const getS3Config = getAwsConfig;

export {
  createUploadUrl,
  testS3Connection,
  getPublishedModelFromS3,
  formatS3Folder,
  createS3Client,
  saveAssetMetadata,
  getAssetMetadata,
  saveExperienceRecord,
  getExperienceRecord,
  testDynamoConnection,
};
