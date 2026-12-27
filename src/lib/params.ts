import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { HttpStatus } from "./http-status";

export function param(c: Context, name: string): string {
  const value = c.req.param(name);
  if (!value) {
    throw new HTTPException(HttpStatus.BAD_REQUEST, {
      message: `Parameter ${name} wajib diisi`,
    });
  }
  return value;
}
