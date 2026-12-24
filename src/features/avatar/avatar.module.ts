import { Module } from '@nestjs/common';
import { UserModule } from '@features/user/user.module.js';
import { ImagesModule } from '@features/images/images.module.js';
import { AvatarService } from './avatar.service.js';
import { AvatarRepository } from './avatar.repository.js';
import { AvatarController } from './avatar.controller.js';

@Module({
  imports: [UserModule, ImagesModule],
  controllers: [AvatarController],
  providers: [AvatarService, AvatarRepository],
  exports: [AvatarService],
})
export class AvatarModule {}
