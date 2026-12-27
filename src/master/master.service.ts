import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type {
  bank_sampahUpdateInput,
  jenis_sampahUpdateInput,
  pengepulUpdateInput,
  wargaUpdateInput,
} from "../../prisma/generated/models";
import { prisma } from "../db";
import { HttpStatus } from "../lib/http-status";
import {
  bankSampahReadScope,
  resolveBsiPriceReadScope,
  resolveOptionalUnitId,
  resolveUnitId,
} from "../auth/auth.middleware";
import {
  pageMeta,
  type BankSampahPaginationQuery,
  type JenisSampahPaginationQuery,
  type PengepulPaginationQuery,
  type WargaPaginationQuery,
} from "../lib/pagination";
import {
  CreateBankSampahSchema,
  CreateHargaBSISchema,
  CreateJenisSampahBSUSchema,
  CreateJenisSampahPengepulSchema,
  CreateJenisSampahSchema,
  CreatePengepulSchema,
  CreateWargaSchema,
  DeleteHargaBSISchema,
  DeleteHargaBSUSchema,
  DeleteHargaPengepulSchema,
  DeleteJenisSampahSchema,
  DeleteWargaSchema,
  UpdateBankSampahSchema,
  UpdateHargaBSISchema,
  UpdateJenisSampahBSUSchema,
  UpdateJenisSampahPengepulSchema,
  UpdateJenisSampahSchema,
  UpdatePengepulSchema,
  UpdateWargaSchema,
  type CreateBankSampahRequest,
  type CreateHargaBSIRequest,
  type CreateJenisSampahBSURequest,
  type CreateJenisSampahPengepulRequest,
  type CreateJenisSampahRequest,
  type CreatePengepulRequest,
  type CreateWargaRequest,
  type DeleteBankSampahRequest,
  type DeleteHargaBSIRequest,
  type DeleteHargaBSURequest,
  type DeleteHargaPengepulRequest,
  type DeleteJenisSampahRequest,
  type DeletePengepulRequest,
  type DeleteWargaRequest,
  type ParamIdRequest,
  type UpdateBankSampahRequest,
  type UpdateHargaBSIRequest,
  type UpdateJenisSampahBSURequest,
  type UpdateJenisSampahPengepulRequest,
  type UpdateJenisSampahRequest,
  type UpdatePengepulRequest,
  type UpdateWargaRequest,
} from "./master.model";
import {
  QueryListBankSampah,
  QueryListJenisSampah,
  QuerylistJenisSampahBSI,
  QueryListJenisSampahBSU,
  QueryListJenisSampahPengepul,
  QueryListPengepul,
  QueryListWarga,
} from "./master.query";

export const MasterService = {
  async createJenisSampah(request: CreateJenisSampahRequest) {
    const parsed = CreateJenisSampahSchema.parse(request);
    const jenis_sampah = await prisma.jenis_sampah.create({
      data: {
        nama_sampah: parsed.nama_sampah,
        deskripsi: parsed.deskripsi ?? null,
        satuan: parsed.satuan,
      },
    });
    return jenis_sampah;
  },
  async createHargaSampahBSI(request: CreateHargaBSIRequest, c: Context) {
    const parsed = CreateHargaBSISchema.parse(request);
    const idBankSampah = resolveUnitId(c, parsed.id_bank_sampah);
    const bank_sampah = await prisma.bank_sampah.findUnique({
      where: {
        id: idBankSampah,
      },
    });
    if (!bank_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah tidak ditemukan",
      });
    }
    if (bank_sampah.tipe !== "bsi") {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "Bank sampah bukan BSI",
      });
    }
    const jenis_sampah = await prisma.jenis_sampah.findUnique({
      where: {
        id: parsed.id_jenis_sampah,
      },
    });
    if (!jenis_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis sampah tidak ditemukan",
      });
    }
    const exist = await prisma.harga_sampah_bsi.findUnique({
      where: {
        id_bank_sampah_id_jenis_sampah: {
          id_bank_sampah: idBankSampah,
          id_jenis_sampah: parsed.id_jenis_sampah,
        },
      },
    });
    if (exist) {
      throw new HTTPException(HttpStatus.CONFLICT, {
        message: "Harga untuk jenis sampah ini sudah ada",
      });
    }
    const data = await prisma.harga_sampah_bsi.create({
      data: {
        id_bank_sampah: idBankSampah,
        id_jenis_sampah: parsed.id_jenis_sampah,
        harga_bsi: parsed.harga_bsi,
      },
    });
    return data;
  },
  async createHargaSampahBSU(request: CreateJenisSampahBSURequest, c: Context) {
    const parsed = CreateJenisSampahBSUSchema.parse(request);
    const idBankSampah = resolveUnitId(c, parsed.id_bank_sampah);
    const bank_sampah = await prisma.bank_sampah.findUnique({
      where: {
        id: idBankSampah,
      },
    });
    if (!bank_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah tidak ditemukan",
      });
    }
    if (bank_sampah.tipe !== "bsu") {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "Bank sampah bukan BSU",
      });
    }
    const jenis_sampah = await prisma.jenis_sampah.findUnique({
      where: {
        id: parsed.id_jenis_sampah,
      },
    });
    if (!jenis_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis sampah tidak ditemukan",
      });
    }
    const exist = await prisma.harga_sampah_bsu.findUnique({
      where: {
        id_bank_sampah_id_jenis_sampah: {
          id_bank_sampah: idBankSampah,
          id_jenis_sampah: parsed.id_jenis_sampah,
        },
      },
    });
    if (exist) {
      throw new HTTPException(HttpStatus.CONFLICT, {
        message: "Harga untuk jenis sampah ini sudah ada",
      });
    }
    const data = await prisma.harga_sampah_bsu.create({
      data: {
        id_bank_sampah: idBankSampah,
        id_jenis_sampah: parsed.id_jenis_sampah,
        harga_nasabah: parsed.harga_nasabah,
      },
    });
    return data;
  },
  async createHargaSampahPengepul(request: CreateJenisSampahPengepulRequest) {
    const parsed = CreateJenisSampahPengepulSchema.parse(request);
    const pengepul = await prisma.pengepul.findUnique({
      where: {
        id: parsed.id_pengepul,
      },
    });
    if (!pengepul) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Pengepul tidak ditemukan",
      });
    }
    const jenis_sampah = await prisma.jenis_sampah.findUnique({
      where: {
        id: parsed.id_jenis_sampah,
      },
    });
    if (!jenis_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis sampah tidak ditemukan",
      });
    }
    const exist = await prisma.harga_sampah_pengepul.findUnique({
      where: {
        id_pengepul_id_jenis_sampah: {
          id_pengepul: parsed.id_pengepul,
          id_jenis_sampah: parsed.id_jenis_sampah,
        },
      },
    });
    if (exist) {
      throw new HTTPException(HttpStatus.CONFLICT, {
        message: "Harga untuk jenis sampah ini sudah ada",
      });
    }
    const data = await prisma.harga_sampah_pengepul.create({
      data: {
        id_pengepul: parsed.id_pengepul,
        id_jenis_sampah: parsed.id_jenis_sampah,
        harga_pengepul: parsed.harga_pengepul,
      },
    });
    return data;
  },
  async listJenisSampahBSI(query: JenisSampahPaginationQuery, c: Context) {
    const idBankSampah = resolveBsiPriceReadScope(c, query.id_bank_sampah);
    if (idBankSampah) {
      const bsi = await prisma.bank_sampah.findUnique({
        where: { id: idBankSampah },
        select: { tipe: true },
      });
      if (bsi?.tipe !== "bsi") {
        throw new HTTPException(HttpStatus.FORBIDDEN, {
          message: "Tidak boleh mengakses harga unit lain",
        });
      }
    }
    const offset = (query.page - 1) * query.limit;
    const list = await QuerylistJenisSampahBSI(
      query.limit,
      offset,
      query.search,
      idBankSampah,
    );

    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },
  async listJenisSampahBSU(query: JenisSampahPaginationQuery, c: Context) {
    const idBankSampah = resolveUnitId(c, query.id_bank_sampah);
    const offset = (query.page - 1) * query.limit;
    const list = await QueryListJenisSampahBSU(
      query.limit,
      offset,
      idBankSampah,
      query.search,
    );

    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },
  async listJenisSampahPengepul(query: JenisSampahPaginationQuery) {
    const offset = (query.page - 1) * query.limit;
    if (!query.id_pengepul) {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "query id_bank_sampah wajib diisi",
      });
    }
    const list = await QueryListJenisSampahPengepul(
      query.limit,
      offset,
      query.id_pengepul,
      query.search,
    );

    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },

  async getJenisSampah(query: JenisSampahPaginationQuery) {
    const offset = (query.page - 1) * query.limit;

    const list = await QueryListJenisSampah(query.limit, offset, query.search);

    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },

  async getJenisSampahById(param: ParamIdRequest) {
    const data = await prisma.jenis_sampah.findUnique({
      where: {
        id: param.id,
      },
    });

    if (!data) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis sampah tidak ditemukan",
      });
    }
    return data;
  },
  async updateJenisSampah(id: string, request: UpdateJenisSampahRequest) {
    const parsed = UpdateJenisSampahSchema.parse(request);
    const exist = await prisma.jenis_sampah.findUnique({
      where: {
        id: id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis sampah tidak ditemukan",
      });
    }
    const payload: jenis_sampahUpdateInput = {};

    if (parsed.nama_sampah !== undefined)
      payload.nama_sampah = parsed.nama_sampah;

    if (parsed.deskripsi !== undefined) payload.deskripsi = parsed.deskripsi;

    if (parsed.satuan !== undefined) payload.satuan = parsed.satuan;

    const data = await prisma.jenis_sampah.update({
      where: {
        id: id,
      },
      data: payload,
    });
    return data;
  },
  async updateHargaSampahBSI(
    id: string,
    request: UpdateHargaBSIRequest,
    c: Context,
  ) {
    const parsed = UpdateHargaBSISchema.parse(request);
    const exist = await prisma.harga_sampah_bsi.findUnique({
      where: {
        id: id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }
    resolveUnitId(c, exist.id_bank_sampah);
    const data = await prisma.harga_sampah_bsi.update({
      where: {
        id: id,
      },
      data: {
        harga_bsi: parsed.harga_bsi,
      },
    });
    return data;
  },
  async updateHargaSampahBSU(
    id: string,
    request: UpdateJenisSampahBSURequest,
    c: Context,
  ) {
    const parsed = UpdateJenisSampahBSUSchema.parse(request);

    const exist = await prisma.harga_sampah_bsu.findUnique({
      where: {
        id: id,
      },
    });

    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }
    resolveUnitId(c, exist.id_bank_sampah);

    const data = await prisma.harga_sampah_bsu.update({
      where: {
        id: id,
      },
      data: {
        harga_nasabah: parsed.harga_nasabah,
      },
    });
    return data;
  },
  async updateHargaSampahPengepul(
    id: string,
    request: UpdateJenisSampahPengepulRequest,
  ) {
    const parsed = UpdateJenisSampahPengepulSchema.parse(request);

    const exist = await prisma.harga_sampah_pengepul.findUnique({
      where: {
        id: id,
      },
    });

    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }

    const data = await prisma.harga_sampah_pengepul.update({
      where: {
        id: id,
      },
      data: {
        harga_pengepul: parsed.harga_pengepul,
      },
    });
    return data;
  },
  async deleteJenisSampah(request: DeleteJenisSampahRequest) {
    const parsed = DeleteJenisSampahSchema.parse(request);
    const exist = await prisma.jenis_sampah.findUnique({
      where: {
        id: parsed.id,
      },
    });

    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Jenis Sampah ini sudah terhapus",
      });
    }

    await prisma.jenis_sampah.delete({
      where: {
        id: parsed.id,
      },
    });

    return {
      message: "Jenis sampah berhasil dihapus",
    };
  },
  async deleteHargaBSI(request: DeleteHargaBSIRequest, c: Context) {
    const parsed = DeleteHargaBSISchema.parse(request);
    const exist = await prisma.harga_sampah_bsi.findUnique({
      where: {
        id: parsed.id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }
    resolveUnitId(c, exist.id_bank_sampah);
    await prisma.harga_sampah_bsi.delete({
      where: {
        id: parsed.id,
      },
    });
    return {
      message: "Harga BSI berhasil dihapus",
    };
  },
  async deleteHargaBSU(request: DeleteHargaBSURequest, c: Context) {
    const parsed = DeleteHargaBSUSchema.parse(request);
    const exist = await prisma.harga_sampah_bsu.findUnique({
      where: {
        id: parsed.id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }
    resolveUnitId(c, exist.id_bank_sampah);
    await prisma.harga_sampah_bsu.delete({
      where: {
        id: parsed.id,
      },
    });
    return {
      message: "Harga BSU berhasil dihapus",
    };
  },
  async deleteHargaPengepul(request: DeleteHargaPengepulRequest) {
    const parsed = DeleteHargaPengepulSchema.parse(request);
    const exist = await prisma.harga_sampah_pengepul.findUnique({
      where: {
        id: parsed.id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Harga tidak ditemukan",
      });
    }
    await prisma.harga_sampah_pengepul.delete({
      where: {
        id: parsed.id,
      },
    });
    return {
      message: "Harga pengepul berhasil dihapus",
    };
  },
  async createBankSampah(request: CreateBankSampahRequest) {
    const parsed = CreateBankSampahSchema.parse(request);
    const data = await prisma.bank_sampah.create({
      data: {
        nama: parsed.nama,
        tipe: parsed.tipe,
        alamat: parsed.alamat ?? null,
        kontak: parsed.kontak ?? null,
      },
    });
    return data;
  },
  async listBankSampah(query: BankSampahPaginationQuery, c: Context) {
    const scope = bankSampahReadScope(c);
    const offset = (query.page - 1) * query.limit;
    const list = await QueryListBankSampah(
      query.limit,
      offset,
      query.search,
      query.tipe,
      scope,
    );
    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },
  async getBankSampah(id: string, c: Context) {
    const data = await prisma.bank_sampah.findUnique({
      where: {
        id: id,
      },
    });
    if (!data) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah tidak ada",
      });
    }
    const scope = bankSampahReadScope(c);
    if (scope && data.id !== scope.ownId && !(scope.includeAllBsi && data.tipe === "bsi")) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Tidak boleh mengakses unit lain",
      });
    }
    return data;
  },
  async updateBankSampah(id: string, request: UpdateBankSampahRequest) {
    const parsed = UpdateBankSampahSchema.parse(request);
    const payload: bank_sampahUpdateInput = {};

    if (parsed.nama !== undefined) payload.nama = parsed.nama;
    if (parsed.tipe !== undefined) payload.tipe = parsed.tipe;
    if (parsed.alamat !== undefined) payload.alamat = parsed.alamat;
    if (parsed.kontak !== undefined) payload.kontak = parsed.kontak;

    const data = await prisma.bank_sampah.update({
      where: {
        id: id,
      },
      data: payload,
    });
    return data;
  },
  async deleteBankSampah(request: DeleteBankSampahRequest) {
    const exist = await prisma.bank_sampah.findUnique({
      where: {
        id: request.id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah ini sudah terhapus",
      });
    }
    await prisma.bank_sampah.delete({
      where: {
        id: request.id,
      },
    });
    return {
      message: "Bank sampah berhasil dihapus",
    };
  },
  async createPengepul(request: CreatePengepulRequest) {
    const parsed = CreatePengepulSchema.parse(request);
    const data = await prisma.pengepul.create({
      data: {
        nama: parsed.nama,
        alamat: parsed.alamat ?? null,
        kontak: parsed.kontak ?? null,
      },
    });
    return data;
  },
  async listPengepul(query: PengepulPaginationQuery) {
    const offset = (query.page - 1) * query.limit;
    const list = await QueryListPengepul(query.limit, offset, query.search);
    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },
  async updatePengepul(id: string, request: UpdatePengepulRequest) {
    const parsed = UpdatePengepulSchema.parse(request);
    const payload: pengepulUpdateInput = {};

    if (parsed.nama !== undefined) payload.nama = parsed.nama;
    if (parsed.alamat !== undefined) payload.alamat = parsed.alamat;
    if (parsed.kontak !== undefined) payload.kontak = parsed.kontak;

    const data = await prisma.pengepul.update({
      where: {
        id: id,
      },
      data: payload,
    });

    return data;
  },
  async deletePengepul(request: DeletePengepulRequest) {
    const exist = await prisma.pengepul.findUnique({
      where: {
        id: request.id,
      },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Pengepul ini sudah terhapus",
      });
    }
    await prisma.pengepul.delete({
      where: {
        id: request.id,
      },
    });
    return {
      message: "Pengepul berhasil dihapus",
    };
  },

  async createWarga(request: CreateWargaRequest, c: Context) {
    const parsed = CreateWargaSchema.parse(request);
    const idBankSampah = resolveUnitId(c, parsed.id_bank_sampah);
    const bank_sampah = await prisma.bank_sampah.findUnique({
      where: {
        id: idBankSampah,
      },
    });
    if (!bank_sampah) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah tidak di temukan",
      });
    }
    const data = await prisma.warga.create({
      data: {
        nama_lengkap: parsed.nama_lengkap,
        alamat: parsed.alamat ?? null,
        kontak: parsed.kontak ?? null,
        id_bank_sampah: idBankSampah,
      },
    });
    return data;
  },
  async listWarga(query: WargaPaginationQuery, c: Context) {
    const idBankSampah = resolveOptionalUnitId(c, query.id_bank_sampah);
    const offset = (query.page - 1) * query.limit;
    const list = await QueryListWarga(
      query.limit,
      offset,
      query.search,
      idBankSampah,
    );
    return {
      data: list.data,
      meta: pageMeta(list.total, query),
    };
  },
  async updateWarga(id: string, request: UpdateWargaRequest, c: Context) {
    const parsed = UpdateWargaSchema.parse(request);
    const exist = await prisma.warga.findUnique({ where: { id } });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Warga tidak ditemukan",
      });
    }
    // Lock to the warga's current tenant; moving across tenants requires admin scope.
    const scopedTenant = resolveUnitId(c, exist.id_bank_sampah);
    const payload: wargaUpdateInput = {};

    if (parsed.nama_lengkap !== undefined)
      payload.nama_lengkap = parsed.nama_lengkap;
    if (parsed.alamat !== undefined) payload.alamat = parsed.alamat;
    if (parsed.kontak !== undefined) payload.kontak = parsed.kontak;
    if (parsed.id_bank_sampah !== undefined) {
      const targetTenant = resolveUnitId(c, parsed.id_bank_sampah);
      payload.bank_sampah = {
        connect: {
          id: targetTenant,
        },
      };
    }

    const data = await prisma.warga.update({
      where: { id, id_bank_sampah: scopedTenant },
      data: payload,
    });

    return data;
  },
  async deleteWarga(request: DeleteWargaRequest, c: Context) {
    const parsed = DeleteWargaSchema.parse(request);
    const exist = await prisma.warga.findUnique({
      where: { id: parsed.id },
      select: { id: true, id_bank_sampah: true, saldo: true, status: true },
    });
    if (!exist) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Warga tidak ditemukan",
      });
    }
    const scopedTenant = resolveUnitId(c, exist.id_bank_sampah);

    // Warga dengan riwayat/saldo tidak bisa dihapus permanen (FK Restrict),
    // jadi dinonaktifkan agar audit & saldo tetap utuh.
    return prisma.$transaction(async (tx) => {
      const [penimbanganCount, transaksiCount] = await Promise.all([
        tx.penimbangan.count({ where: { id_warga: exist.id } }),
        tx.transaksi.count({ where: { id_warga: exist.id } }),
      ]);
      const hasHistory =
        penimbanganCount > 0 || transaksiCount > 0 || Number(exist.saldo) > 0;

      if (hasHistory) {
        await tx.warga.update({
          where: { id: exist.id, id_bank_sampah: scopedTenant },
          data: { status: "nonaktif" },
        });
        return {
          action: "deactivated" as const,
          message:
            "Warga memiliki riwayat transaksi, status diubah menjadi Nonaktif",
        };
      }

      await tx.warga.delete({
        where: { id: exist.id, id_bank_sampah: scopedTenant },
      });
      return {
        action: "deleted" as const,
        message: "Warga berhasil dihapus",
      };
    });
  },
};
