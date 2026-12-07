import { NestFactory } from '@nestjs/core';
import { ValidationPipe, ExceptionFilter, Catch, ArgumentsHost, BadRequestException
} from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ValidationErrorMessage } from './common/validation.enum.js';

@Catch(BadRequestException)
export class ValidationExceptionFilter implements ExceptionFilter {
    catch(exception: BadRequestException, host: ArgumentsHost) {
        const response = host.switchToHttp().getResponse();
        const request = host.switchToHttp().getRequest();

        const errors: Record<string, string[]> = {};

        const user = request.body?.user;

        if (request.url.startsWith('/api/users')) {
            const fields = request.url.includes('/login')
                ? ['email', 'password']
                : ['username', 'email', 'password'];

            for (const field of fields) {
                const value = user?.[field];

                if (typeof value !== 'string' || value.trim() === '') {
                    errors[field] = [ValidationErrorMessage.REQUIRED];
                } else if (
                    field === 'email' &&
                    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
                ) {
                    errors[field] = [ValidationErrorMessage.INVALID];
                }
            }
        }

        if (Object.keys(errors).length === 0) {
            errors.body = [ValidationErrorMessage.INVALID];
        }

        return response.status(422).json({ errors });
    }
}

async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
        instrument: ObserveInstrument,
        routeResolutionStrategy: 'specificity',
        routeConflictPolicy: {
            duplicate: 'error',
            shadow: 'error',
        },
    });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            transform: true,
        }),
    );

    app.useGlobalFilters(new ValidationExceptionFilter());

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
}

if (process.env.NODE_ENV !== 'test') {
    await bootstrap();
}