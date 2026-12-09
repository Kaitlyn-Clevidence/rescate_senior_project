// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// P5: MVP
// Purpose: the chart form's connection to the API. Every call goes to /api/...
// (the Vite proxy removes the "/api"). The login cookie goes along on its own.
// A 401 means the session ended, so the whole app is told to show the sign-in page.

import { reportUnauthorized } from '../auth/unauthorized'
import type {
  ChartDetail, FieldDescriptions, PatientMatch, FormDefinition, Issue, Nature, Role,
  StaffMember, Submission, SubmitResult, TraumaCause,
} from './types'

export class ApiError extends Error {
  status: number
  code: string
  issues: Issue[]

  constructor(status: number, code: string, message: string, issues: Issue[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.issues = issues
  }
}

interface Options {
  method?: 'GET' | 'POST'
  body?: unknown
}

async function request<T>(path: string, options: Options = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {}
  const isForm = options.body instanceof FormData // the browser sets the multipart header itself
  if (options.body !== undefined && !isForm) headers['content-type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'network', 'The server could not be reached')
  }

  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // an answer with no JSON body (or an empty one)
  }

  if (response.status === 401) reportUnauthorized()
  if (!response.ok) {
    const body = (data ?? {}) as { error?: string; message?: string; issues?: Issue[] }
    throw new ApiError(
      response.status,
      body.error ?? 'error',
      body.message ?? `Request failed (${response.status})`,
      Array.isArray(body.issues) ? body.issues : [],
    )
  }
  return { status: response.status, data: data as T }
}

const flag = (value: boolean | undefined) => (value ? 'true' : 'false')

export const api = {
  async natures(): Promise<Nature[]> {
    return (await request<Nature[]>('/form/natures')).data
  },

  async fields(): Promise<FieldDescriptions> {
    return (await request<FieldDescriptions>('/form/fields')).data
  },

  async incidentNumber(): Promise<string> {
    return (await request<{ incident_number: string }>('/form/incident-number')).data.incident_number
  },

  async traumaCauses(): Promise<TraumaCause[]> {
    return (await request<TraumaCause[]>('/form/trauma-causes')).data
  },

  async definition(selection: {
    callType: string
    nature: string
    fullChart?: boolean
    transport?: boolean
    vehicleAccident?: boolean
    ama?: boolean
  }): Promise<FormDefinition> {
    const query = new URLSearchParams({
      call_type: selection.callType,
      nature: selection.nature,
      full_chart: flag(selection.fullChart),
      transport: flag(selection.transport),
      vehicle_accident: flag(selection.vehicleAccident),
      ama: flag(selection.ama),
    })
    return (await request<FormDefinition>(`/form/definition?${query}`)).data
  },

  // the active staff, for the crew list
  async staff(role?: Role): Promise<StaffMember[]> {
    return (await request<StaffMember[]>(role ? `/form/staff?role=${role}` : '/form/staff')).data
  },

  async submit(chart: Submission, files: File[] = []): Promise<SubmitResult> {
    let body: unknown = chart
    if (files.length > 0) {
      const form = new FormData()
      form.append('chart', JSON.stringify(chart))
      for (const file of files) form.append('files', file)
      body = form
    }
    return (await request<SubmitResult>('/charts', { method: 'POST', body })).data
  },

  async searchPatients(q: string): Promise<PatientMatch[]> {
    return (await request<PatientMatch[]>(`/patients/search?${new URLSearchParams({ q: q.trim() })}`)).data
  },

  async detail(chartId: number): Promise<ChartDetail> {
    return (await request<ChartDetail>(`/charts/${chartId}/detail`)).data
  },
}
