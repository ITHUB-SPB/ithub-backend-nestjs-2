import { Controller, Get } from "@nestjs/common";
import { Public } from "@nestjs/authentication";

@Controller()
export class AppController {
  @Public()
  @Get("/hc")
  hc(): { ok: true } {
    return { ok: true };
  }
}
