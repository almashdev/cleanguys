import { stop } from '@almash/kit/time';
import { useState } from 'react';
import { Linking, Share } from 'react-native';
import { Badge, Button, Card, Field, H2, Note, P, Photo, Reveal, Row } from '@almash/kit/native-app/ui';
import { money, words } from '../../api';
import { COLOURS, isHex, priceText, when, type SitePage } from '../../api/crew';
import { useGo } from '../../nav';
import { takePhoto, usePrivatePhoto } from './files';
import { Missing, PageList, Pick, Result, crewApi, useAct, useLoad, useSearch, Waiting } from './parts';
import { phoneText } from '../../ui/phone';
import { Title } from '../../ui/title';

/** Free and Pro. The first month is paid on the site's own pay page, opened in the browser. */
function Plan({ d, done }: { d: SitePage; done: () => void }) {
  const p = d.plan_card; const a = useAct(); const [sure, setSure] = useState(false);
  const act = (what: 'choose' | 'pay' | 'cancel' | 'resume') => a.run(what, () => crewApi.plan(what), (r) => { const url = (r as { url?: string }).url; setSure(false); if (url) Linking.openURL(url); done(); });
  return (
    <Card><H2>{p.title}</H2>
      {p.note ? <Note kind="warn">{p.note}</Note> : null}{p.notice ? <P>{p.notice}</P> : null}{p.before ? <P quiet>{p.before}</P> : null}
      {p.plans.map((x) => (
        <Card key={x.key}><H2>{x.name}</H2>{x.current ? <Badge>Your plan</Badge> : null}<P>{x.price}</P><P quiet>{x.blurb}</P>
          {x.lines.map((l) => <P key={l.text} quiet={!l.has}>{`${l.has ? '\u2713' : 'Not included:'} ${l.text}`}</P>)}
          {x.act && x.act !== 'cancel' ? <Button title={x.label ?? ''} busy={a.busy === x.act} onPress={() => act(x.act!)} /> : null}
          {x.act === 'cancel' && !sure ? <Button kind="quiet" title={x.label ?? ''} onPress={() => setSure(true)} /> : null}
          {x.act === 'cancel' && sure ? <><P>{x.ask}</P><Button title="Stop Pro" busy={a.busy === 'cancel'} onPress={() => act('cancel')} /><Button kind="quiet" title="Keep Pro" onPress={() => setSure(false)} /></> : null}
        </Card>))}
      {p.receipts.length ? <><H2>Receipts</H2>{p.receipts.map((r) => <P key={r.number} quiet>{r.line}</P>)}</> : null}
      <Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

function Domain({ d, done }: { d: SitePage; done: () => void }) {
  const s = d.site!; const dm = s.domain; const a = useAct(); const c = d.copy;
  const [name, setName] = useState(dm.name ?? '');
  return (
    <Card><H2>{c.domainTitle ?? ''}</H2>{dm.name ? <Badge>{dm.live ? 'live' : 'draft'}</Badge> : null}
      <P quiet>{`Your free address is ${s.free_origin}. ${c.domainFree}`}</P>
      <Button kind="quiet" title="Open the free address" onPress={() => Linking.openURL(s.free_origin)} />
      <Field label="Your domain" value={name} onChangeText={setName} placeholder="yourcompany.ca" autoCapitalize="none" maxLength={200} />
      <Button kind="quiet" title={dm.name ? 'Save the domain' : 'Add a domain'} busy={a.busy === 'dom'} onPress={() => a.run('dom', () => crewApi.setDomain(name.trim()), done)} />
      {dm.name && !dm.verified ? <><P>{c.domainRecords}</P>
        <Card><P>Type: TXT</P><P>{`Name: ${dm.txt_name}`}</P><P>{`Value: ${dm.token}`}</P></Card>
        <Card><P>Type: CNAME</P><P>{`Name: ${dm.name}`}</P><P>{`Value: ${dm.target}`}</P></Card>
        <P quiet>{c.domainAlias}</P><Button kind="quiet" title="Copy or send the records" onPress={() => void Share.share({ message: `TXT\n${dm.txt_name}\n${dm.token}\n\nCNAME\n${dm.name}\n${dm.target}` })} /><Button title="Check my domain" busy={a.busy === 'chk'} onPress={() => a.run('chk', () => crewApi.checkDomain(), done)} /></> : null}
      {dm.name && dm.verified ? <P>{c.domainState}</P> : null}
      <Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

function Brand({ d, done }: { d: SitePage; done: () => void }) {
  const s = d.site; const a = useAct(); const c = d.copy;
  const [f, setF] = useState({ brand_name: s?.brand_name ?? '', slug: s?.slug ?? '', color: s?.color ?? COLOURS[0]![1], phone: phoneText(s?.phone ?? ''), email: s?.email ?? '', tagline: s?.tagline ?? '', about: s?.about ?? '' });
  const [prices, setPrices] = useState<Record<string, string>>(Object.fromEntries(d.services.map((v) => [v.slug, v.from_cents ? (v.from_cents / 100).toFixed(2) : ''])));
  const [logo, setLogo] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const cur = usePrivatePhoto(s?.logo_key ?? null);
  const key = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const badPrice = d.services.some((v) => prices[v.slug]?.trim() && !priceText(prices[v.slug]!));
  const miss = [...(f.brand_name.trim() ? [] : ['the name clients know you by']), ...(/^[a-z0-9-]+$/.test(f.slug.toLowerCase()) ? [] : ['a site name (small letters, numbers and dashes)']), ...(isHex(f.color) ? [] : ['the main colour as six digits, like #1e40af']), ...(/^[^\s@]+@[^\s@]+$/.test(f.email) ? [] : ['the email clients write to'])];
  return (
    <Card><H2>{(s ? c.brandTitle : c.setupTitle) ?? ''}</H2>
      <Field label="Name clients know you by" value={f.brand_name} onChangeText={key('brand_name')} maxLength={60} />
      <Field label={`Site name (small letters and dashes)${d.root ? ` for name.${d.root}` : ''}`} value={f.slug} onChangeText={key('slug')} maxLength={40} autoCapitalize="none" />
      <Field label="Main colour (six digits, like #1e40af)" value={f.color} onChangeText={key('color')} maxLength={7} autoCapitalize="none" />
      <Pick label="Or choose a colour" value={COLOURS.find(([, h]) => h === f.color.toLowerCase())?.[1] ?? ''} options={COLOURS.map(([n, h]) => [h, n] as [string, string])} onChange={key('color')} />
      <Field label="Phone on the site" value={f.phone} onChangeText={key('phone')} keyboardType="phone-pad" />
      <Field label="Email clients write to" value={f.email} onChangeText={key('email')} keyboardType="email-address" autoCapitalize="none" />
      <Field label="One line about you" value={f.tagline} onChangeText={key('tagline')} maxLength={120} />
      <Field label="About your company" value={f.about} onChangeText={key('about')} multiline maxLength={1500} />
      {cur.uri ? <Photo uri={cur.uri} alt="Your logo" ratio={2} /> : null}
      <Button kind="quiet" title={logo ? 'Logo chosen: choose another' : 'Logo (PNG or JPG, optional)'} onPress={async () => { const r = await takePhoto('library'); if (!r) return; if ('error' in r) setMsg(r.error); else { setMsg(null); setLogo(r.data); } }} />
      {msg ? <P>{msg}</P> : null}
      <H2>{c.pricesLegend ?? ''}</H2>{c.limit ? <P quiet>{c.limit}</P> : null}
      {d.services.map((v) => (
        <Field key={v.slug} label={`${v.name} from ($)${v.floor_cents ? `, lowest allowed ${money(v.floor_cents)}` : `, ${c.noFloor}`}`} value={prices[v.slug] ?? ''} onChangeText={(t) => setPrices({ ...prices, [v.slug]: t })} inputMode="decimal" maxLength={12} />))}
      <Missing list={miss} />{badPrice ? <P>Write each price as dollars, like 120.50.</P> : null}
      <Button title="Save the site" disabled={miss.length > 0 || badPrice} busy={a.busy === 'save'}
        onPress={() => a.run('save', () => crewApi.saveSite({ ...f, color: f.color.toLowerCase(), prices: d.services.map((v) => ({ service: v.slug, from: priceText(prices[v.slug] ?? '') })), ...(logo ? { logo } : {}) }), async () => { setLogo(null); done(); })} />
      <Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

/** My site (/subcontractor/site): the company's own booking site: status, own domain, brand and prices, and the requests from it. */
export function CrewSite() {
  const go = useGo();
  const { data: d, err, offline, reload } = useLoad(() => crewApi.site());
  const a = useAct(); const [only, setOnly] = useState<'all' | 'new'>('all');
  const s = useSearch(d?.leads ?? [], (l) => `${l.number} ${l.name} ${l.service} ${l.city ?? ''}`);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const c = d.copy; const site = d.site;
  if (!d.on) return <PageList items={[<Title key="t">{c.title}</Title>, <P key="o">{c.off}</P>]} onRefresh={reload} />;
  if (!['active', 'paused'].includes(d.company_status)) return <PageList items={[<Title key="t">{c.title}</Title>, <P key="o">{c.notReady}</P>]} onRefresh={reload} />;
  const leads = s.shown.filter((l) => only === 'all' || l.status === 'new');
  const items = [
    <Title key="t">{c.title}</Title>, <P key="s" quiet>{c.sub}</P>,
    ...(site ? [<Card key="st"><H2>{c.statusTitle ?? ''}</H2><Badge>{words(site.status)}</Badge>
      {site.status === 'live' ? <><P>{`Live at ${site.origin}${site.live_at ? ` since ${stop(when(site.live_at))}` : '.'}`}</P><Button kind="quiet" title="Open your site" onPress={() => Linking.openURL(site.origin)} /></> : site.status === 'paused' ? <P>{`Paused: ${site.paused_reason}`}</P> : <P>{c.draft}</P>}
      {site.status === 'live' ? <Button kind="quiet" title={c.offline ?? ''} busy={a.busy === 'pub'} onPress={() => a.run('pub', () => crewApi.publish(false), reload)} /> : site.status === 'draft' ? <Button title={c.live ?? ''} busy={a.busy === 'pub'} onPress={() => a.run('pub', () => crewApi.publish(true), reload)} /> : null}
      <Result ok={a.ok} bad={a.bad} /></Card>, <Plan key="plan" d={d} done={reload} />, <Domain key="dom" d={d} done={reload} />] : []),
    <Brand key="brand" d={d} done={reload} />,
    <H2 key="lh">{c.leadsTitle ?? ''}</H2>,
    ...(leads.length ? leads.map((l, i) => <Reveal key={l.id} i={i}><Row title={`${l.number} · ${l.name}`} detail={[l.service, l.city, when(l.created_at), l.quote ? `quote ${money(l.quote.total_cents)}` : ''].filter(Boolean).join(' · ')} trailing={words(l.status)} onPress={() => go('CrewLead', { id: l.id })} /></Reveal>) : [<P key="le" quiet>{s.searching || only !== 'all' ? 'No request matches.' : c.leadsEmpty}</P>])
  ];
  return <PageList items={items} onRefresh={reload} header={s.bar} onSearch={s.show} actions={[{ id: 'new', label: 'New requests' }, { id: 'all', label: 'All' }]} onAction={(id) => setOnly(id as 'all' | 'new')} />;
}
