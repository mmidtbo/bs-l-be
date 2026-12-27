import type { Context } from "hono";
import { getSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { verify } from "hono/jwt";
import { prisma } from "../db";
import { HttpStatus } from "../lib/http-status";
import { SECRET } from "../lib/secret";
import type { JWT_PAYLOAD } from "./auth.model";

export const AuthGuard = createMiddleware(async (c, next) => {
  const token = await getSignedCookie(c, SECRET, "access_token");

  if (!token) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Belum login",
    });
  }

  let payload: JWT_PAYLOAD;
  try {
    payload = await verify(token, SECRET, "HS256");
  } catch {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Sesi tidak valid atau sudah kedaluwarsa",
    });
  }

  let idBankSampah = payload.id_bank_sampah ?? null;
  // Backfill tenant from DB for sessions issued before id_bank_sampah was added to JWT.
  if (
    !idBankSampah &&
    payload.sub &&
    (payload.role === "petugas_bsu" || payload.role === "petugas_bsi")
  ) {
    const petugas = await prisma.petugas.findUnique({
      where: { id: payload.sub },
      select: { id_bank_sampah: true },
    });
    idBankSampah = petugas?.id_bank_sampah ?? null;
  }

  c.set("user", {
    sub: payload.sub,
    username: payload.username,
    role: payload.role,
    isSuperUser: payload.isSuperUser,
    nama_lengkap: payload.nama_lengkap,
    id_bank_sampah: idBankSampah,
  });
  await next();
});

export const RequireSuperUser = createMiddleware(async (c, next) => {
  const token = await getSignedCookie(c, SECRET, "access_token");
  if (!token) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Belum login",
    });
  }
  let payload: JWT_PAYLOAD;
  try {
    payload = await verify(token, SECRET, "HS256");
  } catch {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Sesi tidak valid atau sudah kedaluwarsa",
    });
  }
  if (payload.role !== "admin" && payload.isSuperUser !== true) {
    throw new HTTPException(HttpStatus.FORBIDDEN, {
      message: "hanya admin dan superuser yang bisa akses",
    });
  }
  await next();
});

// Resolve tenant scope from the authenticated user, never from client input for bound roles.
export function resolveUnitId(c: Context, requested?: string | null): string {
  const user = c.get("user") as JWT_PAYLOAD | undefined;

  if (user?.isSuperUser === true || user?.role === "admin") {
    const id = requested ?? user?.id_bank_sampah ?? null;
    if (!id) {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "id_bank_sampah wajib diisi",
      });
    }
    return id;
  }

  if (user?.role === "petugas_bsu" || user?.role === "petugas_bsi") {
    if (!user.id_bank_sampah) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Akun petugas belum terhubung ke unit",
      });
    }
    if (requested && requested !== user.id_bank_sampah) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Tidak boleh mengakses unit lain",
      });
    }
    return user.id_bank_sampah;
  }

  throw new HTTPException(HttpStatus.FORBIDDEN, {
    message: "Akses ditolak",
  });
}

// Resolve an optional tenant filter without allowing bound roles to cross tenants.
export function resolveOptionalUnitId(
  c: Context,
  requested?: string | null,
): string | undefined {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (user?.isSuperUser === true || user?.role === "admin") {
    return requested ?? user?.id_bank_sampah ?? undefined;
  }
  if (user?.role === "petugas_bsu" || user?.role === "petugas_bsi") {
    if (!user.id_bank_sampah) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Akun petugas belum terhubung ke unit",
      });
    }
    if (requested && requested !== user.id_bank_sampah) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Tidak boleh mengakses unit lain",
      });
    }
    return user.id_bank_sampah;
  }
  return requested ?? undefined;
}

export function requireBsu(c: Context): JWT_PAYLOAD {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (!user?.sub) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Sesi tidak valid",
    });
  }
  if (
    user.role !== "petugas_bsu" &&
    user.role !== "admin" &&
    !user.isSuperUser
  ) {
    throw new HTTPException(HttpStatus.FORBIDDEN, {
      message: "Akses ditolak",
    });
  }
  return user;
}

export function requireBsi(c: Context): JWT_PAYLOAD {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (!user?.sub) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Sesi tidak valid",
    });
  }
  if (
    user.role !== "petugas_bsi" &&
    user.role !== "admin" &&
    !user.isSuperUser
  ) {
    throw new HTTPException(HttpStatus.FORBIDDEN, {
      message: "Akses ditolak",
    });
  }
  return user;
}

// Read scope for the bank_sampah directory: null means full admin access.
export function bankSampahReadScope(
  c: Context,
): { ownId: string; includeAllBsi: boolean } | null {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (user?.isSuperUser === true || user?.role === "admin") return null;
  if (!user?.id_bank_sampah) {
    throw new HTTPException(HttpStatus.FORBIDDEN, {
      message: "Akun belum terhubung ke unit",
    });
  }
  return {
    ownId: user.id_bank_sampah,
    includeAllBsi: user.role === "petugas_bsu",
  };
}

// BSI price lists are read by any bound role for a specific BSI, never for another BSU.
export function resolveBsiPriceReadScope(
  c: Context,
  requested?: string | null,
): string | undefined {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (user?.isSuperUser === true || user?.role === "admin") {
    return requested ?? undefined;
  }
  if (user?.role === "petugas_bsi") {
    return resolveUnitId(c, requested);
  }
  if (user?.role === "petugas_bsu") {
    if (!requested) {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "id_bank_sampah BSI wajib diisi",
      });
    }
    return requested;
  }
  throw new HTTPException(HttpStatus.FORBIDDEN, {
    message: "Akses ditolak",
  });
}
