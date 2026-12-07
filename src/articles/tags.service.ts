import { Injectable } from "@nestjs/common";

@Injectable()
export class TagsService {
  // Tags are intentionally a stub until the tags module is implemented.
  getTags() {
    return { tags: [] };
  }
}
