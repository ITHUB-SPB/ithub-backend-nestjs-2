
import { Controller, Get } from '@nestjs/common';
import { Tag } from 'article.service.ts';

@Controller('api/tags')
export class TagsController {
    @Get()
    findAll(): Promise<Tag[]> {
        return Promise.resolve([]);
    }
}