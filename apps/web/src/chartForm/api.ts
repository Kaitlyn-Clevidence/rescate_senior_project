// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the chart form's connection to the API. Every call goes to /api/...
// (the Vite proxy removes the "/api"). Saving a chart needs the demo user's id
// in the X-Demo-User header (DEMO ONLY: login does not exist in this branch).

import type {
  ChartDetail, FieldDescriptions, FormDefinition, Issue, Nature, Role,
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
  user?: number
  body?: unknown
}

async function request<T>(path: string, options: Options = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.user !== undefined) headers['x-demo-user'] = String(options.user)

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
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

  // DEMO ONLY: the staff list for the "who am I" picker and the crew list
  async staff(role?: Role): Promise<StaffMember[]> {
    return (await request<StaffMember[]>(role ? `/form/staff?role=${role}` : '/form/staff')).data
  },

  async submit(user: number, chart: Submission): Promise<SubmitResult> {
    return (await request<SubmitResult>('/charts', { method: 'POST', user, body: chart })).data
  },

  async detail(chartId: number): Promise<ChartDetail> {
    return (await request<ChartDetail>(`/charts/${chartId}/detail`)).data
  },
}
