import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, Copy } from "lucide-react";
import { getLicenseOverview, issueLicense } from "@/lib/license.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/licenses")({
  head: () => ({
    meta: [
      { title: "License keys — Rx Pad" },
      { name: "description", content: "Issue offline license keys for the Rx Pad Android app." },
      { property: "og:title", content: "License keys — Rx Pad" },
      {
        property: "og:description",
        content: "Issue offline license keys for the Rx Pad Android app.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LicensesPage,
});

function LicensesPage() {
  const overviewFn = useServerFn(getLicenseOverview);
  const issueFn = useServerFn(issueLicense);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["licenses"], queryFn: () => overviewFn(), retry: false });
  const [device, setDevice] = useState("");
  const [plan, setPlan] = useState<"clinic" | "admin">("clinic");
  const [lifetime, setLifetime] = useState(true);
  const [expiresOn, setExpiresOn] = useState("");
  const [note, setNote] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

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
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Copied"));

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
            <button
              onClick={() => copy(key)}
              className="mt-2 inline-flex items-center gap-1 text-sm text-primary"
            >
              <Copy className="h-4 w-4" /> Copy key
            </button>
          </div>
        ) : null}
      </div>
      <div className="rounded-lg border bg-card">
        <div className="border-b px-4 py-2 text-sm font-medium">Issued keys</div>
        <div className="divide-y text-sm">
          {(q.data?.licenses ?? []).map((l) => (
            <div key={l.id} className="grid grid-cols-[1fr_auto] gap-2 px-4 py-2">
              <div>
                <div className="font-mono">
                  {l.device_code} · {l.plan} · {l.expires_on ?? "lifetime"}
                </div>
                <div className="text-muted-foreground">
                  {l.note} · {new Date(l.issued_at).toLocaleDateString()}
                </div>
              </div>
              <button onClick={() => copy(l.license_key)} className="text-primary">
                Copy key
              </button>
            </div>
          ))}
          {q.data && !q.data.licenses.length ? (
            <div className="px-4 py-3 text-muted-foreground">No keys yet.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
