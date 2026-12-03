import api from '../../services/api';
import searchService from '../../services/searchService';
import type { SearchIndex } from '../../types';

jest.mock('../../services/api');

describe('Search Service', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('getIndex requests /search/index and returns the body', async () => {
        const mockData: SearchIndex = { problems: [], lessons: [], contests: [], recent: null };
        jest.mocked(api.get).mockResolvedValueOnce({ data: mockData });

        const result = await searchService.getIndex();

        expect(api.get).toHaveBeenCalledWith('/search/index');
        expect(result).toEqual(mockData);
    });

    it('getIndex rejects when the request fails', async () => {
        jest.mocked(api.get).mockRejectedValueOnce(new Error('boom'));

        await expect(searchService.getIndex()).rejects.toThrow('boom');
    });
});
