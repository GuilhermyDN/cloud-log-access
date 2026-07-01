import { Router } from 'express';
import { z } from 'zod';
import { signToken } from '../auth/jwt';
import { findByUsername, verifyPassword } from '../auth/users';
import { authenticate } from '../auth/middleware';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  const { username, password } = parsed.data;
  const user = findByUsername(username);

  if (!user || !(await verifyPassword(user, password))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = signToken({ sub: user.id, username: user.username, role: user.role });
  return res.json({
    token,
    user: { id: user.id, username: user.username, role: user.role },
  });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

export default router;
