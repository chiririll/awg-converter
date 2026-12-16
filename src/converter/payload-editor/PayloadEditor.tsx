import type { usePayloadEditor } from './usePayloadEditor';

export function PayloadEditor({ editor, onViewLink }: { editor: ReturnType<typeof usePayloadEditor>; onViewLink: () => void }) {
  const { applied, dirty, embedded, fields, editorError, text, changeText, openField, closeField, updateJson, resetJson } = editor;
  const editorTitle = embedded ? 'Edit last_config' : 'Embedded JSON';

  return (
    <article className="panel json-panel" aria-labelledby="json-title">
      <div className="panel__header">
        <h2 id="json-title">{editorTitle}</h2>
        <span className="badge" role="status">{dirty ? 'Unapplied edits' : applied ? 'Link updated' : 'Ready to edit'}</span>
      </div>
      <p className="hint" id="json-help">{embedded ? 'Edit last_config without escaping quotes. If it contains a config string, the native export uses that string. Keep the edits in your draft or rebuild the link directly.' : 'Edit the payload, then rebuild the VPN link. Your source input stays unchanged. Changing the input or conversion options resets this editor.'}</p>
      {!embedded && fields.length > 0 && (
        <label className="field-select">
          Edit a nested field
          <select value="" onChange={(event) => {
            if (event.target.value) openField(fields[Number(event.target.value)]);
          }}>
            <option value="">Choose a last_config field</option>
            {fields.map((field, index) => <option key={index} value={index}>Container {field.index + 1} · {field.protocol} · last_config</option>)}
          </select>
        </label>
      )}
      <textarea
        id="payload-json"
        ref={editor.ref}
        aria-labelledby="json-title"
        aria-describedby={editorError ? 'json-help json-error' : 'json-help'}
        aria-invalid={!!editorError}
        value={text}
        onChange={(event) => changeText(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
      />
      {editorError && <p id="json-error" className="message message--error" role="alert">{editorError}</p>}
      <div className="button-row">
        <button type="button" onClick={() => updateJson('apply')} disabled={!dirty}>Rebuild VPN link</button>
        <button type="button" className="ghost-button" onClick={() => updateJson('format')}>Format JSON</button>
        {embedded ? (
          <>
            <button type="button" className="ghost-button" onClick={() => updateJson('merge')}>Keep in draft</button>
            <button type="button" className="ghost-button" onClick={closeField}>Cancel nested edit</button>
          </>
        ) : (
          <button type="button" className="ghost-button" onClick={resetJson} disabled={!dirty && !applied}>Reset to source</button>
        )}
        {applied && !dirty && <a className="text-link" href="#output-title" onClick={onViewLink}>View updated link ↑</a>}
      </div>
    </article>
  );
}
