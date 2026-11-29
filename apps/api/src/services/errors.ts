// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the errors the services throw, so the routes can turn each into the
// right HTTP answer without the service knowing about HTTP.

// One thing wrong with a submitted chart. `field` is a dotted path the form can
// use to highlight the input ("narrative", "patient.estimated_age",
// "sections.vitals", "sections.crew.0.user_id"). `code` is stable and short, so
// the form can show it in English or Spanish; `message` is English, for logs and
// for developers.
export interface Issue {
  field: string;
  code: string;
  message: string;
}

// The chart breaks one or more rules. The form should show every issue.
export class ValidationError extends Error {
  readonly issues: Issue[];

  constructor(issues: Issue[]) {
    super(`The chart has ${issues.length} problem${issues.length === 1 ? "" : "s"}`);
    this.name = "ValidationError";
    this.issues = issues;
  }
}

// This user is not allowed to do this (for example, a board member creating a chart).
export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}
