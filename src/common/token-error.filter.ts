import { ArgumentsHost, Catch, UnauthorizedException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

@Catch(UnauthorizedException)
export class TokenErrorFilter extends BaseExceptionFilter {
    catch(exception: UnauthorizedException, host: ArgumentsHost) {
        const body = exception.getResponse()
        if (typeof body === 'object' && 'errorCode' in body && body.errorCode === 'missing_credentials') {
            return super.catch(new UnauthorizedException({ errors: { token: ['is missing'] } }), host)
        }
        return super.catch(exception, host)
    }
}
