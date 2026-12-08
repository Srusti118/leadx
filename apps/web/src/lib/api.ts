const API_BASE = import.meta.env.VITE_API_URL ?? ''

export class ApiError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly details?: unknown

  public constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.name = 'ApiError'
  }
}

export const buildApiUrl = (path: string): string => `${API_BASE}${path}`

export const apiRequest = async <TResponse>(
  path: string,
  options?: RequestInit,
): Promise<TResponse> => {
  const response = await fetch(buildApiUrl(path), {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  })

  if (response.status === 204) {
    return undefined as TResponse
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? ((await response.json()) as Record<string, unknown>) : null

  if (!response.ok) {
    const message =
      (payload?.message as string | undefined) ??
      `Request failed with status ${response.status}`
    const code = (payload?.error as string | undefined) ?? 'API_ERROR'
    throw new ApiError(response.status, message, code, payload?.details)
  }

  return payload as TResponse
}
