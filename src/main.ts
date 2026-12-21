import {
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    routeResolutionStrategy: 'specificity',
    routeConflictPolicy: { duplicate: 'error', shadow: 'error' },
  });

  app.use(
    (
      request: { headers: Record<string, string | undefined> },
      _response: unknown,
      next: () => void,
    ) => {
      const authorization = request.headers.authorization;
      if (authorization?.toLowerCase().startsWith('token ')) {
        request.headers.authorization = 'Bearer ' + authorization.slice(6);
      }
      next();
    },
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (validationErrors) => {
        const errors: Record<string, string[]> = {};

        const collect = (items: typeof validationErrors) => {
          for (const error of items) {
            if (error.constraints) {
              errors[error.property] = Object.values(error.constraints);
            }
            if (error.children?.length) collect(error.children);
          }
        };

        collect(validationErrors);
        return new UnprocessableEntityException({ errors });
      },
    }),
  );

  mkdirSync(join(process.cwd(), 'uploads', 'avatars'), { recursive: true });
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' });

  app.enableCsrfProtection();

  const config = new DocumentBuilder()
    .setTitle('Realworld example')
    .setDescription('Realworld API docs')
    .addBearerAuth(
      {
        type: 'http',
        bearerFormat: 'JWT',
        scheme: 'Bearer',
        in: 'Header',
      },
      'JWT',
    )
    .setVersion('1.0')
    .build();

  const documentFactory = () =>
    SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);

  const url = await app.getUrl();
  console.log(`${url}/docs`);
}

await bootstrap();