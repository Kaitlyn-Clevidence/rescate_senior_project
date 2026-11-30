// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: incident numbers. Every chart generates a unique number

import { randomInt } from "node:crypto";

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const ENDING_LENGTH = 6;

// "RSC-20261128-K7M2QX"
export const INCIDENT_NUMBER_PATTERN = /^RSC-\d{8}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;

export function generateIncidentNumber(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  let ending = "";
  for (let i = 0; i < ENDING_LENGTH; i += 1) ending += ALPHABET[randomInt(ALPHABET.length)];
  return `RSC-${day}-${ending}`;
}
