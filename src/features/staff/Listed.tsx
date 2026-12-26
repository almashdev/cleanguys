import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { listData, type ListOptions } from '@almash/kit/list';
import { ListRows, ListTools } from '@almash/kit/list/tools';

type El = ReactElement<{ children?: ReactNode }>;
/** The first list or table body in here with <ListRows /> in the place of its rows, and those rows. */
function open(node: ReactNode): { drawn: ReactNode; rows: ReactNode[] } | null {
  if (!isValidElement(node)) return null;
  const el = node as El, kids = [el.props.children].flat() as ReactNode[];
  if (el.type === 'tbody' || el.type === 'ul' || el.type === 'ol') return { drawn: cloneElement(el, {}, <ListRows />), rows: Children.toArray(kids) };
  for (const [i, k] of kids.entries()) { const got = open(k); if (got) return { drawn: cloneElement(el, {}, ...kids.with(i, got.drawn)), rows: got.rows }; }
  return null;
}

/** Find, filter and sort (kit list, REQ-112) around one list or table of a staff page. `by` says each row in columns, in the
 *  order of the rows: the first is its name (A to Z), `filters` names the ones to filter by, and one called Added, Received,
 *  Date or the like is its time. A stored code such as in_progress reads as on the screen. */
export function Listed({ children, by, ...list }: ListOptions & { id: string; children: ReactNode; by: Array<Record<string, string | number | null | undefined>> }) {
  const { drawn, rows } = open(children) ?? { drawn: children, rows: [] };
  const data = listData(rows, [], list);
  const said = listData(by.map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{String(v ?? '').replaceAll('_', ' ')}</td>)}</tr>), Object.keys(by[0] ?? {}), list);
  return <ListTools data={{ ...data, filters: said.filters, sorts: said.sorts, def: said.def, items: data.items.map((x, i) => ({ ...said.items[i]!, k: x.k, node: x.node, stay: x.stay, t: `${x.t} ${said.items[i]!.t}` })) }}>{drawn}</ListTools>;
}
