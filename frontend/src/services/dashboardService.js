import { adminList } from './adminApi';

export const dashboardService = {
  stats(query, signal) {
    return adminList('/dashboard', query, signal);
  },
};
