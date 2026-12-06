export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      advice_templates: {
        Row: {
          category: string;
          condition_tags: string[];
          context_sensitive: boolean;
          created_at: string;
          evidence_url: string | null;
          id: string;
          is_active: boolean;
          owner_id: string | null;
          review_status: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          risk_triggers: string[];
          source_name: string | null;
          text_bn: string;
          text_en: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          category: string;
          condition_tags?: string[];
          context_sensitive?: boolean;
          created_at?: string;
          evidence_url?: string | null;
          id?: string;
          is_active?: boolean;
          owner_id?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          risk_triggers?: string[];
          source_name?: string | null;
          text_bn: string;
          text_en?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          category?: string;
          condition_tags?: string[];
          context_sensitive?: boolean;
          created_at?: string;
          evidence_url?: string | null;
          id?: string;
          is_active?: boolean;
          owner_id?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          risk_triggers?: string[];
          source_name?: string | null;
          text_bn?: string;
          text_en?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      doctor_profile_templates: {
        Row: {
          created_at: string;
          data: Json;
          display_name: string;
          id: string;
          is_active: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          data?: Json;
          display_name?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          data?: Json;
          display_name?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      doctor_profiles: {
        Row: {
          appointment_phone: string;
          bmdc_no: string;
          bn_font: string;
          brand_color: string;
          chamber_address_bn: string;
          chamber_mobile: string;
          chamber_name_bn: string;
          chamber2_address_bn: string;
          chamber2_mobile: string;
          chamber2_name_bn: string;
          chamber2_visit_time_bn: string;
          clinic_address_en: string;
          clinic_email: string;
          clinic_name_en: string;
          clinic_tagline_bn: string;
          clinic_tagline_en: string;
          clinic_website: string;
          created_at: string;
          degrees_bn: string;
          degrees_en: string;
          directory_profile_id: string | null;
          doctor_description_bn: string;
          doctor_description_en: string;
          en_font: string;
          followup_text_bn: string;
          footer_note_bn: string;
          hospital_bn: string;
          hospital_en: string;
          logo_url: string | null;
          name_bn: string;
          name_en: string;
          off_day_bn: string;
          pad_design: string;
          practice_mode: string;
          profile_source_name: string | null;
          profile_source_ref: string | null;
          profile_verified_at: string | null;
          show_doctor_in_footer: boolean;
          show_generic_manufacturer: boolean;
          specialty_bn: string;
          specialty_en: string;
          updated_at: string;
          user_id: string;
          visit_time_bn: string;
          watermark: string;
          watermark_url: string | null;
        };
        Insert: {
          appointment_phone?: string;
          bmdc_no?: string;
          bn_font?: string;
          brand_color?: string;
          chamber_address_bn?: string;
          chamber_mobile?: string;
          chamber_name_bn?: string;
          chamber2_address_bn?: string;
          chamber2_mobile?: string;
          chamber2_name_bn?: string;
          chamber2_visit_time_bn?: string;
          clinic_address_en?: string;
          clinic_email?: string;
          clinic_name_en?: string;
          clinic_tagline_bn?: string;
          clinic_tagline_en?: string;
          clinic_website?: string;
          created_at?: string;
          degrees_bn?: string;
          degrees_en?: string;
          directory_profile_id?: string | null;
          doctor_description_bn?: string;
          doctor_description_en?: string;
          en_font?: string;
          followup_text_bn?: string;
          footer_note_bn?: string;
          hospital_bn?: string;
          hospital_en?: string;
          logo_url?: string | null;
          name_bn?: string;
          name_en?: string;
          off_day_bn?: string;
          pad_design?: string;
          practice_mode?: string;
          profile_source_name?: string | null;
          profile_source_ref?: string | null;
          profile_verified_at?: string | null;
          show_doctor_in_footer?: boolean;
          show_generic_manufacturer?: boolean;
          specialty_bn?: string;
          specialty_en?: string;
          updated_at?: string;
          user_id: string;
          visit_time_bn?: string;
          watermark?: string;
          watermark_url?: string | null;
        };
        Update: {
          appointment_phone?: string;
          bmdc_no?: string;
          bn_font?: string;
          brand_color?: string;
          chamber_address_bn?: string;
          chamber_mobile?: string;
          chamber_name_bn?: string;
          chamber2_address_bn?: string;
          chamber2_mobile?: string;
          chamber2_name_bn?: string;
          chamber2_visit_time_bn?: string;
          clinic_address_en?: string;
          clinic_email?: string;
          clinic_name_en?: string;
          clinic_tagline_bn?: string;
          clinic_tagline_en?: string;
          clinic_website?: string;
          created_at?: string;
          degrees_bn?: string;
          degrees_en?: string;
          directory_profile_id?: string | null;
          doctor_description_bn?: string;
          doctor_description_en?: string;
          en_font?: string;
          followup_text_bn?: string;
          footer_note_bn?: string;
          hospital_bn?: string;
          hospital_en?: string;
          logo_url?: string | null;
          name_bn?: string;
          name_en?: string;
          off_day_bn?: string;
          pad_design?: string;
          practice_mode?: string;
          profile_source_name?: string | null;
          profile_source_ref?: string | null;
          profile_verified_at?: string | null;
          show_doctor_in_footer?: boolean;
          show_generic_manufacturer?: boolean;
          specialty_bn?: string;
          specialty_en?: string;
          updated_at?: string;
          user_id?: string;
          visit_time_bn?: string;
          watermark?: string;
          watermark_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "doctor_profiles_directory_profile_id_fkey";
            columns: ["directory_profile_id"];
            isOneToOne: false;
            referencedRelation: "provider_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      import_jobs: {
        Row: {
          created_at: string;
          cursor: string | null;
          finished_at: string | null;
          id: string;
          inserted: number;
          kind: string;
          last_error: string | null;
          processed: number;
          started_at: string | null;
          status: string;
          total_estimate: number | null;
          updated: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          cursor?: string | null;
          finished_at?: string | null;
          id?: string;
          inserted?: number;
          kind: string;
          last_error?: string | null;
          processed?: number;
          started_at?: string | null;
          status?: string;
          total_estimate?: number | null;
          updated?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cursor?: string | null;
          finished_at?: string | null;
          id?: string;
          inserted?: number;
          kind?: string;
          last_error?: string | null;
          processed?: number;
          started_at?: string | null;
          status?: string;
          total_estimate?: number | null;
          updated?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      licenses: {
        Row: {
          device_code: string;
          expires_on: string | null;
          id: string;
          issued_at: string;
          issued_by: string | null;
          license_key: string;
          note: string;
          plan: string;
          revoke_reason: string;
          revoked_at: string | null;
          revoked_by: string | null;
          user_id: string | null;
        };
        Insert: {
          device_code: string;
          expires_on?: string | null;
          id?: string;
          issued_at?: string;
          issued_by?: string | null;
          license_key: string;
          note?: string;
          plan?: string;
          revoke_reason?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          user_id?: string | null;
        };
        Update: {
          device_code?: string;
          expires_on?: string | null;
          id?: string;
          issued_at?: string;
          issued_by?: string | null;
          license_key?: string;
          note?: string;
          plan?: string;
          revoke_reason?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      medicine_catalog: {
        Row: {
          brand_name: string;
          created_at: string;
          dgda_code: string | null;
          dosage_form: string;
          generic_name: string;
          id: string;
          is_active: boolean;
          manufacturer: string;
          owner_id: string | null;
          registration_status: string;
          source_name: string;
          source_ref: string | null;
          source_updated_at: string | null;
          source_version: string | null;
          strength: string;
          updated_at: string;
        };
        Insert: {
          brand_name: string;
          created_at?: string;
          dgda_code?: string | null;
          dosage_form?: string;
          generic_name?: string;
          id?: string;
          is_active?: boolean;
          manufacturer?: string;
          owner_id?: string | null;
          registration_status?: string;
          source_name?: string;
          source_ref?: string | null;
          source_updated_at?: string | null;
          source_version?: string | null;
          strength?: string;
          updated_at?: string;
        };
        Update: {
          brand_name?: string;
          created_at?: string;
          dgda_code?: string | null;
          dosage_form?: string;
          generic_name?: string;
          id?: string;
          is_active?: boolean;
          manufacturer?: string;
          owner_id?: string | null;
          registration_status?: string;
          source_name?: string;
          source_ref?: string | null;
          source_updated_at?: string | null;
          source_version?: string | null;
          strength?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      password_reset_requests: {
        Row: {
          created_at: string;
          device_code: string | null;
          handled_at: string | null;
          handled_by: string | null;
          id: string;
          message: string | null;
          request_email: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          device_code?: string | null;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          message?: string | null;
          request_email: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          device_code?: string | null;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          message?: string | null;
          request_email?: string;
          status?: string;
        };
        Relationships: [];
      };
      patients: {
        Row: {
          address: string | null;
          age: string | null;
          client_id: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          mobile: string | null;
          name: string;
          sex: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          address?: string | null;
          age?: string | null;
          client_id: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          mobile?: string | null;
          name: string;
          sex?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          address?: string | null;
          age?: string | null;
          client_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          mobile?: string | null;
          name?: string;
          sex?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      prescriptions: {
        Row: {
          advice: string | null;
          age: string | null;
          bp: string | null;
          branding_snapshot: Json | null;
          cc: string | null;
          client_id: string;
          client_payload: Json | null;
          created_at: string;
          deleted_at: string | null;
          diagnosis: string | null;
          drug_history: string | null;
          followup_days: string | null;
          id: string;
          inv: string | null;
          medicines: Json;
          mobile: string | null;
          oe_notes: string | null;
          patient_id: string | null;
          patient_name: string;
          pulse: string | null;
          sex: string | null;
          temp: string | null;
          updated_at: string;
          user_id: string;
          visit_date: string;
          weight: string | null;
        };
        Insert: {
          advice?: string | null;
          age?: string | null;
          bp?: string | null;
          branding_snapshot?: Json | null;
          cc?: string | null;
          client_id?: string;
          client_payload?: Json | null;
          created_at?: string;
          deleted_at?: string | null;
          diagnosis?: string | null;
          drug_history?: string | null;
          followup_days?: string | null;
          id?: string;
          inv?: string | null;
          medicines?: Json;
          mobile?: string | null;
          oe_notes?: string | null;
          patient_id?: string | null;
          patient_name: string;
          pulse?: string | null;
          sex?: string | null;
          temp?: string | null;
          updated_at?: string;
          user_id: string;
          visit_date?: string;
          weight?: string | null;
        };
        Update: {
          advice?: string | null;
          age?: string | null;
          bp?: string | null;
          branding_snapshot?: Json | null;
          cc?: string | null;
          client_id?: string;
          client_payload?: Json | null;
          created_at?: string;
          deleted_at?: string | null;
          diagnosis?: string | null;
          drug_history?: string | null;
          followup_days?: string | null;
          id?: string;
          inv?: string | null;
          medicines?: Json;
          mobile?: string | null;
          oe_notes?: string | null;
          patient_id?: string | null;
          patient_name?: string;
          pulse?: string | null;
          sex?: string | null;
          temp?: string | null;
          updated_at?: string;
          user_id?: string;
          visit_date?: string;
          weight?: string | null;
        };
        Relationships: [];
      };
      provider_directory: {
        Row: {
          address_bn: string;
          address_en: string;
          bmdc_no: string | null;
          chamber_en: string;
          created_at: string;
          data_updated_at: string | null;
          display_name_bn: string;
          display_name_en: string;
          doctor_names: string[];
          email: string;
          entity_type: string;
          hospital_bn: string;
          hospital_en: string;
          id: string;
          is_active: boolean;
          logo_url: string | null;
          mobile: string;
          qualifications_bn: string;
          qualifications_en: string;
          source_name: string;
          source_record_id: string | null;
          source_ref: string;
          specialty_bn: string;
          specialty_en: string;
          updated_at: string;
          verified_at: string | null;
          visit_time_en: string;
          website: string;
        };
        Insert: {
          address_bn?: string;
          address_en?: string;
          bmdc_no?: string | null;
          chamber_en?: string;
          created_at?: string;
          data_updated_at?: string | null;
          display_name_bn?: string;
          display_name_en: string;
          doctor_names?: string[];
          email?: string;
          entity_type: string;
          hospital_bn?: string;
          hospital_en?: string;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          mobile?: string;
          qualifications_bn?: string;
          qualifications_en?: string;
          source_name: string;
          source_record_id?: string | null;
          source_ref: string;
          specialty_bn?: string;
          specialty_en?: string;
          updated_at?: string;
          verified_at?: string | null;
          visit_time_en?: string;
          website?: string;
        };
        Update: {
          address_bn?: string;
          address_en?: string;
          bmdc_no?: string | null;
          chamber_en?: string;
          created_at?: string;
          data_updated_at?: string | null;
          display_name_bn?: string;
          display_name_en?: string;
          doctor_names?: string[];
          email?: string;
          entity_type?: string;
          hospital_bn?: string;
          hospital_en?: string;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          mobile?: string;
          qualifications_bn?: string;
          qualifications_en?: string;
          source_name?: string;
          source_record_id?: string | null;
          source_ref?: string;
          specialty_bn?: string;
          specialty_en?: string;
          updated_at?: string;
          verified_at?: string | null;
          visit_time_en?: string;
          website?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      activate_profile_template: {
        Args: { _template_id: string };
        Returns: Database["public"]["Tables"]["doctor_profile_templates"]["Row"];
      };
      submit_password_reset: {
        Args: {
          _username: string;
          _device_code?: string | null;
          _message?: string | null;
        };
        Returns: undefined;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      license_status: {
        Args: { _device: string };
        Returns: {
          device_code: string;
          plan: string;
          expires_on: string | null;
          issued_at: string;
          revoked_at: string | null;
          revoke_reason: string | null;
        }[];
      };
      claim_license: {
        Args: {
          _device_code: string;
          _license_key: string;
          _plan: string;
          _note?: string;
        };
        Returns: {
          license_key: string;
          plan: string;
          expires_on: string | null;
          created: boolean;
        }[];
      };
      admin_delete_license: { Args: { _id: string }; Returns: undefined };
      admin_license_directory: {
        Args: never;
        Returns: {
          id: string;
          device_code: string;
          plan: string;
          expires_on: string | null;
          note: string;
          license_key: string;
          issued_at: string;
          revoked_at: string | null;
          revoke_reason: string;
          owner_email: string | null;
        }[];
      };
      admin_user_directory: {
        Args: never;
        Returns: {
          user_id: string;
          email: string;
          role: Database["public"]["Enums"]["app_role"];
          role_created_at: string;
          last_sign_in_at: string | null;
          created_at: string;
          active: boolean;
          is_self: boolean;
        }[];
      };
      admin_set_user_active: {
        Args: { _email: string; _active: boolean };
        Returns: undefined;
      };
      admin_set_user_role: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      admin_sign_out_user: { Args: { _email: string }; Returns: undefined };
      admin_set_password: {
        Args: { _email: string; _new_password: string };
        Returns: undefined;
      };
      admin_create_user: {
        Args: {
          _email: string;
          _password: string;
          _role: Database["public"]["Enums"]["app_role"];
        };
        Returns: string;
      };
      show_limit: { Args: never; Returns: number };
      show_trgm: { Args: { "": string }; Returns: string[] };
    };
    Enums: {
      app_role: "admin" | "doctor";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "doctor"],
    },
  },
} as const;
