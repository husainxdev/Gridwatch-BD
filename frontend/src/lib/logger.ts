export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  level: LogLevel;
  event: string;
  timestampIso: string;
  context?: Record<string, unknown>;
}

export function logStructured(
  level: LogLevel,
  event: string,
  context?: Record<string, unknown>,
): void {
  const entry: StructuredLogEntry = {
    level,
    event,
    timestampIso: new Date().toISOString(),
    ...(context ? { context } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
