import { Test, TestingModule } from '@nestjs/testing';

import { ArticlesController } from './articles.controller.js';
import { ArticlesServiceMock } from './articles.mock.spec.js';
import { ArticlesService } from './articles.service.js';

describe('ArticlesController', () => {
  let articlesController: ArticlesController;
  let articlesService: ArticlesService;
  let mockService: ArticlesServiceMock = new ArticlesServiceMock();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ArticlesController],
      providers: [
        { provide: ArticlesService, useValue: mockService },
      ],
    }).compile();

    articlesController = module.get<ArticlesController>(
      ArticlesController,
    );
    articlesService = module.get<ArticlesService>(ArticlesService);
  });

  it('should be defined', () => {
    expect(articlesController).toBeDefined();
  });

  it('Validate create', async () => {
    const spyCreate = vi
      .spyOn(articlesService, 'create')
      .mockResolvedValueOnce(ArticlesServiceMock.article);
    const mockUser = {
      id: 'some-uuid',
      email: 'test@example.com',
    } as any;
    const result = await articlesController.create(
      mockUser,
      ArticlesServiceMock.createArticleDto,
    );
    expect(spyCreate).toHaveBeenCalled();
    expect(result.article.title).toEqual(
      ArticlesServiceMock.article.title,
    );
  });

  it('Validate update', async () => {
    const spyFindOne = vi
      .spyOn(articlesService, 'findOne')
      .mockResolvedValueOnce(ArticlesServiceMock.article);
    const spyUpdate = vi
      .spyOn(articlesService, 'update')
      .mockResolvedValueOnce(ArticlesServiceMock.article);
    const mockUser = { id: 'some-uuid' } as any;

    await articlesController.update(
      mockUser,
      ArticlesServiceMock.article.slug,
      ArticlesServiceMock.updateArticleDto,
    );

    expect(spyFindOne).toHaveBeenCalled();
    expect(spyUpdate).toHaveBeenCalled();
  });

  it('Validate remove', async () => {
    const spyFindOne = vi
      .spyOn(articlesService, 'findOne')
      .mockResolvedValueOnce(ArticlesServiceMock.article);
    const spyRemove = vi
      .spyOn(articlesService, 'remove')
      .mockResolvedValueOnce(undefined);
    const mockUser = { id: 'some-uuid' } as any;
    await articlesController.remove(
      mockUser,
      ArticlesServiceMock.article.slug,
    );
    expect(spyFindOne).toHaveBeenCalled();
    expect(spyRemove).toHaveBeenCalledWith(
      mockUser,
      ArticlesServiceMock.article.slug,
    );
  });

  it('Validate findOne', async () => {
    const spyFindOne = vi
      .spyOn(articlesService, 'findOne')
      .mockResolvedValueOnce(ArticlesServiceMock.article);
    const result = await articlesController.findOne(
      ArticlesServiceMock.article.slug,
    );
    expect(spyFindOne).toHaveBeenCalledWith(
      ArticlesServiceMock.article.slug,
    );
    expect(result.article.title).toEqual(
      ArticlesServiceMock.article.title,
    );
  });
});
