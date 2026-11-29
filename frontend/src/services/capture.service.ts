import { z } from 'zod';
import {
  emptySchema,
  request,
  requestBlob,
  requestWithoutEnvelope,
} from '@/lib/api/client';
import type {
  CaptureInput,
  CaptureRecord,
  CapturedScreenshot,
} from '@/types/veridit';

const captureRecordSchema = z.object({
  id: z.number(),
  title: z.string(),
  siteUrl: z.string(),
  status: z.enum(['IN_PROGRESS', 'PROCESSING', 'COMPLETED', 'FAILED']),
  failureReason: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});

const capturedScreenshotSchema = z.object({
  id: z.number(),
  fileName: z.string(),
  sizeBytes: z.number(),
  sha256: z.string(),
  sourceUrl: z.string(),
});

export const captureService = {
  start: (title: string, siteUrl: string) =>
    request<CaptureRecord>('/captures', captureRecordSchema, {
      method: 'POST',
      body: JSON.stringify({ title, siteUrl }),
    }),
  get: (recordId: number) =>
    requestWithoutEnvelope<CaptureRecord>(
      `/captures/${recordId}`,
      captureRecordSchema,
    ),
  getPreview: (recordId: number) =>
    requestBlob(`/captures/${recordId}/preview`),
  sendInput: (recordId: number, input: CaptureInput) =>
    request(`/captures/${recordId}/input`, emptySchema, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  captureScreenshot: (recordId: number) =>
    request<CapturedScreenshot>(
      `/captures/${recordId}/screenshots`,
      capturedScreenshotSchema,
      { method: 'POST' },
    ),
  complete: (recordId: number) =>
    request<CaptureRecord>(
      `/captures/${recordId}/complete`,
      captureRecordSchema,
      { method: 'POST' },
    ),
};
