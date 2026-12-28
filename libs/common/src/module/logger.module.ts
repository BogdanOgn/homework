import { DynamicModule, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { CLS_REQ, ClsService } from 'nestjs-cls';
import { SerializedRequest, SerializedResponse } from 'pino-std-serializers';

@Module({})
export class AppLoggerModule {
  static forRoot(serviceName: string): DynamicModule {
    return {
      module: AppLoggerModule,
      imports: [
        LoggerModule.forRootAsync({
          inject: [ClsService],
          useFactory: (clsService: ClsService) => ({
            pinoHttp: {
              genReqId: () => clsService.getId(),
              mixin: () => {
                const reqId = clsService.getId();
                return reqId && !clsService.has(CLS_REQ) ? { reqId } : {};
              },
              quietReqLogger: true,
              transport: {
                targets: [
                  { target: 'pino-pretty' },
                  {
                    target: 'pino/file',
                    options: {
                      destination: `logs/${serviceName}.log`,
                      mkdir: true,
                    },
                  },
                ],
              },
              serializers: {
                req: (req: SerializedRequest) => ({
                  id: req.id,
                  method: req.method,
                  path: req.url.split('?', 1)[0],
                }),
                res: (res: SerializedResponse) => ({
                  statusCode: res.statusCode,
                }),
              },
            },
          }),
        }),
      ],
    };
  }
}
