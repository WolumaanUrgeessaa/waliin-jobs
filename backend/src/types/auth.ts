import type { UserRole } from '../generated/prisma/client.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  photoUrl: string | null;
}
