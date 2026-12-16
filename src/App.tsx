import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActionIcon, Alert, Badge, Button, Code, FileButton, Group, Menu, Modal, Paper, Select,
  Stack, Text, Textarea, TextInput, ThemeIcon, Title, useMantineColorScheme,
} from '@mantine/core';
import { ArrowDownToLine, ArrowLeft, ArrowRight, Clipboard, FileCode2, FileUp, Link2, LockKeyhole, Monitor, Moon, Pencil, QrCode, Shield, Sun } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { convertInput, errorMessage, inputFormats, type SourceResult } from './converter/conversion';
import { countryEmoji, editPresentation, isFullAccess, isSubscription, profileName } from './converter/conversion/presentation';
import { amneziaQrFrames, amneziaSingleQr } from './converter/conversion/qr';
import { encodeVpnLinkPayload, nativeConfigFromPayload, type AmneziaConfig } from './lib/awg-vpn';
import { PayloadEditor } from './converter/payload-editor/PayloadEditor';
import { usePayloadEditor } from './converter/payload-editor/usePayloadEditor';

const regions = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ')
  .map((code) => ({ value: code, label: `${countryEmoji(code)} ${regions.of(code) ?? code}` }))
  .sort((a, b) => a.label.slice(5).localeCompare(b.label.slice(5), 'en'));

function download(text: string, filename: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ThemeMenu() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const modes = [
    { value: 'auto', label: 'System', icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ] as const;
  const CurrentIcon = modes.find(({ value }) => value === colorScheme)?.icon ?? Monitor;
  return <Menu position="bottom-end">
    <Menu.Target><ActionIcon size="lg" variant="default" aria-label={`Appearance: ${colorScheme === 'auto' ? 'system' : colorScheme}`}><CurrentIcon size={18} /></ActionIcon></Menu.Target>
    <Menu.Dropdown>
      <Menu.Label>Appearance</Menu.Label>
      {modes.map(({ value, label, icon: Icon }) => <Menu.Item key={value} leftSection={<Icon size={16} />} onClick={() => setColorScheme(value)}>{label}{colorScheme === value ? ' ✓' : ''}</Menu.Item>)}
    </Menu.Dropdown>
  </Menu>;
}

function Step({ number, title, icon, children }: { number: string; title: string; icon: ReactNode; children: ReactNode }) {
  return <Paper component="section" className="step" withBorder p="lg" aria-labelledby={`step-${number}`}>
    <Stack gap="md">
      <Group wrap="nowrap">
        <ThemeIcon size={42} variant="light">{icon}</ThemeIcon>
        <div><Text size="xs" fw={700} c="dimmed" tt="uppercase">Step {number}</Text><Title order={2} size="h4" id={`step-${number}`}>{title}</Title></div>
      </Group>
      {children}
    </Stack>
  </Paper>;
}

function QrModal({ link, onClose }: { link: string; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [useSeries, setUseSeries] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const { single, series, error } = useMemo(() => {
    try { return { single: amneziaSingleQr(link), series: amneziaQrFrames(link) }; }
    catch (cause) { return { series: [], error: errorMessage(cause, 'Unable to generate a QR code.') }; }
  }, [link]);
  const frames = single && !useSeries ? [single] : series;

  return <Modal opened onClose={onClose} title="Scan in AmneziaVPN" centered>
    {error ? <Alert color="red" role="alert">{error}</Alert> : <Stack align="center">
      <Text size="sm" c="dimmed">{frames.length > 1 ? 'Keep the scanner open and scan every code in this series.' : 'Open the QR scanner in AmneziaVPN to import this profile.'} Treat these codes like the link: they contain the same credentials.</Text>
      <QRCodeSVG ref={svg} value={frames[index]} size={320} marginSize={4} level="L" className="scan-code" title={`Amnezia import code ${index + 1} of ${frames.length}`} />
      {frames.length > 1 && <Group>
        <ActionIcon variant="default" aria-label="Previous QR code" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft size={18} /></ActionIcon>
        <Text size="sm" aria-live="polite">{index + 1} of {frames.length}</Text>
        <ActionIcon variant="default" aria-label="Next QR code" disabled={index === frames.length - 1} onClick={() => setIndex(index + 1)}><ArrowRight size={18} /></ActionIcon>
      </Group>}
      <Group justify="center">
        <Button variant="default" leftSection={<ArrowDownToLine size={16} />} onClick={() => {
          if (svg.current) download(new XMLSerializer().serializeToString(svg.current), `amnezia-qr-${index + 1}.svg`, 'image/svg+xml');
        }}>Download code</Button>
        {single && series.length > 1 && <Button variant="subtle" onClick={() => { setIndex(0); setUseSeries(!useSeries); }}>
          {useSeries ? 'Use one code' : `Split into ${series.length} codes`}
        </Button>}
      </Group>
    </Stack>}
  </Modal>;
}

function EditAndExport({ source }: { source: SourceResult }) {
  const [name, setName] = useState<string>();
  const [country, setCountry] = useState<string | null>(null);

  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState('');
  const [output, setOutput] = useState<'link' | 'native'>('link');
  const outputRef = useRef<HTMLTextAreaElement>(null);
  const editor = usePayloadEditor(source.payload?.json, {
    onChange: () => setCopied(''),
    onRebuild: () => { setName(undefined); setCountry(null); setOutput('link'); },
    onReset: () => { setName(undefined); setCountry(null); },
  });
  const base = editor.applied ?? source.payload;
  let presented: AmneziaConfig | undefined;
  let link = '';
  let linkError = source.payloadError;
  try {
    if (base) {
      presented = editPresentation(base.json, name, country);
      link = presented === base.json ? base.link : encodeVpnLinkPayload(presented);
    }
  } catch (cause) { linkError = errorMessage(cause, 'Unable to generate this link.'); }

  let native = !editor.applied ? source.native : undefined;
  let nativeError = '';
  try {
    if (!native && base) native = nativeConfigFromPayload(base.json).config;
  } catch (cause) { nativeError = errorMessage(cause, 'Native config unavailable.'); }
  const value = output === 'link' ? link : native ?? '';
  const status = output === 'link' ? linkError : nativeError;
  const enabled = !!value && !editor.dirty;

  return <>
    <Step number="02" title="Edit presentation" icon={<Pencil size={20} />}>
      {!base ? <Text c="dimmed" size="sm">{source.payloadError ?? 'Load a profile to edit its appearance.'}</Text> : <>
        <TextInput label="Profile name" value={name ?? profileName(base.json)} onChange={(event) => { setName(event.currentTarget.value); setCopied(''); }} />
        <Select label="Flag emoji" placeholder="No flag selected" data={countries} searchable clearable value={country} onChange={(value) => { setCountry(value); setCopied(''); }} />
        {isFullAccess(base.json) && <Alert color="orange" title="Admin credentials">The generated link and QR codes keep any admin credentials from the source. Share only with people who should have full access.</Alert>}
        {isSubscription(base.json) && <Text c="dimmed" size="sm">Subscription metadata is preserved. A flag chosen here is an emoji in the name, not a change to the provider’s native flag.</Text>}
        <Paper withBorder p="sm" className="profile-preview">
          <Group wrap="nowrap"><ThemeIcon variant="light"><Shield size={17} /></ThemeIcon><div className="profile-name"><Text size="xs" c="dimmed">Name preview</Text><Text fw={600}>{profileName(presented ?? base.json) || 'Unnamed profile'}</Text></div></Group>
        </Paper>
      </>}
    </Step>
    <Step number="03" title="Export" icon={<ArrowDownToLine size={20} />}>
      <Group gap="xs">
        <Button variant={output === 'link' ? 'light' : 'default'} leftSection={<Link2 size={16} />} aria-pressed={output === 'link'} onClick={() => { setOutput('link'); setCopied(''); }}>Amnezia link</Button>
        <Button variant={output === 'native' ? 'light' : 'default'} leftSection={<FileCode2 size={16} />} aria-pressed={output === 'native'} onClick={() => { setOutput('native'); setCopied(''); }}>Native .conf</Button>
      </Group>
      {status && <Alert color="red" role="alert">{status}</Alert>}
      <Textarea ref={outputRef} label={output === 'link' ? 'Output link' : 'AWG / WireGuard config'} value={value} readOnly spellCheck={false} rows={5} className="config-text" placeholder={output === 'link' ? 'Your vpn:// link will appear here.' : 'No native config available.'} />
      <Group gap="xs">
        <Button disabled={!enabled} leftSection={<Clipboard size={16} />} onClick={async () => {
          try { await navigator.clipboard.writeText(value); setCopied('Copied to clipboard.'); }
          catch { outputRef.current?.focus(); outputRef.current?.select(); setCopied('Clipboard unavailable. The output is selected for manual copying.'); }
        }}>Copy {output === 'link' ? 'link' : 'config'}</Button>
        <Button variant="default" disabled={!enabled} leftSection={<ArrowDownToLine size={16} />} onClick={() => download(value, output === 'link' ? 'amnezia-link.txt' : 'awg.conf')}>Download</Button>
        {output === 'link' && <Button variant="default" disabled={!enabled} leftSection={<QrCode size={16} />} onClick={() => setShowQr(true)}>QR code</Button>}
      </Group>
      <Text c="dimmed" size="sm" role="status">{editor.dirty ? 'Apply or discard your JSON draft before exporting.' : copied}</Text>
      {source.warnings.map((warning, index) => <Text key={index} size="sm" c="dimmed">{warning}</Text>)}
    </Step>
    {base && <Paper component="details" withBorder p="md" className="advanced"><summary>Advanced · Embedded JSON</summary><PayloadEditor editor={editor} onViewLink={() => { setOutput('link'); document.getElementById('step-03')?.scrollIntoView(); }} /></Paper>}
    {showQr && link && <QrModal link={link} onClose={() => setShowQr(false)} />}
  </>;
}

export default function App() {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState<{ source: SourceResult; label: string; revision: number }>();
  const [dragging, setDragging] = useState(false);
  const revision = useRef(0);
  const fileRequest = useRef(0);
  const resetFilePicker = useRef<(() => void) | null>(null);

  function load(input: string) {
    const result = convertInput(input, 'auto', { mtu: '', description: '' });
    if (!result.source || !result.format) {
      setLoaded(undefined);
      setError(result.error ?? 'Paste a link or config first.');
      return;
    }
    setError('');
    setLoaded({ source: result.source, label: inputFormats[result.format].label, revision: ++revision.current });
  }

  async function readFile(file: File | null) {
    if (!file) return;
    const request = ++fileRequest.current;
    try {
      const input = await file.text();
      if (request !== fileRequest.current) return;
      setFileName(file.name);
      setText(input);
      load(input);
    } catch {
      if (request === fileRequest.current) { setLoaded(undefined); setError('Unable to open the file. Try pasting its contents instead.'); }
    }
  }

  return <main className="studio">
    <Group component="header" justify="space-between" className="studio-header">
      <Group gap="xs"><ThemeIcon size="lg" variant="filled"><Shield size={19} /></ThemeIcon><Text fw={700}>Amnezia Link Studio</Text></Group>
      <ThemeMenu />
    </Group>
    <div className="hero">
      <Badge variant="light" leftSection={<LockKeyhole size={12} />}>Browser only</Badge>
      <Title order={1}>Make your VPN link yours.</Title>
      <Text c="dimmed">Import a profile, give it a recognizable name, then copy a new link or scan it straight into AmneziaVPN.</Text>
    </div>
    <div className="studio-grid">
      <Step number="01" title="Import a profile" icon={<FileUp size={20} />}>
        <form onSubmit={(event) => { event.preventDefault(); fileRequest.current++; load(text); }}>
          <Stack gap="sm">
            <div className="drop-input" data-dragging={dragging || undefined} onDragOver={(event) => {
              if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); }
            }} onDragLeave={() => setDragging(false)} onDrop={(event) => {
              if (!event.dataTransfer.files.length) return;
              event.preventDefault(); setDragging(false); void readFile(event.dataTransfer.files[0]);
            }}>
              <Textarea label="Link or config" description="Paste a vpn:// link, AWG / WireGuard config, or Amnezia JSON. You can also drop a file here." placeholder="vpn://…" rows={7} value={text} onChange={(event) => {
                fileRequest.current++; setText(event.currentTarget.value); setFileName(''); setError(''); setLoaded(undefined);
              }} spellCheck={false} className="config-text" />
            </div>
            <Group gap="xs">
              <Button type="submit" leftSection={<ArrowRight size={16} />} disabled={!text.trim()}>Load profile</Button>
              <FileButton resetRef={resetFilePicker} onChange={(file) => { void readFile(file); resetFilePicker.current?.(); }}>
                {(props) => <Button {...props} variant="default" leftSection={<FileUp size={16} />}>Open file</Button>}
              </FileButton>
              <Button variant="subtle" onClick={() => {
                fileRequest.current++; const example = inputFormats.config.example(); setFileName(''); setText(example); load(example);
              }}>Try example</Button>
            </Group>
            {(fileName || loaded) && <Group gap="xs">{fileName && <Code className="file-name">{fileName}</Code>}{loaded && <Badge variant="light">{loaded.label}</Badge>}</Group>}
            {error && <Alert color="red" role="alert">{error}</Alert>}
          </Stack>
        </form>
      </Step>
      {loaded ? <EditAndExport key={loaded.revision} source={loaded.source} /> : <>
        <Step number="02" title="Edit presentation" icon={<Pencil size={20} />}><Text c="dimmed" size="sm">Load a profile to customize its name and flag.</Text></Step>
        <Step number="03" title="Export" icon={<ArrowDownToLine size={20} />}><Text c="dimmed" size="sm">Your link, QR codes, and any available native config will appear here.</Text></Step>
      </>}
    </div>
    <Text component="footer" size="sm" c="dimmed" className="studio-footer">Profiles stay on this device. Links, configs, and QR codes can contain private keys.</Text>
  </main>;
}
