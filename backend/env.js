// Load backend/.env, then frontend/.env (VITE_ fallbacks), regardless of the process working directory.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(backendDir, '.env') });
dotenv.config({ path: join(backendDir, '..', 'frontend', '.env') });

// Populate standard AWS env vars from VITE_ prefixes if not set
if (!process.env.AWS_ACCESS_KEY_ID && process.env.VITE_AWS_ACCESS_KEY_ID) {
  process.env.AWS_ACCESS_KEY_ID = process.env.VITE_AWS_ACCESS_KEY_ID;
}
if (!process.env.AWS_SECRET_ACCESS_KEY && process.env.VITE_AWS_SECRET_ACCESS_KEY) {
  process.env.AWS_SECRET_ACCESS_KEY = process.env.VITE_AWS_SECRET_ACCESS_KEY;
}
if (!process.env.AWS_REGION && process.env.VITE_AWS_REGION) {
  process.env.AWS_REGION = process.env.VITE_AWS_REGION;
}
if (!process.env.S3_BUCKET && process.env.VITE_AWS_S3_BUCKET) {
  process.env.S3_BUCKET = process.env.VITE_AWS_S3_BUCKET;
}
if (!process.env.DYNAMODB_SETTINGS_TABLE && process.env.VITE_AWS_DYNAMODB_EXPERIENCES_TABLE) {
  process.env.DYNAMODB_SETTINGS_TABLE = process.env.VITE_AWS_DYNAMODB_EXPERIENCES_TABLE;
}
