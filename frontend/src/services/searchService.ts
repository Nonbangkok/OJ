import api from './api';

import type { SearchIndex } from '../types';

const searchService = {
  getIndex: async (): Promise<SearchIndex> => {
    const response = await api.get<SearchIndex>('/search/index');
    return response.data;
  },
};

export default searchService;
