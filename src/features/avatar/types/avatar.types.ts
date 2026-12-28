import type { Avatar } from '@generated/prisma/client.js';
import { AvatarFiltersDto } from '../dto/avatar-filters.dto.js';

export type UploadAvatarResponse = Avatar;

export type DeletedAvatarPaths = {
  Key: string;
  id: string;
  cleanupStartedAt: Date;
};

export type FindAllAvatarsProps = {
  userId: string;
  currentUserId?: string;
  filters?: AvatarFiltersDto;
};

export type AvatarUploadResult =
  | UploadAvatarResponse
  | { hasLimit: true }
  | { isConflict: true }
  | { userNotFound: true };

export type AvatarRestoreResult =
  | UploadAvatarResponse
  | { hasLimit: true }
  | { isConflict: true }
  | { avatarNotFound: true }
  | { userNotFound: true };
