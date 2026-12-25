import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';

@Controller('api')
export class AppController {
  @Public()
  @Get('/hc')
  hc(): { ok: true } {
    return { ok: true };
  }
}
