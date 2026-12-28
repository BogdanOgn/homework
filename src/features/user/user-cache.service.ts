import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { UserResponse } from './types/user.types.js';
import type { UsersFiltersDto } from './dto/users-filters.dto.js';
import type { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import type { UsersListResponseDto } from './dto/users-list-response.dto.js';

const LIST_VERSION_KEY = 'user:list';
const CACHE_TTL_MS = 30_000;
const CACHE_VERSION_TTL_MS = 60_000;

@Injectable()
export class UserCacheService {
  private readonly logger = new Logger(UserCacheService.name);

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  async getList(
    kind: 'users' | 'activeUsers',
    filters: UsersFiltersDto | UserActiveFiltersDto,
    load: () => Promise<UsersListResponseDto>,
  ): Promise<UsersListResponseDto> {
    const version = await this.getVersion(LIST_VERSION_KEY);
    const key = `${kind}:${version}:${JSON.stringify(filters)}`;
    const cached = await this.cache.get<UsersListResponseDto>(key);
    if (cached) return cached;

    const users = await load();
    await this.cache.set(key, users, CACHE_TTL_MS);
    return users;
  }

  async getProfile(
    id: string,
    load: () => Promise<UserResponse | null>,
  ): Promise<Omit<UserResponse, 'role'> | null> {
    const version = await this.getVersion(this.profileVersionKey(id));
    const key = `user:${id}:${version}`;
    const cached = await this.cache.get<Omit<UserResponse, 'role'>>(key);
    if (cached) return cached;

    const user = await load();
    if (!user) return null;
    const { role: _role, ...profile } = user;
    await this.cache.set(key, profile, CACHE_TTL_MS);
    return profile;
  }

  async invalidate(...userIds: string[]): Promise<void> {
    try {
      await Promise.all([
        this.cache.set(LIST_VERSION_KEY, randomUUID(), CACHE_VERSION_TTL_MS),
        ...userIds.map((id) =>
          this.cache.set(
            this.profileVersionKey(id),
            randomUUID(),
            CACHE_VERSION_TTL_MS,
          ),
        ),
      ]);
    } catch (error: unknown) {
      this.logger.warn({ userIds, error }, 'Failed to invalidate user cache');
    }
  }

  private profileVersionKey(id: string): string {
    return `user:${id}:version`;
  }

  private async getVersion(key: string): Promise<string> {
    const version = await this.cache.get<string>(key);

    if (version) return version;

    const newVersion = randomUUID();

    await this.cache.set(key, newVersion, CACHE_VERSION_TTL_MS);

    return newVersion;
  }
}
