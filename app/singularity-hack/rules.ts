import { z } from "zod";
export const tracks = [
  "Cyberwave AI Hardware Track",
  "Health & Emergency Services",
  "FinTech",
  "Environmental",
] as const;
export type Entry = {
  members: string[];
  email: string;
  phone: string;
  track: string;
};
export type Team = {
  status?: string;
  original: string[];
  revision: number;
  response: Entry | null;
};
export const phonePattern = "(?:\\+91[ ]?)?[6-9][0-9]{9}";
export function validate(input: unknown, limit: number) {
  const result = z
    .object({
      members: z
        .array(
          z
            .string()
            .trim()
            .min(1)
            .max(100)
            .regex(/\p{L}/u)
            .refine((v) => !v.includes("|")),
        )
        .min(2)
        .max(limit),
      email: z
        .email()
        .max(180)
        .refine((v) => !v.includes("|")),
      phone: z
        .string()
        .trim()
        .regex(new RegExp("^" + phonePattern + "$")),
      track: z.enum(tracks),
    })
    .strict()
    .safeParse(input);
  if (!result.success) return;
  const keys = result.data.members.map((name) =>
    name.normalize("NFKC").replace(/\s+/g, " ").toLowerCase(),
  );
  if (new Set(keys).size !== keys.length) return;
  return result.data;
}
export function choose(names: string[], index: number, value: string) {
  const next = [...names],
    other = names.indexOf(value);
  if (other >= 0) next[other] = names[index];
  next[index] = value;
  return next;
}
