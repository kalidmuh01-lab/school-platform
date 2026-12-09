import { one } from "@/lib/rel";

type Level = { name: string } | { name: string }[] | null | undefined;

/** "Grade 4 East": the grade level plus the stream, so a class is never shown as just "East". */
export function classLabel(name: string, level?: Level): string {
  const grade = one(level)?.name;
  return grade ? `${grade} ${name}` : name;
}
