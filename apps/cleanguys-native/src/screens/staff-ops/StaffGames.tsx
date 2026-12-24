import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { n } from '../../api/staff';
import { chance, type Claim, type Prizes } from '../../api/staff-ops';
import { Go, Page, Section, useMe, useOpen, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/games: codes visitors claimed in the site's prize games (Admin and Sales), and the prize table (Admin).
export function StaffGames() {
  const me = useMe(); const open = useOpen(); const admin = me?.role === 'admin';
  const c = useOps<Claim[]>('game_claims', {}, 30); const p = useOps<Prizes>('game_prizes', {}, 0, admin);
  const claims = c.data ?? []; const prizes = p.data; const total = prizes ? prizes.prizes.filter((x) => x.active).reduce((s, x) => s + x.weight, 0) : 0;
  return (
    <Page title={c.copy.title ?? 'Prize games'} sub={c.copy.sub} loading={c.loading} error={c.error} reload={c.reload}>
      <Section title={`${n(claims.length, 'code')}`}>
        {claims.length === 0 ? <Empty title={c.copy.empty ?? ''} /> : claims.map((x) => (
          <Card key={x.code}>
            <P>{`${x.code}  ${x.prize} for ${x.first_name}`}</P>
            {x.lead_id && open(`/staff/leads/${x.lead_id}`) ? <Go title="Open the lead" onPress={open(`/staff/leads/${x.lead_id}`)!} /> : null}
            <P quiet>{`Claimed ${when(x.claimed_at)} · good until ${when(x.expires_at)}${x.used_at ? ` · used ${when(x.used_at)}` : ''}`}</P>
            {x.used_at ? null : <OpsForm name="useGameCode" label="Mark used" kind="quiet" hidden={{ code: x.code }} onDone={() => c.reload()} />}
          </Card>))}
      </Section>
      {prizes ? (
        <Section title={`Prizes · ${prizes.plays_30d} plays and ${prizes.claims_30d} codes in 30 days`} i={1}>
          <P quiet>{(p.copy.prizes ?? '').replace('{total}', String(total))}</P>
          {prizes.prizes.map((z) => {
            const pc = chance(z, prizes.prizes);
            return (
              <View key={z.key} style={{ gap: space.s, paddingBottom: space.m }}>
                <P>{`${z.label} · ${z.active ? `${pc ?? 0}% chance` : 'Off'}`}</P>
                <OpsForm name="saveGamePrize" label="Save" kind="quiet" hidden={{ key: z.key }} keep onDone={() => p.reload()} fields={[
                  { k: 'label', label: 'Prize', init: z.label, max: 100 }, { k: 'weight', label: `Weight${pc === null ? '' : ` (${pc}%)`}`, type: 'int', init: String(z.weight), max: 4 },
                  { k: 'active', label: 'On', type: 'switch', init: z.active }]} />
              </View>
            );
          })}
        </Section>
      ) : null}
    </Page>
  );
}
