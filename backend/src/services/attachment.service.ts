import path from 'node:path';
import mammoth from 'mammoth';
import { AppError } from '../middleware/errorHandler.js';
import {
  defaultAdaptionClient,
  type VisionOcrRunner
} from './adaptionClient.js';

export type AttachmentSourceType = 'pdf' | 'docx' | 'txt' | 'image';

export interface AttachmentFileInput {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}

export interface ExtractedAttachmentResult {
  extractedText: string;
  sourceType: AttachmentSourceType | 'multi';
  visualStyleSummary?: string;
  visionStatus?: 'ok' | 'unverified';
  warning?: string;
}

const VISION_UNVERIFIED_WARNING =
  'Image could not be visually analyzed automatically — logged as an unverified visual reference.';

export const REFERENCE_INTENT_KEYWORDS = [
  'reference',
  'inspiration',
  'like this',
  'action',
  'flow',
  'feature',
  'button',
  'layout',
  'section',
  'animation',
  'copy',
  'tone',
  'style',
  'design'
] as const;

const REFERENCE_INTENT_RE = new RegExp(
  `\\b(${REFERENCE_INTENT_KEYWORDS.map((k) => k.replace(/\s+/g, '\\s+')).join('|')})\\b|\\blike\\s+[a-z0-9][a-z0-9\\s-]{1,30}|https?:\\/\\/\\S+`,
  'i'
);

export function hasReferenceIntent(text: string): boolean {
  return REFERENCE_INTENT_RE.test(text);
}

export interface ParsedVisionReferenceBlocks {
  extractedText: string;
  visualStyleSummary: string;
  observedUiAndActions: string;
  hasStructuredBlocks: boolean;
}

export function parseVisionReferenceBlocks(raw: string): ParsedVisionReferenceBlocks {
  const normalized = raw.trim();
  const extractSection = (header: string): string => {
    const escaped = header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `(?:^|\\n)\\s*(?:\\d+\\.\\s*)?\\[${escaped}\\]\\s*:?\\s*([\\s\\S]*?)(?=\\n\\s*(?:\\d+\\.\\s*)?\\[(?:Extracted Text|Visual Style Summary|Observed UI & Actions|Visual Observations)\\]|$)`,
      'i'
    );
    const match = regex.exec(normalized);
    return match?.[1]?.trim() ?? '';
  };

  const extractedText = extractSection('Extracted Text');
  const visualStyleSummary = extractSection('Visual Style Summary') || extractSection('Visual Observations');
  const observedUiAndActions = extractSection('Observed UI & Actions');
  const hasStructuredBlocks = Boolean(extractedText || visualStyleSummary || observedUiAndActions);

  return {
    extractedText: extractedText || (!hasStructuredBlocks ? normalized : ''),
    visualStyleSummary,
    observedUiAndActions,
    hasStructuredBlocks
  };
}

export interface AttachmentParsers {
  parsePdf?: (buffer: Buffer) => Promise<string>;
  parseDocx?: (buffer: Buffer) => Promise<string>;
  visionOcr?: VisionOcrRunner;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

export function classifyAttachment(
  originalName: string,
  mimeType: string
): { sourceType: AttachmentSourceType; normalizedMime: string } {
  const ext = path.extname(originalName).toLowerCase();
  const mime = mimeType.toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') {
    return { sourceType: 'pdf', normalizedMime: 'application/pdf' };
  }
  if (
    ext === '.docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return {
      sourceType: 'docx',
      normalizedMime:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
  }
  if (ext === '.txt' || mime === 'text/plain') {
    return { sourceType: 'txt', normalizedMime: 'text/plain' };
  }

  if (ext in IMAGE_MIME_BY_EXT) {
    return { sourceType: 'image', normalizedMime: IMAGE_MIME_BY_EXT[ext]! };
  }
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp') {
    return { sourceType: 'image', normalizedMime: mime };
  }

  throw new AppError(
    400,
    'UNSUPPORTED_ATTACHMENT_TYPE',
    `Unsupported file '${originalName}'. Allowed formats: .pdf, .docx, .txt, .png, .jpg, .webp.`
  );
}

async function defaultParsePdf(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text.trim();
  } finally {
    await parser.destroy();
  }
}

async function defaultParseDocx(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value.trim();
}

export async function extractSingleAttachment(
  file: AttachmentFileInput,
  parsers: AttachmentParsers = {},
  options: { includeVisualStyle?: boolean } = {}
): Promise<{
  extractedText: string;
  sourceType: AttachmentSourceType;
  visualStyleSummary?: string;
  visionStatus?: 'ok' | 'unverified';
  warning?: string;
}> {
  if (file.buffer.length === 0) {
    throw new AppError(
      400,
      'EMPTY_ATTACHMENT',
      `Uploaded file '${file.originalName}' is empty.`
    );
  }

  const { sourceType, normalizedMime } = classifyAttachment(
    file.originalName,
    file.mimeType
  );

  if (sourceType === 'txt') {
    return {
      extractedText: file.buffer.toString('utf8').trim(),
      sourceType: 'txt'
    };
  }

  if (sourceType === 'pdf') {
    const parsePdf = parsers.parsePdf ?? defaultParsePdf;
    const text = await parsePdf(file.buffer);
    return { extractedText: text.trim(), sourceType: 'pdf' };
  }

  if (sourceType === 'docx') {
    const parseDocx = parsers.parseDocx ?? defaultParseDocx;
    const text = await parseDocx(file.buffer);
    return { extractedText: text.trim(), sourceType: 'docx' };
  }

  const visionOcr = parsers.visionOcr ?? defaultAdaptionClient;
  try {
    const raw = await visionOcr.extractTextFromImage({
      buffer: file.buffer,
      mimeType: normalizedMime,
      includeVisualStyle: options.includeVisualStyle
    });
    if (typeof raw === 'string') {
      return { extractedText: raw.trim(), sourceType: 'image' };
    }
    return {
      extractedText: raw.extractedText.trim(),
      sourceType: 'image',
      ...(raw.visualStyleSummary ? { visualStyleSummary: raw.visualStyleSummary.trim() } : {})
    };
  } catch (err) {
    console.warn(
      `[AttachmentService] Vision OCR failed for '${file.originalName}', using unverified fallback:`,
      err instanceof Error ? err.message : err
    );
    return {
      extractedText: '',
      sourceType: 'image',
      visionStatus: 'unverified',
      warning: VISION_UNVERIFIED_WARNING
    };
  }
}

export async function extractAttachments(
  files: AttachmentFileInput[],
  parsers: AttachmentParsers = {},
  options: { contextText?: string } = {}
): Promise<ExtractedAttachmentResult> {
  if (files.length === 0) {
    throw new AppError(
      400,
      'ATTACHMENT_REQUIRED',
      'At least one attachment file (.pdf, .docx, .txt, .png, .jpg, .webp) is required.'
    );
  }

  const includeVisualStyle = Boolean(
    options.contextText &&
      /\b(reference|inspiration|design|style|look|theme|layout|mockup|wireframe|ui)\b/i.test(
        options.contextText
      )
  );

  if (files.length === 1) {
    return extractSingleAttachment(files[0]!, parsers, { includeVisualStyle });
  }

  const results = await Promise.all(
    files.map(async (f) => ({
      name: f.originalName,
      ...(await extractSingleAttachment(f, parsers, { includeVisualStyle }))
    }))
  );

  const combined = results
    .filter((r) => r.extractedText.length > 0)
    .map((r) => `--- ${r.name} (${r.sourceType}) ---\n${r.extractedText}`)
    .join('\n\n');

  const visualStyleSummaries = results
    .map((r) => r.visualStyleSummary)
    .filter((s): s is string => Boolean(s && s.trim().length > 0));

  const hasUnverifiedVision = results.some((r) => r.visionStatus === 'unverified');

  return {
    extractedText: combined,
    sourceType: 'multi',
    ...(visualStyleSummaries.length > 0
      ? { visualStyleSummary: visualStyleSummaries.join('\n') }
      : {}),
    ...(hasUnverifiedVision
      ? { visionStatus: 'unverified' as const, warning: VISION_UNVERIFIED_WARNING }
      : {})
  };
}
