import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ValidationErrorMessage } from './validation.enum.js';

export const requestValidationPipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory(issues) {
        const errors: Record<string, string[]> = {}
        function collect(issue: ValidationError) {
            if (issue.constraints) {
                const blank = issue.value == null || issue.value === ''
                errors[issue.property] = [blank ? ValidationErrorMessage.REQUIRED : ValidationErrorMessage.INVALID]
            }
            issue.children?.forEach(collect)
        }
        issues.forEach(collect)
        return new UnprocessableEntityException({ errors })
    },
})
