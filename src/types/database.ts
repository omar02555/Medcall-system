export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      appointment_slots: {
        Row: {
          booked_count: number
          capacity: number
          created_at: string
          end_time: string
          id: string
          session_id: string
          start_time: string
          status: string
          updated_at: string
        }
        Insert: {
          booked_count?: number
          capacity?: number
          created_at?: string
          end_time: string
          id?: string
          session_id: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          booked_count?: number
          capacity?: number
          created_at?: string
          end_time?: string
          id?: string
          session_id?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_slots_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "campaign_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: Json
          entity_id: string | null
          entity_type: string
          id: string
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "admin_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_history: {
        Row: {
          booking_id: string
          changed_by: string | null
          created_at: string
          event_type: string
          id: string
          metadata: Json
          new_session_id: string | null
          new_slot_id: string | null
          notes: string | null
          old_session_id: string | null
          old_slot_id: string | null
        }
        Insert: {
          booking_id: string
          changed_by?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          new_session_id?: string | null
          new_slot_id?: string | null
          notes?: string | null
          old_session_id?: string | null
          old_slot_id?: string | null
        }
        Update: {
          booking_id?: string
          changed_by?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          new_session_id?: string | null
          new_slot_id?: string | null
          notes?: string | null
          old_session_id?: string | null
          old_slot_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_history_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "admin_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_history_new_session_id_fkey"
            columns: ["new_session_id"]
            isOneToOne: false
            referencedRelation: "campaign_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_history_new_slot_id_fkey"
            columns: ["new_slot_id"]
            isOneToOne: false
            referencedRelation: "appointment_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_history_old_session_id_fkey"
            columns: ["old_session_id"]
            isOneToOne: false
            referencedRelation: "campaign_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_history_old_slot_id_fkey"
            columns: ["old_slot_id"]
            isOneToOne: false
            referencedRelation: "appointment_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          age_at_examination: number
          booking_reference: string
          campaign_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          club_id: string
          created_at: string
          id: string
          player_id: string
          session_id: string
          slot_id: string
          sport_id: string
          sports_level: string
          status: string
          updated_at: string
        }
        Insert: {
          age_at_examination: number
          booking_reference?: string
          campaign_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          club_id: string
          created_at?: string
          id?: string
          player_id: string
          session_id: string
          slot_id: string
          sport_id: string
          sports_level?: string
          status?: string
          updated_at?: string
        }
        Update: {
          age_at_examination?: number
          booking_reference?: string
          campaign_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          club_id?: string
          created_at?: string
          id?: string
          player_id?: string
          session_id?: string
          slot_id?: string
          sport_id?: string
          sports_level?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "admin_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "campaign_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "appointment_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_sessions: {
        Row: {
          campaign_id: string
          created_at: string
          end_time: string
          id: string
          max_capacity: number
          session_date: string
          slot_duration_minutes: number
          sport_id: string
          start_time: string
          status: string
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          end_time: string
          id?: string
          max_capacity?: number
          session_date: string
          slot_duration_minutes: number
          sport_id: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          end_time?: string
          id?: string
          max_capacity?: number
          session_date?: string
          slot_duration_minutes?: number
          sport_id?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_sessions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_sessions_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          booking_token: string
          campaign_code: string
          campaign_name: string
          club_id: string
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string
          id: string
          is_active: boolean
          location: string | null
          medical_level: string
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          booking_token?: string
          campaign_code: string
          campaign_name: string
          club_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date: string
          id?: string
          is_active?: boolean
          location?: string | null
          medical_level?: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          booking_token?: string
          campaign_code?: string
          campaign_name?: string
          club_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string
          id?: string
          is_active?: boolean
          location?: string | null
          medical_level?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "admin_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_contacts: {
        Row: {
          club_id: string
          contact_name: string
          contact_phone: string
          created_at: string
          id: string
          is_primary: boolean
          role_title: string | null
          updated_at: string
        }
        Insert: {
          club_id: string
          contact_name: string
          contact_phone: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role_title?: string | null
          updated_at?: string
        }
        Update: {
          club_id?: string
          contact_name?: string
          contact_phone?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role_title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_contacts_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_sports: {
        Row: {
          club_id: string
          created_at: string
          id: string
          sport_id: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          sport_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_sports_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_sports_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          address: string | null
          club_code: string
          club_name: string
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          description: string | null
          id: string
          logo_url: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          club_code: string
          club_name: string
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          club_code?: string
          club_name?: string
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      generated_documents: {
        Row: {
          batch_id: string | null
          booking_id: string | null
          campaign_id: string | null
          club_id: string | null
          created_at: string
          document_type: string
          error_message: string | null
          file_name: string
          generated_at: string
          generated_by: string | null
          generation_status: string
          id: string
          player_id: string | null
          record_count: number
          storage_path: string | null
          template_version: string
        }
        Insert: {
          batch_id?: string | null
          booking_id?: string | null
          campaign_id?: string | null
          club_id?: string | null
          created_at?: string
          document_type: string
          error_message?: string | null
          file_name: string
          generated_at?: string
          generated_by?: string | null
          generation_status?: string
          id?: string
          player_id?: string | null
          record_count?: number
          storage_path?: string | null
          template_version?: string
        }
        Update: {
          batch_id?: string | null
          booking_id?: string | null
          campaign_id?: string | null
          club_id?: string | null
          created_at?: string
          document_type?: string
          error_message?: string | null
          file_name?: string
          generated_at?: string
          generated_by?: string | null
          generation_status?: string
          id?: string
          player_id?: string | null
          record_count?: number
          storage_path?: string | null
          template_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_documents_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "admin_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_questionnaires: {
        Row: {
          accuracy_declaration: boolean
          answers: Json
          booking_id: string
          created_at: string
          guardian_consent: boolean
          id: string
          medical_data_consent: boolean
          questionnaire_version: string
          submitted_at: string
          updated_at: string
        }
        Insert: {
          accuracy_declaration: boolean
          answers: Json
          booking_id: string
          created_at?: string
          guardian_consent?: boolean
          id?: string
          medical_data_consent: boolean
          questionnaire_version?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          accuracy_declaration?: boolean
          answers?: Json
          booking_id?: string
          created_at?: string
          guardian_consent?: boolean
          id?: string
          medical_data_consent?: boolean
          questionnaire_version?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_questionnaires_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          created_at: string
          date_of_birth: string
          full_name: string
          gender: string
          guardian_name: string | null
          guardian_phone: string | null
          guardian_relationship: string | null
          id: string
          identity_document_normalized: string | null
          identity_document_number: string
          identity_document_type: string
          phone: string
          player_code: string
          potential_duplicate_flag: boolean
          potential_duplicate_notes: string | null
          sports_level: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date_of_birth: string
          full_name: string
          gender: string
          guardian_name?: string | null
          guardian_phone?: string | null
          guardian_relationship?: string | null
          id?: string
          identity_document_normalized?: string | null
          identity_document_number: string
          identity_document_type: string
          phone: string
          player_code?: string
          potential_duplicate_flag?: boolean
          potential_duplicate_notes?: string | null
          sports_level?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_of_birth?: string
          full_name?: string
          gender?: string
          guardian_name?: string | null
          guardian_phone?: string | null
          guardian_relationship?: string | null
          id?: string
          identity_document_normalized?: string | null
          identity_document_number?: string
          identity_document_type?: string
          phone?: string
          player_code?: string
          potential_duplicate_flag?: boolean
          potential_duplicate_notes?: string | null
          sports_level?: string
          updated_at?: string
        }
        Relationships: []
      }
      sports: {
        Row: {
          created_at: string
          description: string | null
          id: string
          sport_code: string
          sport_name_ar: string
          sport_name_en: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          sport_code: string
          sport_name_ar: string
          sport_name_en: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          sport_code?: string
          sport_name_ar?: string
          sport_name_en?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: Json
      }
      admin_reschedule_booking: {
        Args: { p_booking_id: string; p_new_slot_id: string; p_notes?: string }
        Returns: Json
      }
      admin_update_booking_registration: {
        Args: {
          p_booking_id: string
          p_date_of_birth: string
          p_full_name: string
          p_gender: string
          p_guardian_name?: string
          p_guardian_phone?: string
          p_guardian_relationship?: string
          p_identity_document_number: string
          p_identity_document_type: string
          p_notes?: string
          p_phone: string
          p_sports_level: string
        }
        Returns: Json
      }
      generate_session_slots: {
        Args: {
          p_capacity?: number
          p_session_id: string
          p_slot_duration_minutes?: number
        }
        Returns: Json
      }
      get_public_campaign_by_token: {
        Args: { p_booking_token: string }
        Returns: Json
      }
      log_document_download: {
        Args: {
          p_booking_id?: string
          p_file_name?: string
          p_generated_document_id?: string
        }
        Returns: undefined
      }
      submit_public_booking: {
        Args: {
          p_accuracy_declaration?: boolean
          p_booking_token: string
          p_date_of_birth: string
          p_full_name: string
          p_gender: string
          p_guardian_consent?: boolean
          p_guardian_name?: string
          p_guardian_phone?: string
          p_guardian_relationship?: string
          p_honeypot?: string
          p_identity_document_number: string
          p_identity_document_type: string
          p_medical_data_consent?: boolean
          p_phone: string
          p_questionnaire_answers?: Json
          p_questionnaire_version?: string
          p_session_id: string
          p_slot_id: string
          p_sports_level: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

