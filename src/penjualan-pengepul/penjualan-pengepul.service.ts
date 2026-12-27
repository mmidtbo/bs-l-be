import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { JWT_PAYLOAD } from "../auth/auth.model";
import { resolveUnitId } from "../auth/auth.middleware";
import { prisma } from "../db";
import { num, round2 } from "../lib/calc";
import { HttpStatus } from "../lib/http-status";
import { pageMeta } from "../lib/pagination";
import {
  CatatPenjualanPengepulSchema,
  groupDetailsByPenjualanPengepul,
  type AntreanIndukBsiDetailRow,
  type AntreanIndukBsiQuery,
  type CatatPenjualanPengepulRequest,
  type PenjualanPengepulRiwayatQuery,
  type StokBsiQuery,
} from "./penjualan-pengepul.model";
import {
  QueryAntreanIndukBsi,
  QueryAntreanIndukBsiDetails,
  QueryDetailPenjualanPengepul,
  QueryListPenjualanPengepul,
  QueryStokBsi,
} from "./penjualan-pengepul.query";

async function resolveBsi(c: Context, idBankSampah: string) {
  const user = c.get("user") as JWT_PAYLOAD | undefined;
  if (!user?.sub) {
    throw new HTTPException(HttpStatus.UNAUTHORIZED, {
      message: "Sesi tidak valid",
    });
  }

  const petugas = await prisma.petugas.findUnique({
    where: { id: user.sub },
    select: { id: true, role: true },
  });
  if (!petugas) {
    throw new HTTPException(HttpStatus.NOT_FOUND, {
      message: "Petugas tidak ditemukan",
    });
  }

  // A BSI-bound actor is locked to its own unit; BSU/admin may pick a BSI.
  const bsiId =
    user.role === "petugas_bsi"
      ? resolveUnitId(c, idBankSampah)
      : idBankSampah;

  const bsi = await prisma.bank_sampah.findUnique({
    where: { id: bsiId },
    select: { id: true, nama: true, tipe: true },
  });
  if (!bsi) {
    throw new HTTPException(HttpStatus.NOT_FOUND, {
      message: "Bank sampah tidak ditemukan",
    });
  }
  if (bsi.tipe !== "bsi") {
    throw new HTTPException(HttpStatus.BAD_REQUEST, {
      message: "Bank sampah tujuan bukan BSI",
    });
  }

  return { petugas, bsi, user };
}

export const PenjualanPengepulService = {
  // BSI menjual lot setoran BSU -> BSI ke pengepul. Sama seperti penjualan-induk,
  // lot dipilih eksplisit & di-claim atomik; yang masuk kas BSI adalah selisih
  // (margin) antara total pendapatan pengepul dan modal setor BSI.
  async catat(request: CatatPenjualanPengepulRequest, c: Context) {
    const parsed = CatatPenjualanPengepulSchema.parse(request);
    const { petugas, bsi } = await resolveBsi(c, parsed.id_bank_sampah);

    const pengepul = await prisma.pengepul.findUnique({
      where: { id: parsed.id_pengepul },
      select: { id: true, nama: true, status: true },
    });
    if (!pengepul) {
      throw new HTTPException(HttpStatus.NOT_FOUND, {
        message: "Pengepul tidak ditemukan",
      });
    }
    if (pengepul.status !== "aktif") {
      throw new HTTPException(HttpStatus.BAD_REQUEST, {
        message: "Pengepul tidak aktif",
      });
    }

    const uniqueIndukIds = Array.from(new Set(parsed.penjualan_ke_induk_ids));

    const penjualan = await prisma.$transaction(async (tx) => {
      const indukRows = await tx.penjualan_ke_induk.findMany({
        where: {
          id: { in: uniqueIndukIds },
          id_bank_sampah_bsi: bsi.id,
        },
        select: {
          total_uang: true,
          details: {
            select: { id_jenis_sampah: true, berat_kg: true },
          },
        },
      });
      if (indukRows.length !== uniqueIndukIds.length) {
        throw new HTTPException(HttpStatus.NOT_FOUND, {
          message: "Beberapa setoran ke BSI tidak ditemukan",
        });
      }

      // Claim the selected lots so they cannot be sold to a pengepul twice.
      const created = await tx.penjualan_ke_pengepul.create({
        data: {
          id_bank_sampah: bsi.id,
          id_pengepul: pengepul.id,
          id_petugas: petugas.id,
        },
      });
      const claimed = await tx.penjualan_ke_induk.updateMany({
        where: {
          id: { in: uniqueIndukIds },
          id_bank_sampah_bsi: bsi.id,
          id_penjualan_ke_pengepul: null,
        },
        data: { id_penjualan_ke_pengepul: created.id },
      });
      if (claimed.count !== uniqueIndukIds.length) {
        throw new HTTPException(HttpStatus.CONFLICT, {
          message:
            "Beberapa setoran ke BSI tidak ditemukan atau sudah dijual ke pengepul",
        });
      }

      const kgByJenis = new Map<string, number>();
      for (const induk of indukRows) {
        for (const detail of induk.details) {
          kgByJenis.set(
            detail.id_jenis_sampah,
            round2(
              (kgByJenis.get(detail.id_jenis_sampah) ?? 0) +
                Number(detail.berat_kg),
            ),
          );
        }
      }
      const uniqueJenisId = Array.from(kgByJenis.keys());
      const hargaRows = await tx.harga_sampah_pengepul.findMany({
        where: {
          id_pengepul: pengepul.id,
          id_jenis_sampah: { in: uniqueJenisId },
        },
        select: { id_jenis_sampah: true, harga_pengepul: true },
      });
      if (hargaRows.length !== uniqueJenisId.length) {
        throw new HTTPException(HttpStatus.NOT_FOUND, {
          message: "Beberapa jenis sampah belum memiliki harga pengepul",
        });
      }

      const details = uniqueJenisId.map((id_jenis_sampah) => {
        const harga = hargaRows.find(
          (row) => row.id_jenis_sampah === id_jenis_sampah,
        )!;
        const berat_kg = kgByJenis.get(id_jenis_sampah)!;
        const harga_satuan = Number(harga.harga_pengepul);
        return {
          id_jenis_sampah,
          berat_kg,
          harga_satuan,
          subtotal: round2(berat_kg * harga_satuan),
        };
      });
      const total_berat = round2(
        details.reduce((acc, item) => acc + item.berat_kg, 0),
      );
      const total_pendapatan = round2(
        details.reduce((acc, item) => acc + item.subtotal, 0),
      );
      // Modal BSI = total setor BSU -> BSI (harga BSI) dari lot yang dijual.
      const modal = round2(
        indukRows.reduce((sum, row) => sum + Number(row.total_uang), 0),
      );
      const margin = round2(total_pendapatan - modal);
      if (margin < 0) {
        throw new HTTPException(HttpStatus.BAD_REQUEST, {
          message: "Total harga pengepul lebih kecil dari harga setor BSI",
        });
      }

      await tx.penjualan_ke_pengepul.update({
        where: { id: created.id },
        data: {
          total_berat,
          total_pendapatan,
          details: {
            create: details.map((item) => ({
              id_jenis_sampah: item.id_jenis_sampah,
              berat_kg: item.berat_kg,
              harga_satuan: item.harga_satuan,
              subtotal: item.subtotal,
            })),
          },
        },
      });

      const transaksi = await tx.transaksi.create({
        data: {
          id_bank_sampah: bsi.id,
          id_petugas: petugas.id,
          jenis_transaksi: "penjualan_pengepul",
          nilai: margin,
          keterangan: `Penjualan ke pengepul ${pengepul.nama} (${created.id})`,
        },
      });

      await tx.penjualan_ke_pengepul.update({
        where: { id: created.id },
        data: { transaksiId: transaksi.id },
      });

      await tx.bank_sampah.update({
        where: { id: bsi.id },
        data: { saldo_kas: { increment: margin } },
      });

      const result = await tx.penjualan_ke_pengepul.findUnique({
        where: { id: created.id },
        include: { details: true },
      });
      return { ...result!, modal, margin };
    });

    return penjualan;
  },

  // Stok agregat BSI (dipertahankan untuk endpoint /stok).
  async stok(query: StokBsiQuery, c: Context) {
    const { bsi } = await resolveBsi(c, query.id_bank_sampah);
    const rows = await QueryStokBsi(bsi.id);
    return {
      data: rows.map((row) => ({
        id_jenis_sampah: row.id_jenis_sampah,
        nama_sampah: row.nama_sampah,
        satuan: row.satuan,
        total_masuk: num(row.total_masuk),
        total_keluar: num(row.total_keluar),
        sisa_kg: num(row.sisa_kg),
      })),
    };
  },

  // Setoran BSU -> BSI yang belum dijual ke pengepul, untuk dipilih di form.
  async antrean(query: AntreanIndukBsiQuery, c: Context) {
    const { bsi } = await resolveBsi(c, query.id_bank_sampah);
    const offset = (query.page - 1) * query.limit;
    const list = await QueryAntreanIndukBsi(bsi.id, query.limit, offset);
    const detailRows = await QueryAntreanIndukBsiDetails(
      list.data.map((row) => row.id),
    );
    const detailsByInduk = new Map<string, AntreanIndukBsiDetailRow[]>();
    for (const row of detailRows) {
      const details = detailsByInduk.get(row.id_penjualan_ke_induk) ?? [];
      details.push(row);
      detailsByInduk.set(row.id_penjualan_ke_induk, details);
    }

    return {
      data: list.data.map((row) => ({
        id: row.id,
        tanggal_serah: row.tanggal_serah,
        total_berat: Number(row.total_berat),
        total_uang: Number(row.total_uang),
        bank_sampah: { id: row.id_bank_sampah, nama: row.nama_bank_sampah },
        petugas: { id: row.id_petugas, nama_lengkap: row.nama_petugas },
        details: (detailsByInduk.get(row.id) ?? []).map((detail) => ({
          id_jenis_sampah: detail.id_jenis_sampah,
          nama_sampah: detail.nama_sampah,
          satuan: detail.satuan,
          berat_kg: Number(detail.berat_kg),
          harga_satuan: Number(detail.harga_satuan),
          subtotal: Number(detail.subtotal),
        })),
      })),
      meta: pageMeta(list.total, query),
    };
  },

  async riwayat(query: PenjualanPengepulRiwayatQuery, c: Context) {
    const user = c.get("user") as JWT_PAYLOAD | undefined;
    let idBankSampah = query.id_bank_sampah;
    if (user?.role === "petugas_bsi") {
      idBankSampah = resolveUnitId(c, query.id_bank_sampah);
    }

    const offset = (query.page - 1) * query.limit;
    const list = await QueryListPenjualanPengepul(query.limit, offset, {
      idBankSampah,
      idPengepul: query.id_pengepul,
      search: query.search?.trim(),
      dari: query.dari,
      sampai: query.sampai,
    });
    const detailRows = await QueryDetailPenjualanPengepul(
      list.data.map((row) => row.id),
    );
    const detailsByPenjualan = groupDetailsByPenjualanPengepul(detailRows);

    return {
      data: list.data.map((row) => ({
        id: row.id,
        tanggal_jual: row.tanggal_jual,
        total_berat: Number(row.total_berat),
        total_pendapatan: Number(row.total_pendapatan),
        transaksi_id: row.transaksi_id,
        bank_sampah: {
          id: row.id_bank_sampah,
          nama: row.nama_bank_sampah,
        },
        pengepul: { id: row.id_pengepul, nama: row.nama_pengepul },
        petugas: { id: row.id_petugas, nama_lengkap: row.nama_petugas },
        details: detailsByPenjualan.get(row.id) ?? [],
      })),
      meta: pageMeta(list.total, query),
    };
  },
};
