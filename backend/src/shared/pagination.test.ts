import { describe, expect, it } from 'vitest';
import { paginatedResponse, parsePagination } from './pagination';

describe('pagination', () => {
  it('uses defaults when query params are missing or invalid', () => {
    expect(parsePagination({})).toEqual({
      page: 1,
      pageSize: 100,
      skip: 0,
      take: 100,
    });

    expect(parsePagination({ page: '0', pageSize: '-5' })).toEqual({
      page: 1,
      pageSize: 100,
      skip: 0,
      take: 100,
    });
  });

  it('calculates skip/take and clamps pageSize to MAX_PAGE_SIZE', () => {
    expect(parsePagination({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
      skip: 100,
      take: 50,
    });

    expect(parsePagination({ page: '2', pageSize: '1000' })).toEqual({
      page: 2,
      pageSize: 500,
      skip: 500,
      take: 500,
    });
  });

  it('formats { items, page, pageSize, total }', () => {
    expect(paginatedResponse(['a', 'b'], 1, 20, 2)).toEqual({
      items: ['a', 'b'],
      page: 1,
      pageSize: 20,
      total: 2,
    });
  });
});

