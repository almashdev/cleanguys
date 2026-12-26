import 'server-only';
import { savedSorts, type ListSort, type SavedSorts } from '@almash/kit/list';
import { server } from '@/lib/db';

/** The sort this person chose for each list (0172); none when the database does not answer: a list then opens in its own order. */
export const sortsOf = async (staff: string): Promise<SavedSorts> => savedSorts(await server('list_sorts', { staff }).catch(() => null));
export const saveSort = (staff: string, list: string, sort: ListSort): Promise<unknown> => server('list_sort_save', { staff, list, sort });
