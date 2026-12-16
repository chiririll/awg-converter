import { useState } from 'react';
import { inputFormats, type InputFormat, type LinkOptions } from '../conversion';

interface InputPanelProps {
  input: string;
  format: InputFormat;
  detectedFormat?: keyof typeof inputFormats;
  options: LinkOptions;
  fileName: string;
  fileError: string;
  onInput: (text: string) => void;
  onFormat: (format: InputFormat) => void;
  onExample: () => void;
  onFile: (file?: File) => Promise<void>;
  onOptions: (options: LinkOptions) => void;
}

export function InputPanel({ input, format, detectedFormat, options, fileName, fileError, onInput, onFormat, onExample, onFile, onOptions }: InputPanelProps) {
  const [dragging, setDragging] = useState(false);
  const activeFormat = format === 'auto' ? detectedFormat : format;

  return (
    <section className="panel" aria-labelledby="input-title">
      <h2 id="input-title">Input</h2>
      <div className="panel__toolbar">
        <select aria-label="Input format" value={format} onChange={(event) => onFormat(event.target.value as InputFormat)}>
          <option value="auto">{detectedFormat && format === 'auto' ? `Auto · ${inputFormats[detectedFormat].label}` : 'Auto-detect'}</option>
          {Object.entries(inputFormats).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="button-row">
          <button className="key-button" type="button" aria-label="Load example" title="Load example" onClick={onExample}>E</button>
          <button className="key-button" type="button" aria-label="Clear input" title="Clear input" onClick={() => onInput('')} disabled={!input && !fileName && !fileError}>X</button>
        </div>
      </div>
      <textarea
        aria-label="Input text"
        value={input}
        onChange={(event) => onInput(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        placeholder={format === 'auto' ? 'Paste a native config, VPN link, or JSON payload…' : inputFormats[format].placeholder}
      />
      <label
        className="drop-zone"
        data-dragging={dragging}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void onFile(event.dataTransfer.files[0]);
        }}
      >
        <input type="file" accept=".conf,.txt,.json,text/plain,application/json" aria-label="Browse for a config, link, or JSON file" onChange={(event) => {
          void onFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }} />
        <span>{fileName ? `Loaded: ${fileName} · Choose another file` : 'Drop a file here or browse'}</span>
      </label>
      {fileError && <p className="message message--error" role="alert">{fileError}</p>}
      {(activeFormat === 'config' || activeFormat === 'wrapped') && (
        <details className="options">
          <summary>Amnezia link options</summary>
          <div className="options-row">
            <label>
              MTU
              <input value={options.mtu} onChange={(event) => onOptions({ ...options, mtu: event.target.value })} inputMode="numeric" placeholder="1280" />
            </label>
            <label>
              Description
              <input value={options.description} onChange={(event) => onOptions({ ...options, description: event.target.value })} placeholder="Defaults to endpoint host" />
            </label>
          </div>
        </details>
      )}
    </section>
  );
}
