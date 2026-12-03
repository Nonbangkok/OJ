import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { recordRecent, type RecentEntry } from './recent';

/** Records a visit once the page's data has loaded (pass null until then). Guests are not recorded. */
export function useRecordRecent(entry: Omit<RecentEntry, 'at'> | null): void {
  const { user } = useAuth();
  const userId = user?.id;
  const kind = entry?.kind;
  const id = entry?.id;
  const title = entry?.title;

  useEffect(() => {
    if (userId === undefined || kind === undefined || id === undefined || title === undefined) return;
    recordRecent(userId, { kind, id, title });
  }, [userId, kind, id, title]);
}
