import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config';
import type { Role } from './users';

export interface TokenPayload {
  sub: string;
  username: string;
  role: Role;
}

export function signToken(payload: TokenPayload): string {
  const options: SignOptions = { expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'] };
  return jwt.sign(payload, config.jwt.secret, options);
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, config.jwt.secret) as TokenPayload;
}
