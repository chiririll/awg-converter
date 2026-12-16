import { useMemo, useRef, useState } from 'react';
import { convertOutput, outputFormats, type convertInput, type OutputSelection } from '../conversion';
import { PayloadEditor } from '../payload-editor/PayloadEditor';
import { usePayloadEditor } from '../payload-editor/usePayloadEditor';

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Results({ conversion, selection, onSelect, onReuse }: {
  conversion: ReturnType<typeof convertInput>;
  selection: OutputSelection;
  onSelect: (format: OutputSelection) => void;
  onReuse: (text: string) => void;
}) {
  const [cleared, setCleared] = useState(false);
  const [feedback, setFeedback] = useState('');
  const outputEditor = useRef<HTMLTextAreaElement>(null);
  const { source, format: inputFormat, error: inputError } = conversion;
  const editor = usePayloadEditor(source?.payload?.json, {
    onChange: () => setFeedback(''),
    onRebuild: () => selectOutput('amnezia'),
    onReset: () => selectOutput('auto'),
  });
  const { applied, dirty } = editor;
  const result = useMemo(() => source && inputFormat && convertOutput(
    applied ? { payload: applied, warnings: [] } : source,
    selection,
    inputFormat,
  ), [source, inputFormat, applied, selection]);
  const output = cleared ? '' : result?.text ?? '';
  const error = inputError ?? (cleared ? undefined : result?.error);
  const showEditor = !!source?.payload;

  function selectOutput(format: OutputSelection) {
    onSelect(format);
    setCleared(false);
    setFeedback('');
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setFeedback('Copied to clipboard.');
    } catch {
      outputEditor.current?.focus();
      outputEditor.current?.select();
      setFeedback('Clipboard unavailable. The output is selected so you can copy it manually.');
    }
  }

  return (
    <>
      <section className="panel" aria-labelledby="output-title">
        <h2 id="output-title">Output</h2>
        <div className="panel__toolbar">
          <select aria-label="Output format" value={selection} onChange={(event) => selectOutput(event.target.value as OutputSelection)}>
            <option value="auto">{result && selection === 'auto' ? `Auto · ${outputFormats[result.format].label}` : 'Auto'}</option>
            {Object.entries(outputFormats).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <div className="button-row">
            <button className="key-button" type="button" aria-label="Clear output" title="Clear output" onClick={() => { setCleared(true); setFeedback(''); }} disabled={!output}>X</button>
            <button className="key-button" type="button" aria-label="Copy output" title="Copy output" onClick={() => void copyOutput()} disabled={dirty || !output}>C</button>
            <button className="key-button" type="button" aria-label="Download output" title="Download output" onClick={() => result && download(output, outputFormats[result.format].filename)} disabled={dirty || !output}>D</button>
          </div>
        </div>
        <textarea
          ref={outputEditor}
          aria-label="Output text"
          aria-describedby={error ? 'conversion-error' : undefined}
          value={output}
          readOnly
          spellCheck={false}
          placeholder={cleared ? 'Output cleared. Change the input or select another output format.' : 'Converted output appears here.'}
        />
        {error && <p id="conversion-error" className="message message--error" role="alert">{error}</p>}
        <p className="hint result-status" role="status">{dirty ? 'Rebuild the link to copy or download the latest JSON edits.' : feedback || (applied && !cleared ? 'Link rebuilt from edited JSON.' : '')}</p>
        {!applied && source?.warnings.map((warning, index) => <p className="message message--warning" key={index}>{warning}</p>)}
        {output && <button className="text-link" type="button" onClick={() => onReuse(output)} disabled={dirty}>Use as input</button>}
      </section>
      {showEditor && (
        <details className="editor-disclosure">
          <summary>Edit embedded JSON</summary>
          <PayloadEditor editor={editor} onViewLink={() => selectOutput('amnezia')} />
        </details>
      )}
    </>
  );
}
