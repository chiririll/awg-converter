import { errorMessage } from './conversion-errors.ts';
import { inputFormats, outputFormats, type InputFormat, type LinkOptions, type OutputFormat, type OutputSelection, type SourceResult } from './formats.ts';

export { inputFormats, outputFormats } from './formats.ts';
export type { InputFormat, LinkOptions, OutputFormat, OutputSelection, Payload, SourceResult } from './formats.ts';
export { errorMessage } from './conversion-errors.ts';

function readAuto(input: string, options: LinkOptions): { format: keyof typeof inputFormats; source: SourceResult } {
  for (const format of Object.keys(inputFormats) as Array<keyof typeof inputFormats>) {
    const source = inputFormats[format].probe(input, options);
    if (source) return { format, source };
  }
  throw new Error('Paste a native config, VPN link, or JSON payload, or choose its input format.');
}

export function convertInput(input: string, format: InputFormat, options: LinkOptions): {
  source?: SourceResult;
  format?: keyof typeof inputFormats;
  error?: string;
} {
  if (!input.trim()) return {};
  try {
    return format === 'auto' ? readAuto(input, options) : { format, source: inputFormats[format].read(input, options) };
  } catch (error) {
    return { error: errorMessage(error, 'Unable to read the selected input format.') };
  }
}

export function convertOutput(source: SourceResult, selection: OutputSelection, inputFormat: keyof typeof inputFormats): {
  format: OutputFormat;
  text?: string;
  error?: string;
} {
  const [preferred, ...fallbacks] = selection === 'auto' ? inputFormats[inputFormat].autoOutput : [selection];
  const write = (format: OutputFormat) => ({ format, text: outputFormats[format].write(source) });
  try {
    return write(preferred);
  } catch (error) {
    for (const format of fallbacks) {
      try { return write(format); } catch { /* Preserve the error for the preferred output. */ }
    }
    return { format: preferred, error: errorMessage(error, 'Unable to convert to the selected output format.') };
  }
}
