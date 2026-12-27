import type { Permission, ProofClaims } from "@knit-arcade/contracts";
import type { Context } from "hono";
import { z } from "zod";

import { Refusal } from "../../refusal.ts";
import type { Actor } from "./audit.ts";

export interface AdministrationEnvironment {
  Variables: { requestId: string; claims: ProofClaims };
}
export type RequestContext = Context<AdministrationEnvironment>;

export const idSchema = z.uuid().transform((id) => id.toLowerCase());

export function hasPermission(context: RequestContext, permission: Permission): boolean {
  return context.get("claims").permissions.includes(permission);
}

export function readActor(context: RequestContext): Actor {
  const { sub, name } = context.get("claims");
  return { administratorId: sub, name };
}

/** The JSON of a request, or undefined if it is none, or has something that the database cannot store. */
export function readJson(text: string): unknown {
  // PostgreSQL cannot store this character. An escaped backslash before it makes it a normal text.
  if (text.replaceAll(String.raw`\\`, "").includes(String.raw`\u0000`)) return undefined;
  try {
    const json: unknown = JSON.parse(text);
    return json;
  } catch {
    return undefined;
  }
}

export function forbidden(permission: Permission): Refusal {
  const message = "The administrator lacks a permission";
  return new Refusal(403, "forbidden", message, { details: { permission } });
}

export function requirePermission(context: RequestContext, permission: Permission): void {
  if (!hasPermission(context, permission)) throw forbidden(permission);
}
