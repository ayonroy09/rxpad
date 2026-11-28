import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export function WatermarkUploader({
  value,
  onChange,
}: {
  value?: string | null;
  onChange: (url: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.type !== "image/png") {
      toast.error("Use a PNG image for the watermark");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Watermark must be 2 MB or smaller");
      return;
    }

    setUploading(true);
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) {
      setUploading(false);
      toast.error("Sign in again before uploading");
      return;
    }

    const path = `${userId}/watermark-${Date.now()}.png`;
    const { error } = await supabase.storage.from("profile-assets").upload(path, file, {
      cacheControl: "31536000",
      contentType: "image/png",
      upsert: false,
    });
    if (error) {
      setUploading(false);
      toast.error(error.message);
      return;
    }

    // Public URL, not a signed one: it never expires, so the watermark keeps
    // loading on every device and is cached by the service worker.
    const { data } = supabase.storage.from("profile-assets").getPublicUrl(path);
    if (!data?.publicUrl) {
      setUploading(false);
      toast.error("Could not prepare the watermark image");
      return;
    }

    onChange(data.publicUrl);
    setUploading(false);
    toast.success("Custom watermark uploaded — save settings to use it");
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 p-3">
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-md border bg-background p-2">
        {value ? (
          <img
            src={value}
            alt="Custom watermark preview"
            className="max-h-full max-w-full object-contain opacity-60"
          />
        ) : (
          <ImagePlus className="h-6 w-6 text-muted-foreground" />
        )}
      </div>
      <div className="space-y-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png"
          className="sr-only"
          aria-label="Upload custom PNG watermark"
          onChange={(event) => {
            void upload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent disabled:opacity-50"
          >
            {uploading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            {uploading ? "Uploading…" : value ? "Replace PNG" : "Upload custom PNG"}
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" /> Remove
            </button>
          ) : null}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Transparent PNG works best. Maximum 2 MB.
        </p>
      </div>
    </div>
  );
}
