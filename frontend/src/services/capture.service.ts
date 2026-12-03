import { z } from 'zod';
import {
  emptySchema,
  request,
  requestBlob,
  requestWithoutEnvelope,
} from '@/lib/api/client';
import type {
  CaptureDetails,
  CaptureInput,
  CaptureRecord,
  CaptureRecordPage,
  CapturedScreenshot,
} from '@/types/veridit';

const captureStatusSchema = z.enum([
  'IN_PROGRESS',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
]);

const captureRecordSchema = z.object({
  id: z.number(),
  title: z.string(),
  siteUrl: z.string(),
  status: captureStatusSchema,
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

const listedCaptureRecordSchema = z.object({
  id: z.number(),
  title: z.string(),
  status: captureStatusSchema,
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  screenshotCount: z.number(),
});

const captureRecordPageSchema = z.object({
  data: z.array(listedCaptureRecordSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

const recordArtifactSchema = z.object({
  id: z.number(),
  artifactType: z.string(),
  fileName: z.string(),
  sizeBytes: z.number(),
  sha256: z.string(),
  sourceUrl: z.string().nullable(),
  createdAt: z.string(),
});

const captureDetailsSchema = captureRecordSchema.extend({
  responsibleName: z.string().nullable(),
  recordedDataTypes: z.array(z.enum(['SCREENSHOT', 'VIDEO'])),
  screenshotCount: z.number(),
  videoCount: z.number(),
  session: z.object({
    browserVersion: z.string().nullable(),
    userAgent: z.string().nullable(),
    viewport: z.string().nullable(),
  }),
  artifacts: z.array(recordArtifactSchema),
});

export const captureService = {
  list: (page: number, limit: number) =>
    requestWithoutEnvelope<CaptureRecordPage>(
      `/captures?page=${page}&limit=${limit}`,
      captureRecordPageSchema,
    ),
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
  getDetails: (recordId: number) =>
    requestWithoutEnvelope<CaptureDetails>(
      `/captures/${recordId}`,
      captureDetailsSchema,
    ),
  downloadReport: (recordId: number) =>
    requestBlob(`/captures/${recordId}/report`),
  downloadZip: (recordId: number) => requestBlob(`/captures/${recordId}/zip`),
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
