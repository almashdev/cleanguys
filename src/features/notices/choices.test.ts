import { describe, expect, it } from 'vitest';
import { choicesFromBody, choicesFromForm, CLIENT_NOTICE_COPY, waysOf, type NoticeChoice } from './choices';

describe('what we send you (0240)', () => {
  it('a switch that is off is sent as off, a channel that was not shown is not sent', () => {
    const f = new FormData();
    f.append('kind', 'visits:etp'); f.append('kind', 'crew_jobs:tp'); f.append('kind', 'BAD kind:e');
    f.set('email_visits', 'off'); f.set('push_visits', 'on'); f.set('text_crew_jobs', 'on');
    expect(choicesFromForm(f)).toEqual([{ kind: 'visits', email: 'off', text: false, push: true }, { kind: 'crew_jobs', text: true, push: false }]);
  });
  it('the app sends the same rows; anything else is dropped', () => {
    expect(choicesFromBody({ choices: [{ kind: 'after', email: 'day', text: null, push: false, x: 1 }, { kind: 7 }, null] })).toEqual([{ kind: 'after', email: 'day', push: false }]);
    expect(choicesFromBody('x')).toEqual([]);
  });
  it('one email a day is offered only where the kind allows it, offers are on or off', () => {
    const c: NoticeChoice = { kind: 'visits', label: '', about: '', email: 'now', day: false, text: true, push: true }, of = (x: Partial<NoticeChoice>) => waysOf({ ...c, ...x }, CLIENT_NOTICE_COPY).map(([k]) => k);
    expect(of({})).toEqual(['now', 'off']); expect(of({ day: true })).toEqual(['now', 'day', 'off']); expect(of({ kind: 'offers' })).toEqual(['now', 'off']);
  });
});
