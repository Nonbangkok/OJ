import { warmable, warmGet } from './readCache';

import type { HomeSummary } from '../types';

const homeService = {
  /** Everything the logged-in Home page shows, in one call. */
  getHome: warmable((_args: [], options): Promise<HomeSummary> => warmGet<HomeSummary>('/me/home', options), () => ''),
};

export default homeService;
