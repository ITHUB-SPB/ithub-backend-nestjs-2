import { resolve } from 'node:path';
import express from 'express';
import { NestFactory } from '@nestjs/core';
import { ValidationError } from 'class-validator';
import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().use('/uploads', express.static(resolve('uploads')));
  app.use((request: { headers: { authorization?: string } }, _response: unknown, next: () => void) => {
    const authorization = request.headers.authorization;
    if (authorization?.match(/^Token\s+/i)) request.headers.authorization = authorization.replace(/^Token\s+/i, 'Bearer ');
    next();
  });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (validationErrors: ValidationError[]) => {
      const errors: Record<string, string[]> = {};
      const addErrors = (items: ValidationError[]) => {
        for (const item of items) {
          if (item.children?.length) { addErrors(item.children); continue; }
          const message = item.value === '' || item.value === null || item.value === undefined ? "can't be blank" : Object.values(item.constraints ?? {})[0] ?? 'is invalid';
          errors[item.property] ??= [];
          if (!errors[item.property].includes(message)) errors[item.property].push(message);
        }
      };
      addErrors(validationErrors);
      return new UnprocessableEntityException({ errors });
    },
  }));

  const config = new DocumentBuilder()
    .setTitle('Realworld example')
    .setDescription('Realworld API docs')
    .addBearerAuth({ type: 'http', bearerFormat: 'JWT', scheme: 'Bearer', in: 'Header' }, 'JWT')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
  await app.listen(Number(process.env.PORT ?? 3000));
}

await bootstrap();
