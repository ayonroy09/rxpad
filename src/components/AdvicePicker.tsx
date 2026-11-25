import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { AdviceTemplate } from "@/lib/advice-templates";
import { AdvicePickerCore } from "./AdvicePickerCore";

export function AdvicePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [databaseTemplates, setDatabaseTemplates] = useState<AdviceTemplate[]>([]);
  const [loadedDatabase, setLoadedDatabase] = useState(false);
  useEffect(() => {
    if (!open || loadedDatabase) return;
    let current = true;
    (async () => {
      const { data, error } = await supabase
        .from("advice_templates")
        .select("id, category, text_bn, context_sensitive")
        .eq("is_active", true)
        .order("category")
        .limit(1000);
      if (!current || error) return;
      setLoadedDatabase(true);
      setDatabaseTemplates(
        (data ?? []).map((item) => ({
          id: `database:${item.id}`,
          category: item.category as AdviceTemplate["category"],
          text: item.text_bn,
          contextSensitive: item.context_sensitive,
        })),
      );
    })().catch(() => {
      /* Built-in templates remain available offline. */
    });
    return () => {
      current = false;
    };
  }, [loadedDatabase, open]);

  return (
    <AdvicePickerCore
      value={value}
      onChange={onChange}
      extraTemplates={databaseTemplates}
      onOpenChange={setOpen}
    />
  );
}
