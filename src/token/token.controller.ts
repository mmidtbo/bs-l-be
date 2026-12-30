import { Context, Hono } from "hono";
import { tokenLimiter } from "../lib/rate-limit";
import { TokenService } from "./token.service";
import { HttpStatus } from "../lib/http-status";

const TokenController = new Hono();

TokenController.post("/", tokenLimiter, async (c: Context) => {
  const data = await TokenService.refresh(c);
  return c.json({ data }, HttpStatus.OK);
});

export default TokenController;
