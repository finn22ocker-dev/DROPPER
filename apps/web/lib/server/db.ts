import 'server-only';
import { getPool } from '@dropindex/db';

export const db = () => getPool();
