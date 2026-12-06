import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, Copy, Download, Ban, RotateCcw, Trash2 } from "lucide-react";
import {
  deleteLicense,
  getLicenseOverview,
  issueLicense,
  restoreLicense,
  revokeLicense,
  type LicenseRow,
} from "@/lib/license.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/licenses")({
  head: () => ({
    meta: [
      { title: "License keys — Rx Pad" },
      { name: "description", content: "Issue and revoke offline license keys for the Rx Pad app." },
      { property: "og:title", content: "License keys — Rx Pad" },
      {
        property: "og:description",
        content: "Issue and revoke offline license keys for the Rx Pad app.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LicensesPage,
});

const badge = (revoked: boolean) =>
  revoked
    ? "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
    : "rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary";

function LicensesPage() {
  const overviewFn = useServerFn(getLicenseOverview);
  const issueFn = useServerFn(issueLicense);
  const revokeFn = useServerFn(revokeLicense);
  const restoreFn = useServerFn(restoreLicense);
  const deleteFn = useServerFn(deleteLicense);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["licenses"], queryFn: () => overviewFn(), retry: false });
  const [device, setDevice] = useState("");
  const [plan, setPlan] = useState<"clinic" | "admin">("clinic");
  const [lifetime, setLifetime] = useState(true);
  const [expiresOn, setExpiresOn] = useState("");
  const [note, setNote] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<LicenseRow | null>(null);
  const [deleting, setDeleting] = useState<LicenseRow | null>(null);
  const [reason, setReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const issue = async () => {
    setBusy(true);
    try {
      if (
        !lifetime &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) || Number.isNaN(Date.parse(expiresOn)))
      ) {
        throw new Error("Choose a valid expiry date (YYYY-MM-DD) or select Lifetime.");
      }
      const r = await issueFn({
        data: { device, plan, expiresOn: lifetime ? null : expiresOn, note },
      });
      setKey(r.key);
      qc.invalidateQueries({ queryKey: ["licenses"] });
      toast.success("License key created");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create key");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!revoking) return;
    setActionBusy(true);
    try {
      const r = await revokeFn({
        data: { id: revoking.id, device: revoking.device_code, reason },
      });
      toast.success(
        `${r.revoked} key${r.revoked === 1 ? "" : "s"} revoked — the phone locks at its next connection`,
      );
      setRevoking(null);
      setReason("");
      qc.invalidateQueries({ queryKey: ["licenses"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not revoke");
    } finally {
      setActionBusy(false);
    }
  };

  const restore = async (row: LicenseRow) => {
    setActionBusy(true);
    try {
      await restoreFn({ data: { id: row.id } });
      toast.success("License restored — the phone works again after its next pull");
      qc.invalidateQueries({ queryKey: ["licenses"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not restore");
    } finally {
      setActionBusy(false);
    }
  };

  const remove = async (row: LicenseRow) => {
    setActionBusy(true);
    try {
      await deleteFn({ data: { id: row.id } });
      toast.success(`${row.device_code} deleted for good`);
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ["licenses"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setActionBusy(false);
    }
  };

  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Copied"));

  const downloadKeyFile = (dev: string, licenseKey: string) => {
    const safeDev = dev.replace(/[^A-Z0-9-]/gi, "_");
    const blob = new Blob([licenseKey.trim() + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RxPad-${safeDev || "license"}.rxkey`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded .rxkey license file");
  };

  if (q.isError)
    return (
      <div className="mx-auto max-w-lg space-y-3 p-8 text-center">
        <h1 className="text-xl font-semibold">Could not load license keys</h1>
        <p className="text-sm text-muted-foreground">
          {q.error instanceof Error ? q.error.message : "The server call failed."}
        </p>
        <Button variant="outline" onClick={() => q.refetch()}>
          Try again
        </Button>
      </div>
    );

  const licenses = q.data?.licenses ?? [];
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <KeyRound className="h-5 w-5" /> License keys
        </h1>
        <p className="text-sm text-muted-foreground">
          Most clinics never need a key here: a doctor signs in to the app with their account and
          the phone licenses itself. Issue a key only for a phone that will never be online. Paste
          the Device Code shown in the app, then send them the key.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Revoking locks the phone the next time it is online (app start, or “Pull my data”). A
          phone that stays offline keeps working until its key expires — that is the limit of
          offline licensing.
        </p>
      </div>
      <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-2">
        <label className="text-sm">
          Device Code
          <input
            value={device}
            onChange={(e) => setDevice(e.target.value)}
            placeholder="RXBN-1A2B-3C4D (or * for any device)"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono"
          />
        </label>
        <label className="text-sm">
          Clinic / doctor note
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Popular Diagnostic, Mirpur"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Access
          <select
            value={plan}
            onChange={(e) => setPlan(e.target.value as "clinic" | "admin")}
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          >
            <option value="clinic">Clinic (standard)</option>
            <option value="admin">Admin (full access)</option>
          </select>
        </label>
        <div className="text-sm">
          Validity
          <div className="mt-1 flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={lifetime}
                onChange={(e) => setLifetime(e.target.checked)}
              />{" "}
              Lifetime
            </label>
            {!lifetime ? (
              <input
                type="date"
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="rounded-md border bg-background px-3 py-1.5"
              />
            ) : null}
          </div>
        </div>
        <div className="md:col-span-2">
          <button
            disabled={busy || !device.trim() || (!lifetime && !expiresOn)}
            onClick={issue}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create license key"}
          </button>
        </div>
        {key ? (
          <div className="md:col-span-2 rounded-md border bg-muted p-3">
            <div className="mb-1 text-xs text-muted-foreground">Send this key to the clinic:</div>
            <div className="break-all font-mono text-sm">{key}</div>
            <div className="mt-2 flex flex-wrap gap-4">
              <button
                onClick={() => copy(key)}
                className="inline-flex items-center gap-1 text-sm text-primary"
              >
                <Copy className="h-4 w-4" /> Copy key
              </button>
              <button
                onClick={() => downloadKeyFile(device.trim() || "license", key)}
                className="inline-flex items-center gap-1 text-sm text-primary"
              >
                <Download className="h-4 w-4" /> Save .rxkey file
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-2 text-sm font-medium">
          <span>Issued keys</span>
          <span className="text-muted-foreground">
            {q.data?.active ?? 0} active · {q.data?.revoked ?? 0} revoked
          </span>
        </div>
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          <strong className="font-medium text-foreground">Revoke</strong> switches a key off and can
          be undone. <strong className="font-medium text-foreground">Delete</strong> removes it for
          good. An active <span className="font-mono">*</span> key licenses every device, so
          revoking one phone's old key never locks you out of your own.
        </p>
        <div className="divide-y text-sm">
          {licenses.map((l) => (
            <div key={l.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{l.device_code}</span>
                  <span className={badge(Boolean(l.revoked_at))}>
                    {l.revoked_at ? "Revoked" : "Active"}
                  </span>
                  <span className="text-muted-foreground">
                    {l.plan} · {l.expires_on ?? "lifetime"}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {l.owner_email ?? "issued by an admin"} ·{" "}
                  {new Date(l.issued_at).toLocaleDateString()}
                  {l.note ? ` · ${l.note}` : ""}
                </div>
                {l.revoked_at ? (
                  <div className="text-destructive">
                    Revoked {new Date(l.revoked_at).toLocaleDateString()}
                    {l.revoke_reason ? ` — ${l.revoke_reason}` : ""}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                <button onClick={() => copy(l.license_key)} className="text-primary">
                  Copy key
                </button>
                <button
                  onClick={() => downloadKeyFile(l.device_code, l.license_key)}
                  className="inline-flex items-center gap-1 text-primary"
                >
                  <Download className="h-4 w-4" /> .rxkey
                </button>
                {l.revoked_at ? (
                  <button
                    onClick={() => restore(l)}
                    disabled={actionBusy}
                    className="inline-flex items-center gap-1 text-primary disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Restore
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setRevoking(l);
                      setDeleting(null);
                      setReason("");
                    }}
                    className="inline-flex items-center gap-1 text-destructive"
                  >
                    <Ban className="h-4 w-4" /> Revoke
                  </button>
                )}
                <button
                  onClick={() => {
                    setDeleting(l);
                    setRevoking(null);
                  }}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </div>
              {deleting?.id === l.id ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 sm:col-span-2">
                  <p className="text-sm">
                    Delete <span className="font-mono">{l.device_code}</span> for good? This cannot
                    be undone. A phone that still holds the key re-licenses itself on its next
                    sign-in.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => remove(l)}
                      disabled={actionBusy}
                      className="rounded-md bg-destructive px-3 py-1.5 text-sm font-medium text-destructive-foreground disabled:opacity-50"
                    >
                      {actionBusy ? "Deleting…" : "Delete permanently"}
                    </button>
                    <button
                      onClick={() => setDeleting(null)}
                      className="rounded-md border px-3 py-1.5 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
              {revoking?.id === l.id ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 sm:col-span-2">
                  <p className="text-sm">
                    Revoke <span className="font-mono">{l.device_code}</span>? The phone locks at
                    its next connection until you restore it.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason (optional) — e.g. subscription ended"
                      className="min-w-0 flex-1 rounded-md border bg-background px-3 py-1.5"
                    />
                    <button
                      onClick={revoke}
                      disabled={actionBusy}
                      className="rounded-md bg-destructive px-3 py-1.5 text-sm font-medium text-destructive-foreground disabled:opacity-50"
                    >
                      {actionBusy ? "Revoking…" : "Revoke now"}
                    </button>
                    <button
                      onClick={() => setRevoking(null)}
                      className="rounded-md border px-3 py-1.5 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
          {q.data && !licenses.length ? (
            <div className="px-4 py-3 text-muted-foreground">No keys yet.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
