import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { TagsService } from './tags.service.js';

@Controller('api/tags')
export class TagsController {
    constructor(
        private readonly tagsService: TagsService
    ) {}

    @Public()
    @Get()
    async findAll() {
        const tags = await this.tagsService.findAll();

        return { tags };
    }
}