import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { winstonConfig } from './common/logger/winston.config';
import helmet from 'helmet';
import morgan from 'morgan';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
  AppModule,
  {
    logger: winstonConfig,
  },
);

  app.useGlobalFilters(new HttpExceptionFilter());

  // HTTP Security Headers
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
  prefix: '/uploads',
});

  // CORS - Development
  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Morgan HTTP Request Logger
  app.use(
    morgan('combined', {
      stream: {
        write: (message: string) => {
          winstonConfig.log(message.trim());
        },
      },
    }),
  );

  // Global API Prefix
  app.setGlobalPrefix('api');

  const port = process.env.APP_PORT || 3000;

  await app.listen(port);

  winstonConfig.log(`Backend running at http://localhost:${port}`);
}

void bootstrap();
