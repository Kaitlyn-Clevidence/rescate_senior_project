// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the rules for submitting a chart, between the routes and the
// repositories. It decides who may submit (role), checks the chart against the
// sponsor's rules, and only then asks ChartRepository.insertSubmitted to save it.
// It also answers the questions the form asks while it is being filled in:
// which natures exist, and which sections a chart needs.
//
// Rules (docs/tiered-form-plan.md, sections 2 and 5):
//  - admin and provider: the chart is saved, with them as creator
//  - trainee: the chart is checked like any other and then discarded, never saved
//  - board: not allowed to create charts
//  - narrative required; birth date or estimated age required
//  - the sections the registry requires for this call type and nature
//  - consent or AMA; an AMA needs a witness and has no care sections
//  - a clinic chart needs a provider (an admin counts as one); an ambulance chart needs a crew of real users
//  - a Trauma chart needs a trauma cause; ticked transport needs its five fields

import {
  NATURES_OF_CALL,
  type CallType,
  type NatureOfCall,
  type NewAmbulanceChart,
  type NewChart,
  type NewChartAttachment,
  type NewClinicChart,
} from "../domain/Chart.js";
import { INCIDENT_NUMBER_PATTERN, generateIncidentNumber } from "../domain/incidentNumber.js";
import { NATURE_LABELS } from "../domain/natureLabels.js";
import {
  SHORT_FORM_NATURES,
  allowedSections,
  natureAllowedOn,
  naturesCallTypes,
  requiredSections,
  usesFullChart,
  type SectionKey,
} from "../domain/sections.js";
import type { ChartRepository } from "../repositories/ChartRepository.js";
import type { PatientRepository } from "../repositories/PatientRepository.js";
import type { TraumaCauseRepository } from "../repositories/TraumaCauseRepository.js";
import type { Role, UserRepository } from "../repositories/UserRepository.js";
import { isDuplicateKeyError } from "../repositories/helpers.js";
import { MAX_ATTACHMENT_BYTES, detectFileType } from "./AttachmentService.js";
import type { StorageService } from "./StorageService.js";
import { randomUUID } from "node:crypto";
import { ForbiddenError, ValidationError, type Issue } from "./errors.js";

// ---- What the service receives and returns ----

export interface Actor {
  user_id: number;
  role: Role;
}

// The checkboxes on the form. Transport is also treated as ticked when the
// chart has a transport section, and AMA is worked out from the consent form.
export interface SubmitOptions {
  transport?: boolean;
  full_chart?: boolean;
  vehicle_accident?: boolean;
}

// A chart as the form sends it: a NewChart without created_by (the server sets
// that from who is logged in), plus the checkboxes.
export type ChartSubmission = (
  | Omit<NewClinicChart, "created_by">
  | Omit<NewAmbulanceChart, "created_by">
) & { options?: SubmitOptions };

export interface SubmitExtras {
  notes?: string[];
  files?: { data: Buffer; originalName: string | null }[];
}

export const MAX_NOTES = 20;
export const MAX_NOTE_LENGTH = 5000;
export const MAX_FILES = 10;
export const WITH_CHART_REASON = "Entered with the chart";

export type SubmitResult =
  | { status: "saved"; chart_id: number; chart_uuid: string }
  // a trainee's practice chart: it passed every check and was thrown away
  | { status: "practice_discarded" };

export interface NatureInfo {
  code: NatureOfCall;
  label_en: string;
  label_es: string;
  has_short_form: boolean;
  call_types: CallType[]; // the call types this nature can be picked for
}

export interface FormDefinition {
  call_type: CallType;
  nature_of_call: NatureOfCall;
  uses_full_chart: boolean;
  has_short_form: boolean;
  required_sections: SectionKey[];
  allowed_sections: SectionKey[];
  requires_trauma_cause: boolean;
}

export interface ChartServiceDeps {
  charts: Pick<ChartRepository, "insertSubmitted">;
  patients: Pick<PatientRepository, "getPatientById">;
  users: Pick<UserRepository, "findByIds">;
  traumaCauses: Pick<TraumaCauseRepository, "findById">;
  storage?: Pick<StorageService, "save" | "remove">;
}

export interface ChartService {
  submit(actor: Actor, submission: ChartSubmission, extras?: SubmitExtras): Promise<SubmitResult>;
  // A fresh incident number for a chart about to be filled in. The server is the
  // only maker of these, and the database keeps them unique.
  newIncidentNumber(): string;
  listNatures(): NatureInfo[];
  describeForm(callType: CallType, nature: NatureOfCall, options?: SubmitOptions & { ama?: boolean }): FormDefinition;
}

const MAX_NUMBER_ATTEMPTS = 5;

// ---- The rules ----

// Fields required once the transport box is ticked.
const TRANSPORT_FIELDS = [
  "destination",
  "in_transport_at",
  "arrive_destination_at",
  "transfer_of_care_at",
  "transferred_to_doctor",
] as const;

// Care given. An AMA means the patient left against advice and no care was
// given, so these cannot be on an AMA chart.
const CARE_SECTIONS = [
  "medications_given",
  "procedures_performed",
  "wound_care",
  "fluid_intake_output",
] as const;

const MAX_ESTIMATED_AGE = 130; // matches the check in migration 0006

const isBlank = (value: unknown) => typeof value !== "string" || value.trim() === "";
const isValidDate = (value: unknown) => value instanceof Date && !Number.isNaN(value.getTime());

const hasShortForm = (nature: NatureOfCall) => SHORT_FORM_NATURES.includes(nature);

export function createChartService(deps: ChartServiceDeps): ChartService {
  function optionsFor(submission: ChartSubmission) {
    const sections = submission.sections ?? {};
    const forms = sections.consent_forms ?? [];
    return {
      transport: Boolean(submission.options?.transport) || sections.transport !== undefined,
      full_chart: Boolean(submission.options?.full_chart),
      vehicle_accident: Boolean(submission.options?.vehicle_accident),
      ama: forms.some((f) => f.form_type === "ama"),
    };
  }

  async function validate(submission: ChartSubmission, extras: SubmitExtras): Promise<Issue[]> {
    const issues: Issue[] = [];
    const add = (field: string, code: string, message: string) =>
      issues.push({ field, code, message });

    // The form should never send these, but a typo must not crash the checks.
    if (!(NATURES_OF_CALL as readonly string[]).includes(submission.nature_of_call)) {
      add("nature_of_call", "unknown_nature", `"${String(submission.nature_of_call)}" is not a nature of call`);
      return issues;
    }
    if (submission.call_type !== "clinic" && submission.call_type !== "ambulance") {
      add("call_type", "unknown_call_type", "call_type must be clinic or ambulance");
      return issues;
    }

    if (!natureAllowedOn(submission.call_type, submission.nature_of_call)) {
      add("nature_of_call", "not_allowed_for_call_type", `"${submission.nature_of_call}" is only for clinic charts`);
      return issues;
    }

    // A person never types an incident number: the form shows the one the
    // server gave it. Anything else is refused, and an absent one is made at save.
    if (submission.incident_number !== undefined && !INCIDENT_NUMBER_PATTERN.test(submission.incident_number)) {
      add("incident_number", "invalid", "incident_number must be the number the server gave the form");
    }

    const sections = submission.sections ?? {};
    const options = optionsFor(submission);
    const callType = submission.call_type;

    if (!isValidDate(submission.encounter_date)) {
      add("encounter_date", "invalid_date", "encounter_date must be a valid date and time");
    }
    if (isBlank(submission.narrative)) {
      add("narrative", "required", "The narrative is required on every chart");
    }

    // ---- the call-type block ----
    if (callType === "clinic" && !("clinic" in submission && submission.clinic)) {
      add("clinic", "required", "A clinic chart needs its clinic block");
    }
    if (callType === "ambulance") {
      const block = "ambulance" in submission ? submission.ambulance : undefined;
      if (!block) add("ambulance", "required", "An ambulance chart needs its ambulance block");
      else if (block.call_category !== "scene" && block.call_category !== "transfer") {
        add("ambulance.call_category", "required", "call_category must be scene or transfer");
      }
    }

    // ---- the patient: a birth date or an estimated age is always required ----
    const ref = submission.patient;
    const checkAge = (field: string, birth: unknown, estimated: unknown) => {
      if (birth === undefined && estimated === undefined) {
        add(field, "age_required", "A birth date or an estimated age is required");
        return;
      }
      if (birth !== undefined && (!isValidDate(birth) || (birth as Date) > new Date())) {
        add(`${field}.birth_date`, "invalid_date", "The birth date must be a valid date that is not in the future");
      }
      if (
        estimated !== undefined &&
        (!Number.isInteger(estimated) || (estimated as number) < 0 || (estimated as number) > MAX_ESTIMATED_AGE)
      ) {
        add(`${field}.estimated_age`, "invalid_age", `The estimated age must be a whole number from 0 to ${MAX_ESTIMATED_AGE}`);
      }
    };
    if (ref && "patient_id" in ref) {
      const patient = await deps.patients.getPatientById(ref.patient_id);
      if (!patient) add("patient.patient_id", "not_found", "That patient does not exist");
      else checkAge("patient", patient.birth_date ?? undefined, patient.estimated_age ?? undefined);
    } else if (ref && "new_patient" in ref) {
      checkAge("patient", ref.new_patient.birth_date, ref.new_patient.estimated_age);
    } else {
      add("patient", "required", "A patient (an existing one or a new one) is required");
    }

    // ---- sections the registry does not allow on this call type ----
    const allowed: string[] = allowedSections(callType);
    for (const [key, value] of Object.entries(sections)) {
      if (value !== undefined && !allowed.includes(key)) {
        add(`sections.${key}`, "not_allowed", `"${key}" cannot be on a ${callType} chart`);
      }
    }

    // ---- the sections the registry requires ----
    const required = requiredSections(callType, submission.nature_of_call, options);
    const present = (key: string) => {
      const value = (sections as Record<string, unknown>)[key];
      return value !== undefined && !(Array.isArray(value) && value.length === 0);
    };
    for (const key of required) {
      if (key === "clinic" || key === "ambulance") continue; // checked above
      if (!present(key)) add(`sections.${key}`, "required", `${key} is required for this chart`);
    }

    // ---- consent or AMA ----
    (sections.consent_forms ?? []).forEach((form, i) => {
      const at = `sections.consent_forms.${i}`;
      if (isBlank(form.signer_name)) add(`${at}.signer_name`, "required", "The signer's name is required");
      if (!isValidDate(form.signed_at)) add(`${at}.signed_at`, "invalid_date", "signed_at must be a valid date and time");
      if (form.language !== "en" && form.language !== "es") add(`${at}.language`, "invalid", "language must be en or es");
      if (!Number.isInteger(form.text_version) || form.text_version < 1) {
        add(`${at}.text_version`, "invalid", "text_version must be a whole number of 1 or more");
      }
      if (form.form_type === "ama" && isBlank(form.witness_name)) {
        add(`${at}.witness_name`, "witness_required", "An AMA form needs a witness");
      }
    });
    if (options.ama) {
      for (const key of CARE_SECTIONS) {
        if (present(key)) add(`sections.${key}`, "not_allowed_with_ama", "No care is given on an AMA chart");
      }
    }

    // ---- transport: once ticked, five fields are required ----
    if (options.transport && sections.transport) {
      for (const field of TRANSPORT_FIELDS) {
        const value = sections.transport[field];
        const missing = field.endsWith("_at") ? !isValidDate(value) : isBlank(value);
        if (missing) add(`sections.transport.${field}`, "required", `${field} is required when transport is ticked`);
      }
    }

    // ---- medications: every one needs a name and an administration time ----
    (sections.medications_given ?? []).forEach((m, i) => {
      if (isBlank(m.medication_name)) add(`sections.medications_given.${i}.medication_name`, "required", "The medication name is required");
      if (!isValidDate(m.given_at)) add(`sections.medications_given.${i}.given_at`, "required", "Every medication needs an administration time");
    });

    // ---- crew: every member must be a real, active user; a clinic chart needs
    // at least one provider, and an admin counts as one (an AMA chart needs no crew at all, but any crew
    // that is given is still checked, so a made-up user id is caught here and
    // not as a database error) ----
    const crew = sections.crew ?? [];
    const found = await deps.users.findByIds(crew.map((c) => c.user_id));
    const byId = new Map(found.map((u) => [u.user_id, u]));
    crew.forEach((member, i) => {
      const user = byId.get(member.user_id);
      if (!user) add(`sections.crew.${i}.user_id`, "not_found", "That crew member is not a system user");
      else if (!user.is_active) add(`sections.crew.${i}.user_id`, "inactive", "That crew member's account is not active");
    });
    if (!options.ama && callType === "clinic" && crew.length > 0) {
      const hasProvider = crew.some((c) => {
        const user = byId.get(c.user_id);
        return user?.is_active && (user.role === "provider" || user.role === "admin");
      });
      if (!hasProvider) add("sections.crew", "provider_required", "A clinic chart needs at least one provider or admin");
    }

    // ---- trauma cause: required for Trauma, and it must be a real, active one ----
    const needsCause = submission.nature_of_call === "trauma";
    if (submission.trauma_cause_id === undefined) {
      if (needsCause) add("trauma_cause_id", "required", "A Trauma chart needs a trauma cause");
    } else {
      const cause = await deps.traumaCauses.findById(submission.trauma_cause_id);
      if (!cause) add("trauma_cause_id", "not_found", "That trauma cause does not exist");
      else if (!cause.is_active) add("trauma_cause_id", "inactive", "That trauma cause is no longer offered");
    }

    // ---- notes and files written with the chart ----
    const notes = extras.notes ?? [];
    if (notes.length > MAX_NOTES) add("notes", "too_many", `A chart can have at most ${MAX_NOTES} notes at submission`);
    notes.forEach((n, i) => {
      if (isBlank(n)) add(`notes.${i}`, "required", "A note cannot be empty");
      else if (n.trim().length > MAX_NOTE_LENGTH) add(`notes.${i}`, "too_long", `A note can be at most ${MAX_NOTE_LENGTH} characters`);
    });
    const files = extras.files ?? [];
    if (files.length > MAX_FILES) add("attachments", "too_many", `A chart can have at most ${MAX_FILES} attachments at submission`);
    files.forEach((f, i) => {
      if (f.data.length === 0) add(`attachments.${i}`, "empty_file", "The file is empty");
      else if (f.data.length > MAX_ATTACHMENT_BYTES) add(`attachments.${i}`, "file_too_large", "The file is over 10 MB");
      else if (!detectFileType(f.data)) add(`attachments.${i}`, "unsupported_file_type", "Only JPEG, PNG, HEIC or PDF files can be attached");
    });

    return issues;
  }

  // The chart as the repository wants it: the creator set from who is logged
  // in, the checkboxes removed, and the history of present illness filled in.
  function toNewChart(actor: Actor, submission: ChartSubmission): NewChart {
    const { options: _options, ...rest } = submission;
    const sections = { ...(rest.sections ?? {}) };
    // TODO: chart_patient_info.history_of_present_illness is NOT NULL in the
    // database, but the short forms never collect it. Store an empty string
    // until the column is made nullable (schema request to the SQL owner).
    if (sections.chart_patient_info && sections.chart_patient_info.history_of_present_illness === undefined) {
      sections.chart_patient_info = { ...sections.chart_patient_info, history_of_present_illness: "" };
    }
    return { ...rest, sections, created_by: actor.user_id } as NewChart;
  }

  return {
    async submit(actor, submission, extras = {}) {
      if (actor.role === "board") {
        throw new ForbiddenError("Board members cannot create charts");
      }
      if (actor.role !== "admin" && actor.role !== "provider" && actor.role !== "trainee") {
        throw new ForbiddenError("This user cannot create charts");
      }

      const issues = await validate(submission, extras);
      if (issues.length > 0) throw new ValidationError(issues);

      // A trainee's chart is practice: the same checks, then thrown away.
      if (actor.role === "trainee") return { status: "practice_discarded" };

      // The incident number must be unique. A clash is very unlikely, but if the
      // database reports one, the chart gets a new number and is saved again
      // (the failed attempt was rolled back whole).
      // Files go to storage first (a database cannot hold them). If the chart is
      // not saved after all, they are removed again, so nothing is left behind.
      const files = extras.files ?? [];
      if (files.length > 0 && !deps.storage) throw new Error("ChartService: attachments need a storage service");
      const stored: NewChartAttachment[] = [];
      try {
        for (const f of files) {
          const type = detectFileType(f.data)!; // checked in validate
          const key = `${randomUUID()}.${type.extension}`;
          await deps.storage!.save(key, f.data);
          stored.push({
            storage_key: key,
            file_type: type.mime,
            original_name: f.originalName?.slice(0, 255) || undefined,
            size_bytes: f.data.length,
          });
        }
        const notes = (extras.notes ?? []).map((n) => ({ note: n.trim(), reason: WITH_CHART_REASON }));

        let number = submission.incident_number ?? generateIncidentNumber();
        for (let attempt = 1; ; attempt += 1) {
          try {
            const saved = await deps.charts.insertSubmitted({
              ...toNewChart(actor, submission),
              incident_number: number,
              notes,
              attachments: stored,
            });
            return { status: "saved", chart_id: saved.chart_id, chart_uuid: saved.chart_uuid };
          } catch (error) {
            if (!isDuplicateKeyError(error) || attempt >= MAX_NUMBER_ATTEMPTS) throw error;
            number = generateIncidentNumber();
          }
        }
      } catch (error) {
        await Promise.allSettled(stored.map((a) => deps.storage!.remove(a.storage_key)));
        throw error;
      }
    },

    newIncidentNumber: () => generateIncidentNumber(),

    listNatures() {
      return NATURES_OF_CALL.map((code) => ({
        code,
        label_en: NATURE_LABELS[code].en,
        label_es: NATURE_LABELS[code].es,
        has_short_form: hasShortForm(code),
        call_types: naturesCallTypes(code),
      }));
    },

    describeForm(callType, nature, options = {}) {
      const full = usesFullChart(callType, nature, Boolean(options.full_chart));
      return {
        call_type: callType,
        nature_of_call: nature,
        uses_full_chart: full,
        has_short_form: callType === "clinic" && hasShortForm(nature),
        required_sections: requiredSections(callType, nature, {
          transport: Boolean(options.transport),
          full_chart: Boolean(options.full_chart),
          vehicle_accident: Boolean(options.vehicle_accident),
          ama: Boolean(options.ama),
        }),
        allowed_sections: allowedSections(callType),
        requires_trauma_cause: nature === "trauma",
      };
    },
  };
}
