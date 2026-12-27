import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { JWT_PAYLOAD } from "../auth/auth.model";
import { resolveUnitId } from "../auth/auth.middleware";
import { prisma } from "../db";
import { round2 } from "../lib/calc";
import { HttpStatus } from "../lib/http-status";
import { pageMeta } from "../lib/pagination";
import {
  CatatPenjualanIndukSchema,
  groupDetailsByPenjualanInduk,
  type CatatPenjualanIndukRequest,
  type PenjualanIndukRiwayatQuery,
} from "./penjualan-induk.model";
import {
  QueryDetailPenjualanInduk,
  QueryListPenjualanInduk,
} from "./penjualan-induk.query";

async function resolveBsi(c: Context, idBsi?: string) {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (!user?.sub) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Id petugas undefined",
    });
  }

  const petugas = await prisma.petugas.findUnique({
    where: { id: user.sub },
  });
  if (!petugas) {
    throw new HTTPException(HttpStatus.NOT_FOUND, {
      message: "Petugas tidak ditemukan",
    });
  }

  // Bound BSI users can only act as their own BSI; others may select a BSI.
  let bsiId = idBsi;
  if (user.role === "petugas_bsi") {
    bsiId = resolveUnitId(c, idBsi);
  } else if (!bsiId && user.id_bank_sampah) {
    const own = await prisma.bank_sampah.findUnique({
      where: { id: user.id_bank_sampah },
      select: { id: true, tipe: true },
    });
    if (own?.tipe === "bsi") bsiId = own.id;
  }

  const bsi = bsiId
    ? await prisma.bank_sampah.findUnique({ where: { id: bsiId } })
    : await prisma.bank_sampah.findFirst({ where: { tipe: "bsi" } });
  if (!bsi || bsi.tipe !== "bsi") {
    throw new HTTPException(HttpStatus.NOT_FOUND, {
      message: "Bank Sampah Induk tidak ditemukan",
    });
  }

  return { petugas, bsi, user };
}

export const PenjualanIndukService = {
  // BSU setor sampah ke BSI: harga BSI dipakai untuk total, margin masuk kas BSU langsung.
  async catat(request: CatatPenjualanIndukRequest, c: Context) {
    const parsed = CatatPenjualanIndukSchema.parse(request);
    const { petugas, bsi, user } = await resolveBsi(c, parsed.id_bank_sampah_bsi);

    // A BSU-bound actor may only sell on behalf of its own BSU.
    const idBsu = resolveUnitId(c, parsed.id_bank_sampah);
    if (user.role === "petugas_bsu" && bsi.id === idBsu) {
      throw new HTTPException(HttpStatus.FORBIDDEN, {
        message: "Akses ditolak",
      });
    }
    const bsu = await prisma.bank_sampah.findUnique({
      where: { id: idBsu },
    });
    if (!bsu) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Bank sampah tidak ditemukan",
      });
    }
    if (bsu.tipe !== "bsu") {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "Bank sampah penjual bukan BSU",
      });
    }
    if (bsu.id === bsi.id) {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "BSU dan BSI tidak boleh sama",
      });
    }

    const uniqueJenisId = Array.from(
      new Set(parsed.items.map((item) => item.id_jenis_sampah)),
    );
    const hargaBSI = await prisma.harga_sampah_bsi.findMany({
      where: {
        id_bank_sampah: bsi.id,
        id_jenis_sampah: { in: uniqueJenisId },
      },
      select: {
        id_jenis_sampah: true,
        harga_bsi: true,
      },
    });
    if (hargaBSI.length !== uniqueJenisId.length) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Beberapa jenis sampah belum memiliki harga BSI",
      });
    }

    const details = parsed.items.map((item) => {
      const harga = hargaBSI.find(
        (h) => h.id_jenis_sampah === item.id_jenis_sampah,
      )!;
      const berat_kg = Number(item.kg);
      const harga_satuan = Number(harga.harga_bsi);
      return {
        id_jenis_sampah: item.id_jenis_sampah,
        berat_kg,
        harga_satuan,
        subtotal: round2(berat_kg * harga_satuan),
      };
    });

    const total_berat = round2(
      details.reduce((acc, item) => acc + item.berat_kg, 0),
    );
    const total_uang = round2(
      details.reduce((acc, item) => acc + item.subtotal, 0),
    );

    const uniquePenimbanganIds = Array.from(new Set(parsed.penimbangan_ids));

    const penjualan = await prisma.$transaction(async (tx) => {
      const created = await tx.penjualan_ke_induk.create({
        data: {
          id_bank_sampah: bsu.id,
          id_bank_sampah_bsi: bsi.id,
          id_petugas: petugas.id,
          total_berat,
          total_uang,
          status_bayar: "lunas",
          tanggal_bayar: new Date(),
          details: {
            create: details.map((item) => ({
              id_jenis_sampah: item.id_jenis_sampah,
              berat_kg: item.berat_kg,
              harga_satuan: item.harga_satuan,
              subtotal: item.subtotal,
            })),
          },
        },
        include: { details: true },
      });

      const claimed = await tx.penimbangan.updateMany({
        where: {
          id: { in: uniquePenimbanganIds },
          id_bank_sampah: bsu.id,
          id_penjualan_ke_induk: null,
        },
        data: {
          id_penjualan_ke_induk: created.id,
        },
      });

      if (claimed.count !== uniquePenimbanganIds.length) {
        throw new HTTPException(HttpStatus.CONFLICT, {
          message:
            "Beberapa transaksi penimbangan tidak ditemukan atau sudah disetor ke BSI",
        });
      }

      const modalRows = await tx.detail_timbangan.findMany({
        where: {
          penimbangan: {
            id: { in: uniquePenimbanganIds },
            id_bank_sampah: bsu.id,
          },
        },
        select: { subtotal: true },
      });
      const modal = round2(
        modalRows.reduce((sum, row) => sum + Number(row.subtotal), 0),
      );
      const margin = round2(total_uang - modal);
      if (margin < 0) {
        throw new HTTPException(HttpStatus.BAD_REQUEST, {
          message: "Total harga BSI lebih kecil dari harga nasabah",
        });
      }

      const transaksi = await tx.transaksi.create({
        data: {
          id_bank_sampah: bsu.id,
          id_petugas: petugas.id,
          jenis_transaksi: "pembayaran_induk",
          nilai: margin,
          keterangan: `Pembayaran penjualan ke induk ${created.id}`,
        },
      });

      await tx.penjualan_ke_induk.update({
        where: { id: created.id },
        data: { transaksiId: transaksi.id },
      });

      await tx.bank_sampah.update({
        where: { id: bsu.id },
        data: { saldo_kas: { increment: margin } },
      });

      return tx.penjualan_ke_induk.findUnique({
        where: { id: created.id },
        include: { details: true },
      });
    });
    return penjualan;
  },

  async riwayat(query: PenjualanIndukRiwayatQuery, c: Context) {
    const user = c.get("user") as JWT_PAYLOAD | undefined;
    // BSU users see only their own sales; BSI/admin may filter by BSU.
    let idBankSampah = query.id_bank_sampah;
    if (user?.role === "petugas_bsu") {
      idBankSampah = resolveUnitId(c, query.id_bank_sampah);
    }

    const offset = (query.page - 1) * query.limit;
    const list = await QueryListPenjualanInduk(query.limit, offset, {
      idBankSampah,
      statusBayar: query.status_bayar,
      search: query.search?.trim(),
      dari: query.dari,
      sampai: query.sampai,
    });
    const detailRows = await QueryDetailPenjualanInduk(
      list.data.map((row) => row.id),
    );
    const detailsByPenjualan = groupDetailsByPenjualanInduk(detailRows);

    return {
      data: list.data.map((row) => ({
        id: row.id,
        tanggal_serah: row.tanggal_serah,
        total_berat: Number(row.total_berat),
        total_uang: Number(row.total_uang),
        status_bayar: row.status_bayar,
        tanggal_bayar: row.tanggal_bayar,
        transaksi_id: row.transaksi_id,
        bank_sampah: {
          id: row.id_bank_sampah,
          nama: row.nama_bank_sampah,
        },
        petugas: { id: row.id_petugas, nama_lengkap: row.nama_petugas },
        details: detailsByPenjualan.get(row.id) ?? [],
      })),
      meta: pageMeta(list.total, query),
    };
  },
};
