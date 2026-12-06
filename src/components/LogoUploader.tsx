import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { removeLogoBackground, dataUrlToFile } from "@/lib/logo-background";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function LogoUploader({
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
    const extension = MIME_EXTENSIONS[file.type];
    if (!extension) {
      toast.error("Use a PNG, JPG, or WebP logo");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be 2 MB or smaller");
      return;
    }

    setUploading(true);

    // Flat logo backgrounds become transparent automatically; photo-like
    // images are uploaded unchanged.
    let uploadFile = file;
    try {
      const cleared = await removeLogoBackground(file);
      uploadFile = await dataUrlToFile(cleared, `logo-${Date.now()}.png`);
    } catch {
      // Keep the original file.
    }

    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) {
      setUploading(false);
      toast.error("Sign in again before uploading");
      return;
    }

    const path = `${userId}/logo-${Date.now()}.${uploadFile.type === "image/png" ? "png" : (MIME_EXTENSIONS[uploadFile.type] ?? "png")}`;
    const { error } = await supabase.storage.from("profile-assets").upload(path, uploadFile, {
      cacheControl: "31536000",
      contentType: uploadFile.type || "image/png",
      upsert: false,
    });
    if (error) {
      setUploading(false);
      toast.error(error.message);
      return;
    }

    // Public URL, not a signed one: it never expires, so the logo keeps loading
    // on every device and is cached by the service worker.
    const { data } = supabase.storage.from("profile-assets").getPublicUrl(path);
    if (!data?.publicUrl) {
      setUploading(false);
      toast.error("Could not prepare the logo image");
      return;
    }

    onChange(data.publicUrl);
    setUploading(false);
    toast.success("Logo uploaded — save settings to use it");
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border bg-white p-2">
        {value ? (
          <img
            src={value}
            alt="Clinic logo preview"
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <ImagePlus className="h-6 w-6 text-muted-foreground" />
        )}
      </div>
      <div className="space-y-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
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
            {uploading ? "Uploading…" : value ? "Replace logo" : "Upload logo"}
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" /> Remove from pad
            </button>
          ) : null}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Flat logo backgrounds are removed automatically. Maximum 2 MB.
        </p>
      </div>
    </div>
  );
}
