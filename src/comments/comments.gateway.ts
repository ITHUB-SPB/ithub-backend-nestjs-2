import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
  WsException,
} from '@nestjs/websockets';

import { Namespace, Socket } from 'socket.io';
import { instanceToPlain } from 'class-transformer';
import { CommentResponseDto } from './dto/comment-response.dto.js';
import { Public } from '@nestjs/authentication';

@WebSocketGateway({ namespace: '/comments' })
export class CommentsGateway {
  @WebSocketServer()
  server!: Namespace;

  private getRoom(slug: string): string {
    if (typeof slug !== 'string' || !slug.trim()) {
      throw new WsException('Invalid article slug');
    }

    return `article:${slug}`;
  }

  @Public()
  @SubscribeMessage('article:join')
  async joinArticle(
    @ConnectedSocket() client: Socket,
    @MessageBody('slug') slug: string,
  ) {
    await client.join(this.getRoom(slug));

    return { joined: true, slug };
  }

  @Public()
  @SubscribeMessage('article:leave')
  async leaveArticle(
    @ConnectedSocket() client: Socket,
    @MessageBody('slug') slug: string,
  ) {
    await client.leave(this.getRoom(slug));

    return { left: true, slug };
  }

  publishCreated(slug: string, response: CommentResponseDto) {
    this.server.to(this.getRoom(slug)).emit(
      'comment:created',
      instanceToPlain(response, {
        excludeExtraneousValues: true,
      }),
    );
  }
}