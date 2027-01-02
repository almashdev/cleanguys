/** Is a save for these photos already waiting for them, or running? A refused one is not: it takes another press. */
export const saveOnItsWay = (finishes: ReadonlyArray<{ group: string; state: string }>, group: string): boolean =>
  finishes.some((f) => f.group === group && f.state !== 'refused');
