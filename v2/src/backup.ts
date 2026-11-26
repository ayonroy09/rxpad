// One-file backup of everything the doctor has entered: clinic profile (with
// logo), doctors, saved prescriptions. Plain JSON, or AES-GCM encrypted with a
// passphrase in the same .rxbak format as the old app (RXBAK1|salt|iv|ct).

import {
  loadClinic,
  loadDoctors,
  loadActiveDoctorId,
  loadPrescriptions,
  type ClinicProfile,
  type DoctorProfile,
  type SavedPrescription,
} from "./profile";
import { decryptBackup, encryptBackup } from "../../src/lib/backup-crypto";

export interface BackupFile {
  app: "rxpad";
  version: 2;
  exportedAt: string;
  clinic: ClinicProfile | undefined;
  doctors: DoctorProfile[];
  activeDoctorId?: string;
  prescriptions: SavedPrescription[];
}

export async function exportBackup(passphrase?: string): Promise<Blob> {
  const backup: BackupFile = {
    app: "rxpad",
    version: 2,
    exportedAt: new Date().toISOString(),
    clinic: loadClinic(),
    doctors: loadDoctors(),
    activeDoctorId: loadActiveDoctorId(),
    prescriptions: loadPrescriptions(),
  };
  const json = JSON.stringify(backup, null, 2);
  const text = passphrase ? await encryptBackup(json, passphrase) : json;
  return new Blob([text], {
    type: passphrase ? "application/octet-stream" : "application/json",
  });
}

export async function importBackup(file: File, passphrase?: string): Promise<BackupFile> {
  const text = await file.text();
  let json = text;
  if (text.startsWith("RXBAK1|")) {
    if (!passphrase) throw new Error("encrypted");
    json = await decryptBackup(text, passphrase);
  }
  const parsed = JSON.parse(json) as Partial<BackupFile>;
  if (parsed.app !== "rxpad") throw new Error("not-a-backup");
  return parsed as BackupFile;
}

export function downloadBackup(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
