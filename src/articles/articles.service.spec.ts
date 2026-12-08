import { Test, TestingModule } from '@nestjs/testing';
import { ArticlesService } from './articles.service.js';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Article } from './entities/article.entity.js';
import { ArticlesModule } from './articles.module.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthorizationService } from '@nestjs/authorization';
import { TagsService } from './tags.service.js';
import { type Repository } from 'typeorm';
import { type User } from '../auth/entities/user.entity.js';



// https://github.com/SkyZeroZx/API-Sky-Krono/blob/71e9f716de156c4da4fa6d57c1021e0f2339c83b/src/type/type.service.spec.ts#L18
// https://github.com/simbolmina/nestjs-auth/blob/f4579096df937ffd07c6a2f0b5697937ef3d70cb/src/auth/auth.service.spec.ts#L150
// https://github.com/Studki/nestjs_fopagacher/blob/61e48f38327f7075b81bce07ad5844af79697740/src/tag/tag.service.spec.ts#L18

describe('ArticlesService', () => {
  let serviceArticles: ArticlesService;
  let repositoryArticles: Repository<Article>
  let serviceAuth: AuthService;
  
  const mockArticlesRepository = {
    find: vi.fn(),
    findOne: vi.fn(),
    save: vi.fn(),
    delete: vi.fn()
  }

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ArticlesService,
        {
          provide: AuthService,
          useValue: {
            hashPassword: vi.fn(),
            markVerified: vi.fn(),
            getUsers: vi.fn(),
            getUserById: vi.fn(),
            getUserByEmail: vi.fn(),
            verifyPassword: vi.fn(),
            register: vi.fn(),
          }          
        },
        {
          provide: AuthorizationService,
          useValue: {
            can: vi.fn(),
            authorize: vi.fn()
          }          
        },
        {
          provide: TagsService,
          useValue: {
            findAll: vi.fn(),
            addMissing: vi.fn()
          }
        },
        {
          provide: getRepositoryToken(Article),
          useValue: mockArticlesRepository
        }
      ],
    })
      .compile();

    serviceArticles = module.get<ArticlesService>(ArticlesService);
    repositoryArticles = module.get<Repository<Article>>(getRepositoryToken(Article))

  });

  it('should be defined', () => {
    expect(serviceArticles).toBeDefined();
  });


});
