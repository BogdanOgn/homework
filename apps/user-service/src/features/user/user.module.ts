import { Module } from '@nestjs/common';
import { UserService } from './user.service.js';
import { UserController } from './user.controller.js';
import { UserRepository } from './user.repository.js';
import { TokenModule } from '@features/token/token.module.js';
import { ImagesModule } from '@features/images/images.module.js';
import { FilesModule } from '@providers/files/files.module.js';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { NOTIFICATION_SERVICE } from '@app/common';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: NOTIFICATION_SERVICE,
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'user-service',
            brokers: [process.env.KAFKA_BROKER ?? 'localhost:9092'],
          },
          producerOnlyMode: true,
          producer: {
            idempotent: true,
          },
          send: {
            acks: -1,
          },
        },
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
