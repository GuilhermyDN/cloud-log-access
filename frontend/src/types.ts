export type Role = 'admin' | 'viewer';

export interface User {
  id: string;
  username: string;
  role: Role;
}

export interface LogFile {
  key: string;
  size: number;
  lastModified: string | null;
}

export interface PresignResponse {
  url: string;
  expiresInSeconds: number;
  expiresAt: string;
}
