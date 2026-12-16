import { useMemo, useRef, useState } from 'react';
import { encodeVpnLinkPayload, parseVpnLinkJson, type AmneziaConfig } from '../../lib/awg-vpn';
import { errorMessage } from '../conversion/conversion-errors';

type EmbeddedConfig = { index: number; protocol: 'awg' | 'wireguard'; text: string };

function embeddedConfigs(text: string): EmbeddedConfig[] {
  try {
    const { containers } = parseVpnLinkJson(text);
    if (!Array.isArray(containers)) return [];
    return containers.flatMap((container, index) =>
      (['awg', 'wireguard'] as const).flatMap((protocol) => {
        const text = container?.[protocol]?.last_config;
        return typeof text === 'string' ? [{ index, protocol, text }] : [];
      }),
    );
  } catch {
    return [];
  }
}

function formatJson(json: AmneziaConfig): string {
  return JSON.stringify(json, null, 2);
}

export function usePayloadEditor(source: AmneziaConfig | undefined, options: {
  onChange: () => void;
  onRebuild: () => void;
  onReset: () => void;
}) {
  const originalText = useMemo(() => source ? formatJson(source) : '', [source]);
  const [draft, setDraft] = useState(originalText);
  const [embedded, setEmbedded] = useState<EmbeddedConfig>();
  const [applied, setApplied] = useState<{ json: AmneziaConfig; link: string; text: string }>();
  const [editorError, setEditorError] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const fields = useMemo(() => embeddedConfigs(draft), [draft]);
  const dirty = draft !== (applied?.text ?? originalText) || !!embedded;
  const text = embedded?.text ?? draft;

  function changeText(text: string) {
    if (embedded) setEmbedded({ ...embedded, text });
    else setDraft(text);
    setEditorError('');
    options.onChange();
  }

  function openField(field: EmbeddedConfig | undefined) {
    if (!field) return;
    let text = field.text;
    try { text = formatJson(parseVpnLinkJson(text)); } catch { /* Keep malformed source editable. */ }
    setEmbedded({ ...field, text });
    setEditorError('');
    options.onChange();
    ref.current?.focus();
  }

  function closeField() {
    setEmbedded(undefined);
    setEditorError('');
  }

  function updateJson(action: 'format' | 'apply' | 'merge') {
    try {
      const edited = parseVpnLinkJson(text);
      if (action === 'format') {
        changeText(formatJson(edited));
        return;
      }

      const json = embedded ? parseVpnLinkJson(draft) : edited;
      if (embedded) {
        const protocol = json.containers?.[embedded.index]?.[embedded.protocol];
        if (!protocol) throw new Error('The selected last_config field is no longer available.');
        protocol.last_config = formatJson(edited);
      }

      const formatted = formatJson(json);
      if (action === 'apply') {
        setApplied({ json, link: encodeVpnLinkPayload(json), text: formatted });
        options.onRebuild();
      }
      setDraft(formatted);
      closeField();
      options.onChange();
    } catch (error) {
      const message = errorMessage(error, 'Unable to read the JSON.');
      setEditorError(error instanceof SyntaxError ? `Invalid JSON: ${message}` : message);
      ref.current?.focus();
    }
  }

  function resetJson() {
    setApplied(undefined);
    setDraft(originalText);
    closeField();
    options.onReset();
  }

  return { applied, dirty, embedded, fields, editorError, text, ref, changeText, openField, closeField, updateJson, resetJson };
}
