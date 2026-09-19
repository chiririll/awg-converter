import { useEffect, useMemo, useState } from 'react';
import {
  decodeVpnLink,
  detectInputType,
  encodeVpnLink,
  type AmneziaConfig,
  type AwgProtocolVersion,
  type VpnContainer,
  type VpnProtocol,
} from './lib/awg-vpn';

type Mode = 'auto' | 'to-vpn' | 'to-awg';
type ThemeChoice = 'auto' | 'light' | 'dark';

interface ConversionState {
  output: string;
  json?: AmneziaConfig;
  detected: 'vpn' | 'awg' | 'unknown';
  protocol?: VpnProtocol;
  protocolVersion?: AwgProtocolVersion;
  container?: VpnContainer;
  warnings: string[];
  error?: string;
  outputName: string;
}

const exampleConfig = `[Interface]
Address = 10.8.1.3/32
DNS = 1.1.1.1, 1.0.0.1
PrivateKey = LTZCIyGg7WccIN6BjdCKzov/9EMCJr+/YXVZu5WV2KI=
Jc = 6
Jmin = 10
Jmax = 50
S1 = 110
S2 = 117
S3 = 14
S4 = 13
H1 = 2071224156-2107441913
H2 = 2146269784-2146824495
H3 = 2146898786-2147055683
H4 = 2147408487-2147443870
I1 = <r 2><b 0x858000010001000000000669636c6f756403636f6d0000010001c00c000100010000105a00044d583737>
I2 = 
I3 = 
I4 = 
I5 = 

[Peer]
PublicKey = q7vnypXxjA2k5AkddHfGBQsCx1escs0i0g/7yQ86SCo=
PresharedKey = BGM7WhAlT7ajAEWu2aUZ5fjqXSo0SFV1YtwCCovnfgE=
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ger.razzmatazz.ru:30924
PersistentKeepalive = 25
`;

export default function App() {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<Mode>('auto');
  const [mtu, setMtu] = useState('1280');
  const [description, setDescription] = useState('');
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>('auto');
  const [copied, setCopied] = useState(false);
  const [fileName, setFileName] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = themeChoice;
  }, [themeChoice]);

  const conversion = useMemo<ConversionState>(() => {
    const detected = detectInputType(input);
    const trimmed = input.trim();

    if (!trimmed) {
      return {
        output: '',
        detected,
        warnings: [],
        outputName: 'converted.txt',
      };
    }

    const direction = mode === 'auto' ? detected : mode === 'to-vpn' ? 'awg' : 'vpn';
    if (direction === 'unknown') {
      return {
        output: '',
        detected,
        warnings: [],
        error: 'Input is not recognized as an AWG config or vpn:// link.',
        outputName: 'converted.txt',
      };
    }

    try {
      if (direction === 'awg') {
        const result = encodeVpnLink(input, { mtu, description: description.trim() || undefined });
        return {
          output: result.link,
          json: result.json,
          detected,
          protocol: result.protocol,
          protocolVersion: result.protocolVersion,
          container: result.container,
          warnings: result.warnings,
          outputName: 'awg-config.vpn.txt',
        };
      }

      const result = decodeVpnLink(input);
      return {
        output: result.config,
        json: result.json,
        detected,
        protocol: result.protocol,
        container: result.container,
        warnings: result.warnings,
        outputName: 'awg.conf',
      };
    } catch (error) {
      return {
        output: '',
        detected,
        warnings: [],
        error: error instanceof Error ? error.message : 'Conversion failed.',
        outputName: 'converted.txt',
      };
    }
  }, [description, input, mode, mtu]);

  const directionLabel = useMemo(() => {
    if (mode === 'to-vpn') return 'AWG config to vpn://';
    if (mode === 'to-awg') return 'vpn:// to AWG config';
    if (conversion.detected === 'awg') return 'AWG config to vpn://';
    if (conversion.detected === 'vpn') return 'vpn:// to AWG config';
    return 'Waiting for input';
  }, [conversion.detected, mode]);

  const createsVpnLink = mode === 'to-vpn' || (mode === 'auto' && conversion.detected !== 'vpn');
  const inputPlaceholder =
    mode === 'to-awg'
      ? 'Paste vpn:// link...'
      : mode === 'to-vpn'
        ? 'Paste AWG native config...'
        : 'Paste AWG native config or vpn:// link...';

  async function handleFile(file?: File) {
    if (!file) return;
    setInput(await file.text());
    setFileName(file.name);
  }

  async function copyOutput() {
    if (!conversion.output) return;
    await navigator.clipboard.writeText(conversion.output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  function downloadOutput() {
    if (!conversion.output) return;
    const blob = new Blob([conversion.output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = conversion.outputName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function useOutputAsInput() {
    if (!conversion.output) return;
    setInput(conversion.output);
    setFileName('');
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark">AWG</span>
          <span>vpn:// converter</span>
        </div>
        <div className="topbar__controls">
          <div className="segmented" aria-label="Conversion direction">
            <button type="button" className={mode === 'auto' ? 'is-active' : ''} onClick={() => setMode('auto')}>
              Auto
            </button>
            <button type="button" className={mode === 'to-vpn' ? 'is-active' : ''} onClick={() => setMode('to-vpn')}>
              AWG to vpn://
            </button>
            <button type="button" className={mode === 'to-awg' ? 'is-active' : ''} onClick={() => setMode('to-awg')}>
              vpn:// to AWG
            </button>
          </div>
          <label className="theme-select">
            <span>Theme</span>
            <select value={themeChoice} onChange={(event) => setThemeChoice(event.target.value as ThemeChoice)}>
              <option value="auto">Auto</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
      </header>

      <div className="status-bar" aria-live="polite">
        <strong>{directionLabel}</strong>
        <span data-state={conversion.detected}>{conversion.detected === 'unknown' ? 'Waiting for input' : conversion.detected}</span>
        {conversion.protocol && <span>{conversion.protocol === 'awg' ? 'AmneziaWG' : 'WireGuard'}</span>}
        {conversion.protocolVersion && <span>AWG {conversion.protocolVersion}</span>}
        {conversion.container && <span>{conversion.container}</span>}
      </div>

      <section className="workspace" aria-label="Converter workspace">
        <article className="panel input-panel">
          <div className="panel__header">
            <h1>Input</h1>
            <div className="button-row">
              <button className="ghost-button" type="button" onClick={() => setInput(exampleConfig)}>
                Example
              </button>
              <button className="ghost-button" type="button" onClick={() => { setInput(''); setFileName(''); }} disabled={!input}>
                Clear
              </button>
            </div>
          </div>

          <label
            className="drop-zone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void handleFile(event.dataTransfer.files[0]);
            }}
            >
            <input
              type="file"
              accept=".conf,.txt,text/plain"
              onChange={(event) => void handleFile(event.currentTarget.files?.[0])}
            />
            <span>{fileName || 'Drop .conf/.txt here or choose file'}</span>
          </label>

          <textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setFileName('');
            }}
            spellCheck={false}
            placeholder={inputPlaceholder}
          />

          <div className="options-row" aria-label="vpn link options" data-visible={createsVpnLink}>
            <label>
              MTU
              <input value={mtu} onChange={(event) => setMtu(event.target.value)} placeholder="1280" />
            </label>
            <label>
              Description
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Defaults to endpoint host"
              />
            </label>
          </div>
        </article>

        <article className="panel output-panel">
          <div className="panel__header">
            <h1>Output</h1>
            <div className="button-row">
              <button type="button" className="ghost-button" onClick={useOutputAsInput} disabled={!conversion.output}>
                Reuse
              </button>
              <button type="button" onClick={() => void copyOutput()} disabled={!conversion.output}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button type="button" onClick={downloadOutput} disabled={!conversion.output}>
                Download
              </button>
            </div>
          </div>

          {conversion.error && <div className="message message--error">{conversion.error}</div>}
          {conversion.warnings.map((warning) => (
            <div className="message message--warning" key={warning}>{warning}</div>
          ))}

          <textarea value={conversion.output} readOnly spellCheck={false} placeholder="Converted output appears here." />

          {conversion.json && (
            <details className="json-preview">
              <summary>JSON preview</summary>
              <pre>{JSON.stringify(conversion.json, null, 2)}</pre>
            </details>
          )}
        </article>
      </section>
    </main>
  );
}
