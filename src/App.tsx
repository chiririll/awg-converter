import { useMemo, useRef, useState } from 'react';
import { ThemeToggle } from './ThemeToggle';
import { convertInput, inputFormats, type InputFormat, type LinkOptions, type OutputSelection } from './converter/conversion';
import { InputPanel } from './converter/panels/InputPanel';
import { Results } from './converter/panels/Results';

export default function App() {
  const [source, setSource] = useState({ text: '', fileName: '' });
  const [format, setFormat] = useState<InputFormat>('auto');
  const [outputFormat, setOutputFormat] = useState<OutputSelection>('auto');
  const [options, setOptions] = useState<LinkOptions>({ mtu: '1280', description: '' });
  const [fileError, setFileError] = useState('');
  const [revision, setRevision] = useState(0);
  const sourceRequest = useRef(0);
  const conversion = useMemo(() => convertInput(source.text, format, options), [source.text, format, options]);

  function resetResults() {
    setRevision((value) => value + 1);
  }

  function replaceInput(text: string, fileName = '') {
    sourceRequest.current++;
    setSource({ text, fileName });
    setFileError('');
    resetResults();
  }

  async function handleFile(file?: File) {
    if (!file) return;
    const request = ++sourceRequest.current;
    setFileError('');
    try {
      const text = await file.text();
      if (request === sourceRequest.current) replaceInput(text, file.name);
    } catch {
      if (request === sourceRequest.current) setFileError('Unable to open this file. Try pasting its contents instead.');
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <h1>AWG VPN Converter</h1>
        <ThemeToggle />
      </header>
      <div className="workspace">
        <InputPanel
          input={source.text}
          fileName={source.fileName}
          fileError={fileError}
          format={format}
          detectedFormat={conversion.format}
          options={options}
          onInput={replaceInput}
          onFormat={(format) => { setFormat(format); resetResults(); }}
          onExample={() => replaceInput(inputFormats[format === 'auto' ? conversion.format ?? 'config' : format].example())}
          onFile={handleFile}
          onOptions={(options) => { setOptions(options); resetResults(); }}
        />
        <Results key={revision} conversion={conversion} selection={outputFormat} onSelect={setOutputFormat} onReuse={(text) => {
          setFormat('auto');
          setOutputFormat('auto');
          replaceInput(text);
        }} />
      </div>
      <footer>Processed locally. Configs, links, and JSON may contain private keys.</footer>
    </main>
  );
}
