import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { TagsService } from './tags.service.js';

@Controller('api/tags')
export class TagsController {
    constructor(private readonly tagsService: TagsService) { }

    @Public()
    @Get()
    async findAll() {
        return { tags: await this.tagsService.findAll() }
    }
}
