import { Module } from '@nestjs/common';
import { UserService } from './user.service.js';
import { UserController } from './user.controller.js';
import { UserRepository } from './user.repository.js';
import { TokenModule } from '@features/token/token.module.js';
import { ImagesModule } from '@features/images/images.module.js';
import { FilesModule } from '@providers/files/files.module.js';
import { ClientsModule, Transport } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { kafkaConfig, NOTIFICATION_SERVICE } from '@app/common';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: NOTIFICATION_SERVICE,
        inject: [kafkaConfig.KEY],
        useFactory: ({ brokers }: ConfigType<typeof kafkaConfig>) => ({
          transport: Transport.KAFKA,
          options: {
            client: { clientId: 'user-service', brokers },
            producerOnlyMode: true,
            producer: { idempotent: true },
            send: { acks: -1 },
          },
        }),
      },
    ]),
    TokenModule,
    ImagesModule,
    FilesModule,
  ],
  controllers: [UserController],
  providers: [UserService, UserRepository],
  exports: [UserService],
})
export class UserModule {}
