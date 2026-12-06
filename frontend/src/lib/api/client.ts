import { z } from 'zod';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const DEFAULT_ERROR_MESSAGE = 'Não foi possível concluir a operação.';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function sendRequest(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const accessToken =
    typeof window !== 'undefined'
      ? window.localStorage.getItem('veridit.accessToken')
      : null;
  try {
    return await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error(
      'Não foi possível conectar ao servidor. Verifique se a API está em execução e tente novamente.',
    );
  }
}

export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  const response = await sendRequest(path, init);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.message ?? DEFAULT_ERROR_MESSAGE, response.status);
  }
  return schema.parse(body.data);
}

export async function requestWithoutEnvelope<T>(
  path: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await sendRequest(path);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(body?.message ?? DEFAULT_ERROR_MESSAGE, response.status);
  }
  return schema.parse(body);
}

export async function requestBlob(path: string): Promise<Blob> {
  const response = await sendRequest(path);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? DEFAULT_ERROR_MESSAGE, response.status);
  }
  return response.blob();
}

export const emptySchema = z.unknown();
