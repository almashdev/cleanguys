import { useContext } from 'react';
import { tabTitle } from '@almash/kit/native-app/bar-map';
import { useBarSearch, useBarTitle, type BarSearch } from '@almash/kit/native-app/bar';
import { HeadCtx } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { H1 } from '@almash/kit/native-app/ui';

/** The heading a page opens with. On a tab a short one is the bar's own large title and is not said twice; on an opened page it
 *  stands here, and the bar says it once it has scrolled away. Where there is no bar (a page beside its list) it is a plain heading. */
export function Title({ children }: { children: string }) {
  const h = useContext(HeadCtx); const tab = h?.tab === true;
  const said = tab && tabTitle(h.label, children).said;
  useBarTitle(tab ? (said ? children.trim() : null) : children.trim() || null, true);
  return said || !children ? null : <H1>{children}</H1>;
}

/** The search of a list, in the bar of its screen. False where there is no bar: the list then shows a field of its own. */
export function useFind(search: BarSearch | null): boolean {
  const h = useContext(HeadCtx); useBarSearch(h ? search : null); return h !== null;
}
