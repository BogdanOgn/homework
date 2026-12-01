import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ClsService } from 'nestjs-cls';
import { SerializedRequest, SerializedResponse } from 'pino-std-serializers';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ClsService],
      useFactory: (clsService: ClsService) => ({
        pinoHttp: {
          genReqId: () => clsService.getId(),
          quietReqLogger: true,
          transport: {
            target: 'pino-pretty',
          },
          serializers: {
            req: (req: SerializedRequest) => ({
              id: req.id,
              method: req.method,
              path: req.url.split('?', 1)[0],
            }),
            res: (res: SerializedResponse) => ({ statusCode: res.statusCode }),
          },
        },
      }),
    }),
  ],
})
export class AppLoggerModule {}
