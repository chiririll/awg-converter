import { Alert, Badge, Button, Group, Select, Stack, Text, Textarea } from '@mantine/core';
import type { usePayloadEditor } from './usePayloadEditor';

export function PayloadEditor({ editor, onViewLink }: { editor: ReturnType<typeof usePayloadEditor>; onViewLink: () => void }) {
  const { applied, dirty, embedded, fields, editorError, text, changeText, openField, closeField, updateJson, resetJson } = editor;
  return <Stack gap="sm" mt="md">
    <Group>
      <Badge variant="light" role="status">{dirty ? 'Unapplied edits' : applied ? 'Link updated' : 'Ready to edit'}</Badge>
      {applied && !dirty && <Button variant="subtle" size="compact-sm" onClick={onViewLink}>View updated link</Button>}
    </Group>
    <Text size="sm" c="dimmed" id="json-help">{embedded ? 'If last_config contains a config string, native export uses that string. Keep changes in the draft or apply them now.' : 'Edit the payload, then apply your draft. This resets presentation overrides but leaves your input unchanged.'}</Text>
    {!embedded && fields.length > 0 && <Select label="Edit a nested field" placeholder="Choose a last_config field" value={null} data={fields.map((field, index) => ({ value: String(index), label: `Container ${field.index + 1} · ${field.protocol} · last_config` }))} onChange={(value) => { if (value !== null) openField(fields[Number(value)]); }} />}
    <Textarea className="config-text" rows={10} ref={editor.ref} label={embedded ? 'Edit last_config' : 'Embedded JSON'} aria-describedby={editorError ? 'json-help json-error' : 'json-help'} aria-invalid={!!editorError} value={text} onChange={(event) => changeText(event.target.value)} spellCheck={false} autoCapitalize="off" autoComplete="off" />
    {editorError && <Alert color="red" id="json-error" role="alert">{editorError}</Alert>}
    <Group gap="xs">
      <Button onClick={() => updateJson('apply')} disabled={!dirty}>Apply JSON and rebuild</Button>
      <Button variant="default" onClick={() => updateJson('format')}>Format JSON</Button>
      {embedded ? <>
        <Button variant="default" onClick={() => updateJson('merge')}>Keep in draft</Button>
        <Button variant="subtle" onClick={closeField}>Cancel nested edit</Button>
      </> : <Button variant="subtle" onClick={resetJson} disabled={!dirty && !applied}>Reset JSON to source</Button>}
    </Group>
  </Stack>;
}
