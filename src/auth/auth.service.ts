import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { prisma } from "../db";
import { HttpStatus } from "../lib/http-status";
import { renewTokens } from "./auth.helper";
import {
  LoginSchema,
  RegisterSchema,
  type AuthResponse,
  type JWT_PAYLOAD,
  type LoginRequest,
  type RegisterRequest,
} from "./auth.model";
import { deleteCookie } from "hono/cookie";

export const AuthService = {
  async register(request: RegisterRequest): Promise<AuthResponse> {
    const parsed = RegisterSchema.parse(request);

    const exist = await prisma.petugas.findUnique({
      where: {
        username: parsed.username,
      },
      select: {
        id: true,
      },
    });

    if (exist) {
      throw new HTTPException(HttpStatus.CONFLICT, {
        message: "Username ini sudah ada",
      });
    }
    const expectedTipe =
      parsed.role === "petugas_bsu"
        ? "bsu"
        : parsed.role === "petugas_bsi"
          ? "bsi"
          : null;
    const idBankSampah = parsed.id_bank_sampah ?? null;

    if (expectedTipe && !idBankSampah) {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: `Bank sampah ${expectedTipe.toUpperCase()} wajib dipilih`,
      });
    }

    if (idBankSampah) {
      const bank = await prisma.bank_sampah.findUnique({
        where: { id: idBankSampah },
        select: { tipe: true },
      });
      if (!bank) {
        throw new HTTPException(HttpStatus.NOT_FOUND, {
          message: "Bank sampah tidak ditemukan",
        });
      }
      if (expectedTipe && bank.tipe !== expectedTipe) {
        throw new HTTPException(HttpStatus.BAD_REQUEST, {
          message: `Bank sampah harus bertipe ${expectedTipe.toUpperCase()}`,
        });
      }
    }

    const password_hashed = await Bun.password.hash(parsed.password, {
      algorithm: "argon2id",
      memoryCost: 65536,
      timeCost: 3,
    });

    const data = prisma.petugas.create({
      data: {
        username: parsed.username,
        password: password_hashed,
        nama_lengkap: parsed.nama_lengkap,
        role: parsed.role,
        isSuperUser: parsed.isSuperUser ?? false,
        id_bank_sampah: idBankSampah,
      },
      select: {
        id: true,
        username: true,
        nama_lengkap: true,
        role: true,
        status: true,
        id_bank_sampah: true,
        isSuperUser: true,
        bank_sampah: {
          select: {
            id: true,
            nama: true,
            tipe: true,
          },
        },
      },
    });

    return data;
  },

  async login(c: Context, request: LoginRequest): Promise<AuthResponse> {
    const parsed = LoginSchema.parse(request);
    const user = await prisma.petugas.findUnique({
      where: {
        username: parsed.username,
      },
      select: {
        id: true,
        username: true,
        password: true,
        role: true,
        nama_lengkap: true,
        id_bank_sampah: true,
        status: true,
        isSuperUser: true,
        bank_sampah: {
          select: {
            id: true,
            nama: true,
            tipe: true,
          },
        },
      },
    });

    if (!user || user.status !== "aktif") {
      throw new HTTPException(HttpStatus.UNAUTHORIZED, {
        message: "Password atau username salah",
      });
    }

    const match = await Bun.password.verify(parsed.password, user.password);
    if (!match) {
      throw new HTTPException(HttpStatus.UNAUTHORIZED, {
        message: "Password atau username salah",
      });
    }

    await renewTokens(c, user);

    return {
      id: user.id,
      username: user.username,
      nama_lengkap: user.nama_lengkap,
      role: user.role,
      status: user.status,
      id_bank_sampah: user.id_bank_sampah,
      isSuperUser: user.isSuperUser,
      bank_sampah: user.bank_sampah ?? null,
    };
  },

  async me(c: Context) {
    const userId = c.get("user").sub;
    if (!userId) {
      throw new HTTPException(HttpStatus.UNAUTHORIZED, {
        message: "Sesi tidak valid",
      });
    }

    const user = await prisma.petugas.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        nama_lengkap: true,
        role: true,
        isSuperUser: true,
        status: true,
        id_bank_sampah: true,
        bank_sampah: {
          select: {
            id: true,
            nama: true,
            tipe: true,
          },
        },
      },
    });

    if (!user) {
      throw new HTTPException(HttpStatus.UNAUTHORIZED, {
        message: "Akun tidak ditemukan",
      });
    }

    return user;
  },

  async logout(c: Context) {
    const userId = c.get("user").sub;
    if (userId) {
      await prisma.petugas.update({
        where: {
          id: userId,
        },
        data: {
          rt_hash: null,
          expires_at: null,
        },
      });
    }
    deleteCookie(c, "access_token", {
      path: "/",
    });
    deleteCookie(c, "refresh_token", {
      path: "/",
    });
    return {
      message: "Logout berhasil",
    };
  },

  async deleteAccount(c: Context) {
    const user: JWT_PAYLOAD = c.get("user");
    if (!user.sub) {
      throw new HTTPException(HttpStatus.UNAUTHORIZED, {
        message: "Silahkan login kembali",
      });
    }
    if (user.isSuperUser === true) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Akun Super User tidak bisa di hapus",
      });
    }
    await prisma.petugas.delete({
      where: {
        id: user.sub,
      },
    });
    deleteCookie(c, "access_token", {
      path: "/",
    });
    deleteCookie(c, "refresh_token", {
      path: "/",
    });
    return {
      message: "Akun berhasil dihapus",
    };
  },
};
