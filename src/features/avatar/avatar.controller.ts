import {
  Controller,
  FileTypeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthorizedUserData } from '@auth/decorators/authorized-user-data.decorator.js';
import {
  ApiAvatarUpload,
  ApiAvatarDelete,
  ApiAvatarFindAll,
  ApiAvatarRestore,
} from './decorators/api-avatar.decorator.js';
import type { IUploadedMulterFile } from '@providers/files/s3/interfaces/upload-file.interface.js';
import { AvatarService } from './avatar.service.js';
import { UploadAvatarResponse } from './types/avatar.types.js';
import { AvatarFiltersDto } from './dto/avatar-filters.dto.js';

@ApiTags('Avatar')
@Controller('user')
export class AvatarController {
  constructor(private readonly avatarService: AvatarService) {}

  @ApiAvatarUpload()
  async avatarUpload(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new FileTypeValidator({
            fileType: /^image\/(jpeg|png)$/,
            overrideMimeType: true,
          }),
        ],
      }),
    )
    file: IUploadedMulterFile,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UploadAvatarResponse> {
    return await this.avatarService.avatarUpload(file, userId);
  }

  @ApiAvatarDelete()
  async avatarDelete(
    @Param('avatarId', ParseUUIDPipe) avatarId: string,
    @AuthorizedUserData('id', ParseUUIDPipe) userId: string,
  ): Promise<string> {
    return this.avatarService.avatarSoftDelete(avatarId, userId);
  }

  @ApiAvatarRestore()
  async avatarRestore(
    @Param('avatarId', ParseUUIDPipe) avatarId: string,
    @AuthorizedUserData('id', ParseUUIDPipe) userId: string,
  ): Promise<UploadAvatarResponse> {
    return await this.avatarService.avatarRestore(avatarId, userId);
  }

  @ApiAvatarFindAll()
  async avatarFindAll(
    @Query() filters: AvatarFiltersDto,
    @Param('userId', ParseUUIDPipe) userId: string,
    @AuthorizedUserData('id') currentUserId: string,
  ): Promise<UploadAvatarResponse[]> {
    return await this.avatarService.avatarFindAll({
      userId,
      currentUserId,
      filters,
    });
  }
}
