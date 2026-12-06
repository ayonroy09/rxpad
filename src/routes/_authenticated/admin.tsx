import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getAdminOverview,
  runMedicineImportBatch,
  runDirectoryImportBatch,
  resetImportJob,
} from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
  head: () => ({
    meta: [
      { title: "Data Centre | Rx Pad" },
      {
        name: "description",
        content:
          "Import and refresh the Bangladeshi medicine catalogue and the doctor & clinic directory used by the prescription pad.",
      },
      { property: "og:title", content: "Data Centre | Rx Pad" },
      {
        property: "og:description",
        content: "Medicine catalogue and doctor directory imports for the prescription pad.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AdminPage() {
  const overviewFn = useServerFn(getAdminOverview);
  const medsFn = useServerFn(runMedicineImportBatch);
  const dirFn = useServerFn(runDirectoryImportBatch);
  const resetFn = useServerFn(resetImportJob);
  const queryClient = useQueryClient();

  const [running, setRunning] = useState<null | "medicines" | "directory">(null);
  const [log, setLog] = useState<string[]>([]);
  const stopRef = useState({ stop: false })[0];

  const overview = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => overviewFn({ data: {} as never }),
    refetchInterval: running ? 4000 : false,
  });

  const reset = useMutation({
    mutationFn: (kind: string) => resetFn({ data: { kind } }),
    onSuccess: () => {
      toast.success("Import restarted from the beginning");
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  const addLog = (line: string) => setLog((prev) => [line, ...prev].slice(0, 40));

  async function runLoop(kind: "medicines" | "directory") {
    if (running) {
      stopRef.stop = true;
      return;
    }
    stopRef.stop = false;
    setRunning(kind);
    try {
      for (let round = 0; round < 500; round += 1) {
        if (stopRef.stop) {
          addLog("Paused.");
          break;
        }
        if (kind === "medicines") {
          const result = await medsFn({ data: { pages: 4 } });
          addLog(
            `Page ${result.page} · ${result.inserted} new medicines · ${result.processed} seen`,
          );
          queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
          if (result.done) {
            addLog("Finished — everything imported.");
            toast.success("Import complete");
            break;
          }
        } else {
          const result = await dirFn({ data: { pages: 3 } });
          addLog(
            `${result.city} · ${result.imported} doctors this round · ${result.processed} seen`,
          );
          queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
          if (result.done) {
            addLog("Finished — everything imported.");
            toast.success("Import complete");
            break;
          }
        }
      }
    } catch (error) {
      addLog(`Stopped: ${(error as Error).message}`);
      toast.error("Import stopped — press start again to resume");
    } finally {
      setRunning(null);
    }
  }

  const data = overview.data;

  if (overview.isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  }

  if (overview.isError) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center space-y-3">
        <h1 className="text-xl font-semibold">Could not load the Data Centre</h1>
        <p className="text-sm text-muted-foreground">
          {overview.error instanceof Error ? overview.error.message : "The server call failed."}{" "}
          Your session may have expired — sign in again to refresh it.
        </p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => overview.refetch()}>Try again</Button>
          <Link to="/auth" className="text-primary underline text-sm self-center">
            Sign in again
          </Link>
        </div>
      </div>
    );
  }

  if (data && !data.isAdmin) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center space-y-3">
        <h1 className="text-xl font-semibold">Admins only</h1>
        <p className="text-sm text-muted-foreground">
          This page manages the shared medicine and doctor data.
        </p>
        <Link to="/" className="text-primary underline text-sm">
          Back to prescriptions
        </Link>
      </div>
    );
  }

  const job = (kind: string) => data?.jobs.find((item) => item.kind === kind);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Data Centre</h1>
        <p className="text-sm text-muted-foreground">
          Build the shared medicine catalogue and the doctor & clinic directory.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Medicines", value: data?.medicines ?? 0 },
          { label: "Doctors", value: data?.doctors ?? 0 },
          { label: "Clinics", value: data?.clinics ?? 0 },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className="text-2xl font-semibold">{stat.value.toLocaleString()}</div>
              <div className="text-xs font-medium text-muted-foreground">{stat.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Medicine catalogue (MedEx)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Status: {job("medex_medicines")?.status ?? "idle"} · page{" "}
            {job("medex_medicines")?.cursor ?? "0"} · {job("medex_medicines")?.processed ?? 0} rows
            seen
          </p>
          <div className="flex gap-2">
            <Button onClick={() => runLoop("medicines")} disabled={running === "directory"}>
              {running === "medicines" ? "Pause" : "Start / resume"}
            </Button>
            <Button
              variant="outline"
              onClick={() => reset.mutate("medex_medicines")}
              disabled={!!running}
            >
              Start over
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Doctor & clinic directory</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Status: {job("provider_directory")?.status ?? "idle"} · position{" "}
            {job("provider_directory")?.cursor ?? "0|0|0"} ·{" "}
            {job("provider_directory")?.processed ?? 0} rows seen
          </p>
          <div className="flex gap-2">
            <Button onClick={() => runLoop("directory")} disabled={running === "medicines"}>
              {running === "directory" ? "Pause" : "Start / resume"}
            </Button>
            <Button
              variant="outline"
              onClick={() => reset.mutate("provider_directory")}
              disabled={!!running}
            >
              Start over
            </Button>
          </div>
        </CardContent>
      </Card>

      {log.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {log.map((line, index) => (
                <li key={`${line}-${index}`}>{line}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
