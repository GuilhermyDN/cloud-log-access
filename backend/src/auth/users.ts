import bcrypt from 'bcryptjs';

export type Role = 'admin' | 'viewer';

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  role: Role;
}

const seed: Array<{ username: string; password: string; role: Role }> = [
  { username: 'admin', password: 'admin123', role: 'admin' },
  { username: 'viewer', password: 'viewer123', role: 'viewer' },
];

const users: User[] = seed.map((entry, index) => ({
  id: String(index + 1),
  username: entry.username,
  passwordHash: bcrypt.hashSync(entry.password, 10),
  role: entry.role,
}));

export function findByUsername(username: string): User | undefined {
  return users.find((user) => user.username === username);
}

export async function verifyPassword(user: User, password: string): Promise<boolean> {
  return bcrypt.compare(password, user.passwordHash);
}
