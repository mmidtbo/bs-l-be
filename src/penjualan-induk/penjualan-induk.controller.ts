import { Context, Hono } from "hono";
import { AuthGuard } from "../auth/auth.middleware";
import { HttpStatus } from "../lib/http-status";
import {
  PenjualanIndukRiwayatSchema,
  type CatatPenjualanIndukRequest,
} from "./penjualan-induk.model";
import { PenjualanIndukService } from "./penjualan-induk.service";

const PenjualanIndukController = new Hono();

PenjualanIndukController.use(AuthGuard);

PenjualanIndukController.post("/", async (c: Context) => {
  const body: CatatPenjualanIndukRequest = await c.req.json();
  const data = await PenjualanIndukService.catat(body, c);
  return c.json({ data }, HttpStatus.CREATED);
});

PenjualanIndukController.get("/", async (c: Context) => {
  const query = PenjualanIndukRiwayatSchema.parse(c.req.query());
  const data = await PenjualanIndukService.riwayat(query, c);
  return c.json(data, HttpStatus.OK);
});

export default PenjualanIndukController;
