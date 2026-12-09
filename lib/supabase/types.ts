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
      activity_timeline: {
        Row: {
          activity_type: string
          actor_id: string | null
          client_visible: boolean
          created_at: string
          id: string
          metadata: Json | null
          scope_id: string
          scope_type: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_id?: string | null
          client_visible?: boolean
          created_at?: string
          id?: string
          metadata?: Json | null
          scope_id: string
          scope_type: string
          summary: string
        }
        Update: {
          activity_type?: string
          actor_id?: string | null
          client_visible?: boolean
          created_at?: string
          id?: string
          metadata?: Json | null
          scope_id?: string
          scope_type?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_timeline_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      add_ons: {
        Row: {
          created_at: string
          description: string | null
          eligibility_rule: string | null
          id: string
          name: string
          plan_option_id: string | null
          premium_rule: string | null
          product_version_id: string | null
          source_key: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          eligibility_rule?: string | null
          id?: string
          name: string
          plan_option_id?: string | null
          premium_rule?: string | null
          product_version_id?: string | null
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          eligibility_rule?: string | null
          id?: string
          name?: string
          plan_option_id?: string | null
          premium_rule?: string | null
          product_version_id?: string | null
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "add_ons_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "add_ons_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      application_carrier_forms: {
        Row: {
          age_band: string
          application_id: string
          created_at: string
          dependent_id: string | null
          document_library_id: string | null
          form_variant: string | null
          id: string
          match_status: string
          person_name_snapshot: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_band: string
          application_id: string
          created_at?: string
          dependent_id?: string | null
          document_library_id?: string | null
          form_variant?: string | null
          id?: string
          match_status: string
          person_name_snapshot: string
          updated_at?: string
        }
        Update: {
          age_band?: string
          application_id?: string
          created_at?: string
          dependent_id?: string | null
          document_library_id?: string | null
          form_variant?: string | null
          id?: string
          match_status?: string
          person_name_snapshot?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_carrier_forms_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_carrier_forms_dependent_id_fkey"
            columns: ["dependent_id"]
            isOneToOne: false
            referencedRelation: "dependents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_carrier_forms_document_library_id_fkey"
            columns: ["document_library_id"]
            isOneToOne: false
            referencedRelation: "document_library"
            referencedColumns: ["id"]
          },
        ]
      }
      application_dependents: {
        Row: {
          application_id: string
          beneficiary_birthdate: string | null
          beneficiary_contact: string | null
          beneficiary_name: string | null
          beneficiary_relation: string | null
          created_at: string
          dependent_id: string
          height_inches: number | null
          medical_notes: string | null
          pre_existing_status: string | null
          smoker_status: string | null
          updated_at: string
          weight_lbs: number | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          created_at?: string
          dependent_id: string
          height_inches?: number | null
          medical_notes?: string | null
          pre_existing_status?: string | null
          smoker_status?: string | null
          updated_at?: string
          weight_lbs?: number | null
        }
        Update: {
          application_id?: string
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          created_at?: string
          dependent_id?: string
          height_inches?: number | null
          medical_notes?: string | null
          pre_existing_status?: string | null
          smoker_status?: string | null
          updated_at?: string
          weight_lbs?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "application_dependents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_dependents_dependent_id_fkey"
            columns: ["dependent_id"]
            isOneToOne: false
            referencedRelation: "dependents"
            referencedColumns: ["id"]
          },
        ]
      }
      application_requirements: {
        Row: {
          application_id: string
          applies_to: string | null
          created_at: string
          document_name: string
          id: string
          is_required: boolean
          medical_review_subject: string | null
          notes: string | null
          phase: string | null
          required_document_item_id: string | null
          section: string | null
          sort_order: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          applies_to?: string | null
          created_at?: string
          document_name: string
          id?: string
          is_required?: boolean
          medical_review_subject?: string | null
          notes?: string | null
          phase?: string | null
          required_document_item_id?: string | null
          section?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          applies_to?: string | null
          created_at?: string
          document_name?: string
          id?: string
          is_required?: boolean
          medical_review_subject?: string | null
          notes?: string | null
          phase?: string | null
          required_document_item_id?: string | null
          section?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_requirements_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_requirements_required_document_item_id_fkey"
            columns: ["required_document_item_id"]
            isOneToOne: false
            referencedRelation: "required_document_items"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          application_type: string
          assigned_user_id: string | null
          beneficiary_birthdate: string | null
          beneficiary_contact: string | null
          beneficiary_name: string | null
          beneficiary_relation: string | null
          client_id: string
          coverage_type: string | null
          created_at: string
          date_started: string | null
          date_submitted: string | null
          desired_start_date: string | null
          estimated_premium: number | null
          height_inches: number | null
          id: string
          medical_class: string | null
          medical_notes: string | null
          medical_review_cleared_at: string | null
          medical_review_cleared_by: string | null
          notes: string | null
          pacific_cross_contact_id: string | null
          payment_proof_sent_date: string | null
          payment_received_date: string | null
          plan_option_id: string | null
          policy_id: string | null
          policy_issued_date: string | null
          pre_existing_status: string | null
          preferred_payment_mode: string | null
          product_version_id: string | null
          proposal_received_date: string | null
          proposal_sent_date: string | null
          reference_no: string | null
          remote_sale: boolean
          smoker_status: string | null
          status: string
          updated_at: string
          weight_lbs: number | null
          wizard_state: Json | null
        }
        ComputedFields: never
        Insert: {
          application_type?: string
          assigned_user_id?: string | null
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          client_id: string
          coverage_type?: string | null
          created_at?: string
          date_started?: string | null
          date_submitted?: string | null
          desired_start_date?: string | null
          estimated_premium?: number | null
          height_inches?: number | null
          id?: string
          medical_class?: string | null
          medical_notes?: string | null
          medical_review_cleared_at?: string | null
          medical_review_cleared_by?: string | null
          notes?: string | null
          pacific_cross_contact_id?: string | null
          payment_proof_sent_date?: string | null
          payment_received_date?: string | null
          plan_option_id?: string | null
          policy_id?: string | null
          policy_issued_date?: string | null
          pre_existing_status?: string | null
          preferred_payment_mode?: string | null
          product_version_id?: string | null
          proposal_received_date?: string | null
          proposal_sent_date?: string | null
          reference_no?: string | null
          remote_sale?: boolean
          smoker_status?: string | null
          status?: string
          updated_at?: string
          weight_lbs?: number | null
          wizard_state?: Json | null
        }
        Update: {
          application_type?: string
          assigned_user_id?: string | null
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          client_id?: string
          coverage_type?: string | null
          created_at?: string
          date_started?: string | null
          date_submitted?: string | null
          desired_start_date?: string | null
          estimated_premium?: number | null
          height_inches?: number | null
          id?: string
          medical_class?: string | null
          medical_notes?: string | null
          medical_review_cleared_at?: string | null
          medical_review_cleared_by?: string | null
          notes?: string | null
          pacific_cross_contact_id?: string | null
          payment_proof_sent_date?: string | null
          payment_received_date?: string | null
          plan_option_id?: string | null
          policy_id?: string | null
          policy_issued_date?: string | null
          pre_existing_status?: string | null
          preferred_payment_mode?: string | null
          product_version_id?: string | null
          proposal_received_date?: string | null
          proposal_sent_date?: string | null
          reference_no?: string | null
          remote_sale?: boolean
          smoker_status?: string | null
          status?: string
          updated_at?: string
          weight_lbs?: number | null
          wizard_state?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "applications_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_medical_review_cleared_by_fkey"
            columns: ["medical_review_cleared_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_pacific_cross_contact_id_fkey"
            columns: ["pacific_cross_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          ip_address: string | null
          new_value: Json | null
          previous_value: Json | null
          record_id: string | null
          table_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          previous_value?: Json | null
          record_id?: string | null
          table_name?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          previous_value?: Json | null
          record_id?: string | null
          table_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_requirements: {
        Row: {
          applies_to: string | null
          claim_id: string
          created_at: string
          document_name: string
          id: string
          is_required: boolean
          notes: string | null
          required_document_item_id: string | null
          sort_order: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string | null
          claim_id: string
          created_at?: string
          document_name: string
          id?: string
          is_required?: boolean
          notes?: string | null
          required_document_item_id?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Update: {
          applies_to?: string | null
          claim_id?: string
          created_at?: string
          document_name?: string
          id?: string
          is_required?: boolean
          notes?: string | null
          required_document_item_id?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_requirements_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_requirements_required_document_item_id_fkey"
            columns: ["required_document_item_id"]
            isOneToOne: false
            referencedRelation: "required_document_items"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          amount_approved: number | null
          amount_claimed: number | null
          claim_submitted_date: string | null
          claim_type: string | null
          client_id: string
          compliance_due_date: string | null
          compliance_required: boolean
          created_at: string
          currency: string | null
          documents_received_date: string | null
          first_layer_exhausted: boolean | null
          flexishield_payable_amount: number | null
          hmo_mbl_amount: number | null
          id: string
          incident_date: string | null
          notes: string | null
          outcome: string | null
          pacific_cross_contact_id: string | null
          policy_id: string | null
          reference_no: string | null
          remaining_eligible_expenses: number | null
          status: string
          submission_mode: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_approved?: number | null
          amount_claimed?: number | null
          claim_submitted_date?: string | null
          claim_type?: string | null
          client_id: string
          compliance_due_date?: string | null
          compliance_required?: boolean
          created_at?: string
          currency?: string | null
          documents_received_date?: string | null
          first_layer_exhausted?: boolean | null
          flexishield_payable_amount?: number | null
          hmo_mbl_amount?: number | null
          id?: string
          incident_date?: string | null
          notes?: string | null
          outcome?: string | null
          pacific_cross_contact_id?: string | null
          policy_id?: string | null
          reference_no?: string | null
          remaining_eligible_expenses?: number | null
          status?: string
          submission_mode?: string | null
          updated_at?: string
        }
        Update: {
          amount_approved?: number | null
          amount_claimed?: number | null
          claim_submitted_date?: string | null
          claim_type?: string | null
          client_id?: string
          compliance_due_date?: string | null
          compliance_required?: boolean
          created_at?: string
          currency?: string | null
          documents_received_date?: string | null
          first_layer_exhausted?: boolean | null
          flexishield_payable_amount?: number | null
          hmo_mbl_amount?: number | null
          id?: string
          incident_date?: string | null
          notes?: string | null
          outcome?: string | null
          pacific_cross_contact_id?: string | null
          policy_id?: string | null
          reference_no?: string | null
          remaining_eligible_expenses?: number | null
          status?: string
          submission_mode?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_pacific_cross_contact_id_fkey"
            columns: ["pacific_cross_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          assigned_user_id: string | null
          client_type: string
          coverage_tier: string | null
          created_at: string
          date_of_birth: string | null
          do_not_contact: boolean
          early_payer: boolean
          email: string | null
          est_premium: number | null
          expected_close_date: string | null
          family_size: number | null
          first_name: string
          gender: string | null
          id: string
          last_name: string
          lead_source: string | null
          lead_stage: string | null
          lead_status: string | null
          lifecycle_stage: string
          mobile_number: string | null
          next_follow_up_date: string | null
          notes: string | null
          payment_frequency: string | null
          preferred_channel: string | null
          product_interest: string | null
          proposal_decision: string | null
          proposal_status: string | null
          reference_no: string | null
          select_variant: string | null
          status: string
          updated_at: string
          vip_status: boolean
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_user_id?: string | null
          client_type?: string
          coverage_tier?: string | null
          created_at?: string
          date_of_birth?: string | null
          do_not_contact?: boolean
          early_payer?: boolean
          email?: string | null
          est_premium?: number | null
          expected_close_date?: string | null
          family_size?: number | null
          first_name: string
          gender?: string | null
          id?: string
          last_name: string
          lead_source?: string | null
          lead_stage?: string | null
          lead_status?: string | null
          lifecycle_stage?: string
          mobile_number?: string | null
          next_follow_up_date?: string | null
          notes?: string | null
          payment_frequency?: string | null
          preferred_channel?: string | null
          product_interest?: string | null
          proposal_decision?: string | null
          proposal_status?: string | null
          reference_no?: string | null
          select_variant?: string | null
          status?: string
          updated_at?: string
          vip_status?: boolean
        }
        Update: {
          address?: string | null
          assigned_user_id?: string | null
          client_type?: string
          coverage_tier?: string | null
          created_at?: string
          date_of_birth?: string | null
          do_not_contact?: boolean
          early_payer?: boolean
          email?: string | null
          est_premium?: number | null
          expected_close_date?: string | null
          family_size?: number | null
          first_name?: string
          gender?: string | null
          id?: string
          last_name?: string
          lead_source?: string | null
          lead_stage?: string | null
          lead_status?: string | null
          lifecycle_stage?: string
          mobile_number?: string | null
          next_follow_up_date?: string | null
          notes?: string | null
          payment_frequency?: string | null
          preferred_channel?: string | null
          product_interest?: string | null
          proposal_decision?: string | null
          proposal_status?: string | null
          reference_no?: string | null
          select_variant?: string | null
          status?: string
          updated_at?: string
          vip_status?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "clients_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rates: {
        Row: {
          business_type: string
          created_at: string
          effective_date: string
          id: string
          notes: string | null
          product_id: string
          rate_pct: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_type: string
          created_at?: string
          effective_date?: string
          id?: string
          notes?: string | null
          product_id: string
          rate_pct?: number | null
          updated_at?: string
        }
        Update: {
          business_type?: string
          created_at?: string
          effective_date?: string
          id?: string
          notes?: string | null
          product_id?: string
          rate_pct?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rates_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          amount: number | null
          client_id: string | null
          commission_rate_id: string | null
          created_at: string
          currency: string | null
          estimated_amount: number | null
          follow_up_date: string | null
          id: string
          notes: string | null
          or_number: string | null
          pacific_cross_contact_id: string | null
          paid_date: string | null
          payment_id: string | null
          policy_id: string | null
          rate_pct: number | null
          received_date: string | null
          updated_at: string
          voucher_document_id: string | null
          voucher_received_at: string | null
          voucher_reference: string | null
          voucher_status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          client_id?: string | null
          commission_rate_id?: string | null
          created_at?: string
          currency?: string | null
          estimated_amount?: number | null
          follow_up_date?: string | null
          id?: string
          notes?: string | null
          or_number?: string | null
          pacific_cross_contact_id?: string | null
          paid_date?: string | null
          payment_id?: string | null
          policy_id?: string | null
          rate_pct?: number | null
          received_date?: string | null
          updated_at?: string
          voucher_document_id?: string | null
          voucher_received_at?: string | null
          voucher_reference?: string | null
          voucher_status?: string
        }
        Update: {
          amount?: number | null
          client_id?: string | null
          commission_rate_id?: string | null
          created_at?: string
          currency?: string | null
          estimated_amount?: number | null
          follow_up_date?: string | null
          id?: string
          notes?: string | null
          or_number?: string | null
          pacific_cross_contact_id?: string | null
          paid_date?: string | null
          payment_id?: string | null
          policy_id?: string | null
          rate_pct?: number | null
          received_date?: string | null
          updated_at?: string
          voucher_document_id?: string | null
          voucher_received_at?: string | null
          voucher_reference?: string | null
          voucher_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_commission_rate_id_fkey"
            columns: ["commission_rate_id"]
            isOneToOne: false
            referencedRelation: "commission_rates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_pacific_cross_contact_id_fkey"
            columns: ["pacific_cross_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_voucher_document_id_fkey"
            columns: ["voucher_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_voucher_document_scope_fkey"
            columns: ["voucher_document_id", "id", "client_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id", "commission_id", "client_id"]
          },
        ]
      }
      communication_library_documents: {
        Row: {
          communication_id: string
          created_at: string
          document_library_id: string
          document_name_snapshot: string
          file_path_snapshot: string
          version_label_snapshot: string
        }
        ComputedFields: never
        Insert: {
          communication_id: string
          created_at?: string
          document_library_id: string
          document_name_snapshot: string
          file_path_snapshot: string
          version_label_snapshot: string
        }
        Update: {
          communication_id?: string
          created_at?: string
          document_library_id?: string
          document_name_snapshot?: string
          file_path_snapshot?: string
          version_label_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_library_documents_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: false
            referencedRelation: "communications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_library_documents_document_library_id_fkey"
            columns: ["document_library_id"]
            isOneToOne: false
            referencedRelation: "document_library"
            referencedColumns: ["id"]
          },
        ]
      }
      communications: {
        Row: {
          application_id: string | null
          channel: string | null
          claim_id: string | null
          client_id: string | null
          created_at: string
          delivery_status: string | null
          direction: string | null
          email_thread_id: string | null
          external_contact_id: string | null
          id: string
          notes: string | null
          occurred_at: string
          policy_id: string | null
          reference_no: string | null
          related_user_id: string | null
          renewal_id: string | null
          subject: string | null
          summary: string | null
          travel_request_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          channel?: string | null
          claim_id?: string | null
          client_id?: string | null
          created_at?: string
          delivery_status?: string | null
          direction?: string | null
          email_thread_id?: string | null
          external_contact_id?: string | null
          id?: string
          notes?: string | null
          occurred_at?: string
          policy_id?: string | null
          reference_no?: string | null
          related_user_id?: string | null
          renewal_id?: string | null
          subject?: string | null
          summary?: string | null
          travel_request_id?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string | null
          channel?: string | null
          claim_id?: string | null
          client_id?: string | null
          created_at?: string
          delivery_status?: string | null
          direction?: string | null
          email_thread_id?: string | null
          external_contact_id?: string | null
          id?: string
          notes?: string | null
          occurred_at?: string
          policy_id?: string | null
          reference_no?: string | null
          related_user_id?: string | null
          renewal_id?: string | null
          subject?: string | null
          summary?: string | null
          travel_request_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communications_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_external_contact_id_fkey"
            columns: ["external_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_related_user_id_fkey"
            columns: ["related_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      dependents: {
        Row: {
          created_at: string
          date_of_birth: string | null
          email: string | null
          full_name: string
          gender: string | null
          id: string
          mobile_number: string | null
          notes: string | null
          policy_id: string | null
          primary_client_id: string
          relationship: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          full_name: string
          gender?: string | null
          id?: string
          mobile_number?: string | null
          notes?: string | null
          policy_id?: string | null
          primary_client_id: string
          relationship?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          mobile_number?: string | null
          notes?: string | null
          policy_id?: string | null
          primary_client_id?: string
          relationship?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dependents_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dependents_primary_client_id_fkey"
            columns: ["primary_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_rules: {
        Row: {
          applies_to: string | null
          created_at: string
          discount_type: string | null
          discount_value: number | null
          eligibility_rule: string | null
          id: string
          name: string
          plan_option_id: string | null
          product_version_id: string | null
          source_key: string | null
          source_notes: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string | null
          created_at?: string
          discount_type?: string | null
          discount_value?: number | null
          eligibility_rule?: string | null
          id?: string
          name: string
          plan_option_id?: string | null
          product_version_id?: string | null
          source_key?: string | null
          source_notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          applies_to?: string | null
          created_at?: string
          discount_type?: string | null
          discount_value?: number | null
          eligibility_rule?: string | null
          id?: string
          name?: string
          plan_option_id?: string | null
          product_version_id?: string | null
          source_key?: string | null
          source_notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "discount_rules_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      document_library: {
        Row: {
          age_band: string
          approval_status: string
          created_at: string
          distribution_notes: string | null
          document_name: string
          document_type: string | null
          effective_date: string | null
          expiry_date: string | null
          file_path: string | null
          file_size_bytes: number | null
          id: string
          mime_type: string | null
          notes: string | null
          original_file_name: string | null
          preview_path: string | null
          product_version_id: string | null
          status: string
          updated_at: string
          uploaded_by: string | null
          variant: string | null
          version_label: string
        }
        ComputedFields: never
        Insert: {
          age_band?: string
          approval_status?: string
          created_at?: string
          distribution_notes?: string | null
          document_name: string
          document_type?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          mime_type?: string | null
          notes?: string | null
          original_file_name?: string | null
          preview_path?: string | null
          product_version_id?: string | null
          status?: string
          updated_at?: string
          uploaded_by?: string | null
          variant?: string | null
          version_label: string
        }
        Update: {
          age_band?: string
          approval_status?: string
          created_at?: string
          distribution_notes?: string | null
          document_name?: string
          document_type?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          mime_type?: string | null
          notes?: string | null
          original_file_name?: string | null
          preview_path?: string | null
          product_version_id?: string | null
          status?: string
          updated_at?: string
          uploaded_by?: string | null
          variant?: string | null
          version_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_library_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_library_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          application_id: string | null
          application_requirement_id: string | null
          claim_id: string | null
          claim_requirement_id: string | null
          client_id: string | null
          commission_id: string | null
          created_at: string
          document_type: string | null
          file_path: string | null
          id: string
          name: string
          notes: string | null
          policy_id: string | null
          reference_no: string | null
          renewal_id: string | null
          source_library_document_id: string | null
          status: string
          travel_request_id: string | null
          travel_requirement_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
          version: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          application_requirement_id?: string | null
          claim_id?: string | null
          claim_requirement_id?: string | null
          client_id?: string | null
          commission_id?: string | null
          created_at?: string
          document_type?: string | null
          file_path?: string | null
          id?: string
          name: string
          notes?: string | null
          policy_id?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          source_library_document_id?: string | null
          status?: string
          travel_request_id?: string | null
          travel_requirement_id?: string | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
          version?: number
          visibility?: string
        }
        Update: {
          application_id?: string | null
          application_requirement_id?: string | null
          claim_id?: string | null
          claim_requirement_id?: string | null
          client_id?: string | null
          commission_id?: string | null
          created_at?: string
          document_type?: string | null
          file_path?: string | null
          id?: string
          name?: string
          notes?: string | null
          policy_id?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          source_library_document_id?: string | null
          status?: string
          travel_request_id?: string | null
          travel_requirement_id?: string | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_application_requirement_id_fkey"
            columns: ["application_requirement_id"]
            isOneToOne: false
            referencedRelation: "application_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_claim_requirement_id_fkey"
            columns: ["claim_requirement_id"]
            isOneToOne: false
            referencedRelation: "claim_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_commission_client_fkey"
            columns: ["commission_id", "client_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id", "client_id"]
          },
          {
            foreignKeyName: "documents_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_source_library_document_id_fkey"
            columns: ["source_library_document_id"]
            isOneToOne: false
            referencedRelation: "document_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_travel_requirement_id_fkey"
            columns: ["travel_requirement_id"]
            isOneToOne: false
            referencedRelation: "travel_request_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          id: string
          product_version_id: string | null
          status: string
          subject: string | null
          template_name: string
          updated_at: string
          workflow_step_id: string | null
          workflow_template_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          channel?: string
          created_at?: string
          id?: string
          product_version_id?: string | null
          status?: string
          subject?: string | null
          template_name: string
          updated_at?: string
          workflow_step_id?: string | null
          workflow_template_id?: string | null
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          id?: string
          product_version_id?: string | null
          status?: string
          subject?: string | null
          template_name?: string
          updated_at?: string
          workflow_step_id?: string | null
          workflow_template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_templates_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_templates_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      external_contacts: {
        Row: {
          contact_type: string | null
          created_at: string
          department: string | null
          effective_date: string | null
          email: string | null
          end_date: string | null
          id: string
          last_verified_date: string | null
          name: string
          notes: string | null
          organization: string | null
          phone: string | null
          replacement_contact_id: string | null
          role: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_type?: string | null
          created_at?: string
          department?: string | null
          effective_date?: string | null
          email?: string | null
          end_date?: string | null
          id?: string
          last_verified_date?: string | null
          name: string
          notes?: string | null
          organization?: string | null
          phone?: string | null
          replacement_contact_id?: string | null
          role?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          contact_type?: string | null
          created_at?: string
          department?: string | null
          effective_date?: string | null
          email?: string | null
          end_date?: string | null
          id?: string
          last_verified_date?: string | null
          name?: string
          notes?: string | null
          organization?: string | null
          phone?: string | null
          replacement_contact_id?: string | null
          role?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_contacts_replacement_contact_id_fkey"
            columns: ["replacement_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      external_coverage: {
        Row: {
          client_id: string
          coverage_type: string | null
          created_at: string
          currency: string | null
          effective_date: string | null
          expiry_date: string | null
          id: string
          maximum_benefit_limit: number | null
          notes: string | null
          plan_name: string | null
          policy_id: string | null
          proof_document_id: string | null
          provider_name: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          coverage_type?: string | null
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          maximum_benefit_limit?: number | null
          notes?: string | null
          plan_name?: string | null
          policy_id?: string | null
          proof_document_id?: string | null
          provider_name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          coverage_type?: string | null
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          maximum_benefit_limit?: number | null
          notes?: string | null
          plan_name?: string | null
          policy_id?: string | null
          proof_document_id?: string | null
          provider_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_coverage_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_coverage_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_coverage_proof_document_id_fkey"
            columns: ["proof_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_connections: {
        Row: {
          connected_at: string
          connected_by: string
          google_subject: string
          granted_scopes: string[]
          id: string
          last_auth_error_code: string | null
          last_checked_at: string
          mailbox_email: string
          oauth_client_id: string
          refresh_token_ciphertext: string
          refresh_token_expires_at: string | null
          revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connected_at: string
          connected_by: string
          google_subject: string
          granted_scopes: string[]
          id?: string
          last_auth_error_code?: string | null
          last_checked_at: string
          mailbox_email: string
          oauth_client_id: string
          refresh_token_ciphertext: string
          refresh_token_expires_at?: string | null
          revision: number
          status: string
          updated_at?: string
        }
        Update: {
          connected_at?: string
          connected_by?: string
          google_subject?: string
          granted_scopes?: string[]
          id?: string
          last_auth_error_code?: string | null
          last_checked_at?: string
          mailbox_email?: string
          oauth_client_id?: string
          refresh_token_ciphertext?: string
          refresh_token_expires_at?: string | null
          revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_connections_mailbox_policy_fkey"
            columns: ["mailbox_email"]
            isOneToOne: false
            referencedRelation: "gmail_mailbox_policy"
            referencedColumns: ["mailbox_email"]
          },
        ]
      }
      gmail_inbox_corrections: {
        Row: {
          actor_id: string
          after_state: Json | null
          before_state: NonNullable<Json>
          created_at: string
          dispositions: NonNullable<Json>
          id: string
          message_id: string
          reason: string
          revision: string
          transaction_id: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          after_state?: Json | null
          before_state: NonNullable<Json>
          created_at?: string
          dispositions: NonNullable<Json>
          id?: string
          message_id: string
          reason: string
          revision: string
          transaction_id?: number
        }
        Update: {
          actor_id?: string
          after_state?: Json | null
          before_state?: NonNullable<Json>
          created_at?: string
          dispositions?: NonNullable<Json>
          id?: string
          message_id?: string
          reason?: string
          revision?: string
          transaction_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmail_inbox_corrections_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_inbox_corrections_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "gmail_inbox_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_inbox_filings: {
        Row: {
          document_id: string
          filed_at: string
          filed_by: string
          message_id: string
          part_id: string
          purpose: string
          requirement_id: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          filed_at?: string
          filed_by: string
          message_id: string
          part_id: string
          purpose: string
          requirement_id?: string | null
          storage_path: string
        }
        Update: {
          document_id?: string
          filed_at?: string
          filed_by?: string
          message_id?: string
          part_id?: string
          purpose?: string
          requirement_id?: string | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_inbox_filings_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_inbox_filings_filed_by_fkey"
            columns: ["filed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_inbox_filings_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "gmail_inbox_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_inbox_messages: {
        Row: {
          attachments: NonNullable<Json>
          authentication_results: string | null
          body_text: string
          body_truncated: boolean
          cc_addresses: string[]
          client_id: string | null
          communication_id: string | null
          created_at: string
          filed_parts: NonNullable<Json>
          from_address: string
          from_name: string
          gmail_message_id: string
          gmail_thread_id: string
          google_subject: string
          id: string
          in_reply_to: string | null
          is_auto_reply: boolean
          linked_at: string | null
          linked_by: string | null
          message_references: string[]
          received_at: string
          rfc_message_id: string | null
          subject: string
          target_id: string | null
          target_kind: string | null
          to_addresses: string[]
          unread: boolean | null
        }
        ComputedFields: never
        Insert: {
          attachments: NonNullable<Json>
          authentication_results?: string | null
          body_text: string
          body_truncated: boolean
          cc_addresses?: string[]
          client_id?: string | null
          communication_id?: string | null
          created_at?: string
          filed_parts?: NonNullable<Json>
          from_address: string
          from_name: string
          gmail_message_id: string
          gmail_thread_id: string
          google_subject: string
          id?: string
          in_reply_to?: string | null
          is_auto_reply: boolean
          linked_at?: string | null
          linked_by?: string | null
          message_references?: string[]
          received_at: string
          rfc_message_id?: string | null
          subject: string
          target_id?: string | null
          target_kind?: string | null
          to_addresses?: string[]
          unread?: boolean | null
        }
        Update: {
          attachments?: NonNullable<Json>
          authentication_results?: string | null
          body_text?: string
          body_truncated?: boolean
          cc_addresses?: string[]
          client_id?: string | null
          communication_id?: string | null
          created_at?: string
          filed_parts?: NonNullable<Json>
          from_address?: string
          from_name?: string
          gmail_message_id?: string
          gmail_thread_id?: string
          google_subject?: string
          id?: string
          in_reply_to?: string | null
          is_auto_reply?: boolean
          linked_at?: string | null
          linked_by?: string | null
          message_references?: string[]
          received_at?: string
          rfc_message_id?: string | null
          subject?: string
          target_id?: string | null
          target_kind?: string | null
          to_addresses?: string[]
          unread?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "gmail_inbox_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_inbox_messages_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: true
            referencedRelation: "communications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_inbox_messages_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_inbox_notifications: {
        Row: {
          email_address: string
          history_id: string
          message_id: string
          received_at: string
          subscription: string
        }
        ComputedFields: never
        Insert: {
          email_address: string
          history_id: string
          message_id: string
          received_at?: string
          subscription: string
        }
        Update: {
          email_address?: string
          history_id?: string
          message_id?: string
          received_at?: string
          subscription?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_inbox_notifications_mailbox_policy_fkey"
            columns: ["email_address"]
            isOneToOne: false
            referencedRelation: "gmail_mailbox_policy"
            referencedColumns: ["mailbox_email"]
          },
          {
            foreignKeyName: "gmail_inbox_notifications_subscription_policy_fkey"
            columns: ["subscription"]
            isOneToOne: false
            referencedRelation: "gmail_mailbox_policy"
            referencedColumns: ["push_subscription"]
          },
        ]
      }
      gmail_inbox_sync: {
        Row: {
          enabled_at: string
          enabled_by: string
          google_subject: string
          history_id: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          lease_history_id: string | null
          lease_notification_version: number | null
          lease_page_token: string | null
          lease_recovery_history_id: string | null
          lease_token: string | null
          lease_until: string | null
          notification_version: number
          oauth_client_id: string
          page_token: string | null
          pending: boolean
          recovery_history_id: string | null
          watch_expires_at: string | null
        }
        ComputedFields: never
        Insert: {
          enabled_at: string
          enabled_by: string
          google_subject: string
          history_id: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          lease_history_id?: string | null
          lease_notification_version?: number | null
          lease_page_token?: string | null
          lease_recovery_history_id?: string | null
          lease_token?: string | null
          lease_until?: string | null
          notification_version?: number
          oauth_client_id: string
          page_token?: string | null
          pending?: boolean
          recovery_history_id?: string | null
          watch_expires_at?: string | null
        }
        Update: {
          enabled_at?: string
          enabled_by?: string
          google_subject?: string
          history_id?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          lease_history_id?: string | null
          lease_notification_version?: number | null
          lease_page_token?: string | null
          lease_recovery_history_id?: string | null
          lease_token?: string | null
          lease_until?: string | null
          notification_version?: number
          oauth_client_id?: string
          page_token?: string | null
          pending?: boolean
          recovery_history_id?: string | null
          watch_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gmail_inbox_sync_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_mailbox_policy: {
        Row: {
          id: string
          mailbox_email: string
          push_subscription: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mailbox_email: string
          push_subscription?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          mailbox_email?: string
          push_subscription?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      gmail_oauth_attempts: {
        Row: {
          baseline_revision: number
          browser_binding_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          initiating_actor_id: string
          nonce_hash: string
          oauth_client_id: string
          redirect_uri: string
          state_hash: string
          verifier_ciphertext: string
        }
        ComputedFields: never
        Insert: {
          baseline_revision: number
          browser_binding_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          initiating_actor_id: string
          nonce_hash: string
          oauth_client_id: string
          redirect_uri: string
          state_hash: string
          verifier_ciphertext: string
        }
        Update: {
          baseline_revision?: number
          browser_binding_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          initiating_actor_id?: string
          nonce_hash?: string
          oauth_client_id?: string
          redirect_uri?: string
          state_hash?: string
          verifier_ciphertext?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_oauth_attempts_initiating_actor_id_fkey"
            columns: ["initiating_actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_outbound_messages: {
        Row: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acceptance_metadata?: NonNullable<Json>
          accepted_at?: string | null
          actor_id: string
          attachments?: NonNullable<Json>
          body: string
          cc_recipients?: string[]
          client_id: string
          communication_id: string
          created_at?: string
          dispatch_started_at?: string | null
          dispatch_token?: string | null
          effects_applied_at?: string | null
          error_code?: string | null
          external_contact_id?: string | null
          generation?: number
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          google_subject: string
          id: string
          in_reply_to?: string | null
          message_references?: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status?: number | null
          recipient_email: string
          repeat_of?: string | null
          reply_to_message_id?: string | null
          requested_thread_id?: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state?: string
          subject: string
          target_id: string
          target_kind: string
          template_name?: string | null
          to_recipients: string[]
          updated_at?: string
        }
        Update: {
          acceptance_metadata?: NonNullable<Json>
          accepted_at?: string | null
          actor_id?: string
          attachments?: NonNullable<Json>
          body?: string
          cc_recipients?: string[]
          client_id?: string
          communication_id?: string
          created_at?: string
          dispatch_started_at?: string | null
          dispatch_token?: string | null
          effects_applied_at?: string | null
          error_code?: string | null
          external_contact_id?: string | null
          generation?: number
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          google_subject?: string
          id?: string
          in_reply_to?: string | null
          message_references?: string[]
          oauth_client_id?: string
          origin?: NonNullable<Json>
          payload_hash?: string
          prepared_by?: string
          provider_http_status?: number | null
          recipient_email?: string
          repeat_of?: string | null
          reply_to_message_id?: string | null
          requested_thread_id?: string | null
          rfc_message_id?: string
          sender_email?: string
          source_key?: string
          state?: string
          subject?: string
          target_id?: string
          target_kind?: string
          template_name?: string | null
          to_recipients?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_outbound_messages_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: true
            referencedRelation: "communications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_external_contact_id_fkey"
            columns: ["external_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_prepared_by_fkey"
            columns: ["prepared_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_repeat_of_fkey"
            columns: ["repeat_of"]
            isOneToOne: true
            referencedRelation: "gmail_outbound_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "gmail_inbox_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmail_outbound_messages_sender_policy_fkey"
            columns: ["sender_email"]
            isOneToOne: false
            referencedRelation: "gmail_mailbox_policy"
            referencedColumns: ["mailbox_email"]
          },
        ]
      }
      group_accounts: {
        Row: {
          address: string | null
          assigned_user_id: string | null
          billing_cycle: string
          created_at: string
          effective_date: string | null
          expiry_date: string | null
          id: string
          name: string
          notes: string | null
          policy_id: string | null
          premium_amount: number | null
          primary_contact_id: string | null
          product_version_id: string | null
          reference_no: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_user_id?: string | null
          billing_cycle?: string
          created_at?: string
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          name: string
          notes?: string | null
          policy_id?: string | null
          premium_amount?: number | null
          primary_contact_id?: string | null
          product_version_id?: string | null
          reference_no?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          assigned_user_id?: string | null
          billing_cycle?: string
          created_at?: string
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          policy_id?: string | null
          premium_amount?: number | null
          primary_contact_id?: string | null
          product_version_id?: string | null
          reference_no?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_accounts_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_accounts_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_accounts_primary_contact_id_fkey"
            columns: ["primary_contact_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_accounts_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          address: string | null
          beneficiary_birth_date: string | null
          beneficiary_name: string | null
          birth_date: string | null
          civil_status: string | null
          client_id: string | null
          coverage_tier: string
          created_at: string
          ecard_status: string
          effective_date: string | null
          email: string | null
          first_name: string | null
          full_name: string
          gender: string | null
          group_id: string
          id: string
          join_date: string | null
          landline_number: string | null
          last_name: string | null
          maximum_benefit_limit: number | null
          middle_initial: string | null
          mobile_number: string | null
          nationality: string | null
          notes: string | null
          occupation_grade: string | null
          philhealth_member: boolean | null
          place_of_birth: string | null
          relationship: string
          room_and_board_plan: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          beneficiary_birth_date?: string | null
          beneficiary_name?: string | null
          birth_date?: string | null
          civil_status?: string | null
          client_id?: string | null
          coverage_tier?: string
          created_at?: string
          ecard_status?: string
          effective_date?: string | null
          email?: string | null
          first_name?: string | null
          full_name: string
          gender?: string | null
          group_id: string
          id?: string
          join_date?: string | null
          landline_number?: string | null
          last_name?: string | null
          maximum_benefit_limit?: number | null
          middle_initial?: string | null
          mobile_number?: string | null
          nationality?: string | null
          notes?: string | null
          occupation_grade?: string | null
          philhealth_member?: boolean | null
          place_of_birth?: string | null
          relationship?: string
          room_and_board_plan?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          beneficiary_birth_date?: string | null
          beneficiary_name?: string | null
          birth_date?: string | null
          civil_status?: string | null
          client_id?: string | null
          coverage_tier?: string
          created_at?: string
          ecard_status?: string
          effective_date?: string | null
          email?: string | null
          first_name?: string | null
          full_name?: string
          gender?: string | null
          group_id?: string
          id?: string
          join_date?: string | null
          landline_number?: string | null
          last_name?: string | null
          maximum_benefit_limit?: number | null
          middle_initial?: string | null
          mobile_number?: string | null
          nationality?: string | null
          notes?: string | null
          occupation_grade?: string | null
          philhealth_member?: boolean | null
          place_of_birth?: string | null
          relationship?: string
          room_and_board_plan?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "group_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_settings: {
        Row: {
          created_at: string
          id: string
          portal_url: string | null
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          portal_url?: string | null
          provider: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          portal_url?: string | null
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          id: string
          status: string
          template_name: string
          updated_at: string
          workflow_step_id: string | null
          workflow_template_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          channel: string
          created_at?: string
          id?: string
          status?: string
          template_name: string
          updated_at?: string
          workflow_step_id?: string | null
          workflow_template_id?: string | null
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          id?: string
          status?: string
          template_name?: string
          updated_at?: string
          workflow_step_id?: string | null
          workflow_template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_templates_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_channels: {
        Row: {
          account_name: string
          account_number: string
          active: boolean
          channel_type: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          active?: boolean
          channel_type?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          active?: boolean
          channel_type?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number | null
          application_id: string | null
          client_id: string | null
          created_at: string
          currency: string | null
          id: string
          installment_count: number | null
          installment_number: number | null
          notes: string | null
          or_number: string | null
          or_received_date: string | null
          payment_date: string | null
          payment_method: string | null
          policy_id: string | null
          proof_document_id: string | null
          reference_no: string | null
          renewal_id: string | null
          sent_to_pacific_cross: boolean
          sent_to_pacific_cross_date: string | null
          status: string
          travel_request_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          application_id?: string | null
          client_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          installment_count?: number | null
          installment_number?: number | null
          notes?: string | null
          or_number?: string | null
          or_received_date?: string | null
          payment_date?: string | null
          payment_method?: string | null
          policy_id?: string | null
          proof_document_id?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          sent_to_pacific_cross?: boolean
          sent_to_pacific_cross_date?: string | null
          status?: string
          travel_request_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          application_id?: string | null
          client_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          installment_count?: number | null
          installment_number?: number | null
          notes?: string | null
          or_number?: string | null
          or_received_date?: string | null
          payment_date?: string | null
          payment_method?: string | null
          policy_id?: string | null
          proof_document_id?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          sent_to_pacific_cross?: boolean
          sent_to_pacific_cross_date?: string | null
          status?: string
          travel_request_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_proof_document_id_fkey"
            columns: ["proof_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_options: {
        Row: {
          coverage_currency: string | null
          coverage_description: string | null
          coverage_tier: string | null
          created_at: string
          deductible_range: string | null
          id: string
          limit_basis: string | null
          maximum_coverage: number | null
          plan_family: string | null
          plan_name: string
          product_version_id: string
          source_key: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coverage_currency?: string | null
          coverage_description?: string | null
          coverage_tier?: string | null
          created_at?: string
          deductible_range?: string | null
          id?: string
          limit_basis?: string | null
          maximum_coverage?: number | null
          plan_family?: string | null
          plan_name: string
          product_version_id: string
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          coverage_currency?: string | null
          coverage_description?: string | null
          coverage_tier?: string | null
          created_at?: string
          deductible_range?: string | null
          id?: string
          limit_basis?: string | null
          maximum_coverage?: number | null
          plan_family?: string | null
          plan_name?: string
          product_version_id?: string
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_options_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      policies: {
        Row: {
          assigned_user_id: string | null
          client_id: string
          created_at: string
          currency: string | null
          effective_date: string | null
          expiry_date: string | null
          first_layer_coverage_id: string | null
          id: string
          notes: string | null
          or_number: string | null
          pacific_cross_contact_id: string | null
          payment_mode: string | null
          plan_option_id: string | null
          policy_number: string | null
          premium_amount: number | null
          product_id: string | null
          product_version_id: string | null
          reference_no: string | null
          renewal_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          client_id: string
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          first_layer_coverage_id?: string | null
          id?: string
          notes?: string | null
          or_number?: string | null
          pacific_cross_contact_id?: string | null
          payment_mode?: string | null
          plan_option_id?: string | null
          policy_number?: string | null
          premium_amount?: number | null
          product_id?: string | null
          product_version_id?: string | null
          reference_no?: string | null
          renewal_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string | null
          client_id?: string
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          expiry_date?: string | null
          first_layer_coverage_id?: string | null
          id?: string
          notes?: string | null
          or_number?: string | null
          pacific_cross_contact_id?: string | null
          payment_mode?: string | null
          plan_option_id?: string | null
          policy_number?: string | null
          premium_amount?: number | null
          product_id?: string | null
          product_version_id?: string | null
          reference_no?: string | null
          renewal_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "policies_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_first_layer_coverage_id_fkey"
            columns: ["first_layer_coverage_id"]
            isOneToOne: false
            referencedRelation: "external_coverage"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_pacific_cross_contact_id_fkey"
            columns: ["pacific_cross_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policies_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_tables: {
        Row: {
          add_on_id: string | null
          age_band: string | null
          age_max: number | null
          age_min: number | null
          base_premium: number | null
          coverage_amount: number | null
          coverage_unit: number | null
          created_at: string
          currency: string | null
          effective_date: string | null
          id: string
          insured_type: string | null
          payment_mode: string | null
          plan_option_id: string | null
          product_version_id: string
          rate_basis: string
          source_confirmed_current_date: string | null
          source_document: string | null
          source_effective_date: string | null
          source_key: string | null
          source_notes: string | null
          source_page: string | null
          status: string
          travel_days_max: number | null
          trip_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          add_on_id?: string | null
          age_band?: string | null
          age_max?: number | null
          age_min?: number | null
          base_premium?: number | null
          coverage_amount?: number | null
          coverage_unit?: number | null
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          id?: string
          insured_type?: string | null
          payment_mode?: string | null
          plan_option_id?: string | null
          product_version_id: string
          rate_basis?: string
          source_confirmed_current_date?: string | null
          source_document?: string | null
          source_effective_date?: string | null
          source_key?: string | null
          source_notes?: string | null
          source_page?: string | null
          status?: string
          travel_days_max?: number | null
          trip_type?: string | null
          updated_at?: string
        }
        Update: {
          add_on_id?: string | null
          age_band?: string | null
          age_max?: number | null
          age_min?: number | null
          base_premium?: number | null
          coverage_amount?: number | null
          coverage_unit?: number | null
          created_at?: string
          currency?: string | null
          effective_date?: string | null
          id?: string
          insured_type?: string | null
          payment_mode?: string | null
          plan_option_id?: string | null
          product_version_id?: string
          rate_basis?: string
          source_confirmed_current_date?: string | null
          source_document?: string | null
          source_effective_date?: string | null
          source_key?: string | null
          source_notes?: string | null
          source_page?: string | null
          status?: string
          travel_days_max?: number | null
          trip_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_tables_add_on_id_fkey"
            columns: ["add_on_id"]
            isOneToOne: false
            referencedRelation: "add_ons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "premium_tables_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "premium_tables_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      product_versions: {
        Row: {
          created_at: string
          effective_date: string | null
          expiry_date: string | null
          id: string
          notes: string | null
          product_id: string
          source_confirmed_current_date: string | null
          source_document: string | null
          source_key: string | null
          status: string
          updated_at: string
          version_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          notes?: string | null
          product_id: string
          source_confirmed_current_date?: string | null
          source_document?: string | null
          source_key?: string | null
          status?: string
          updated_at?: string
          version_name: string
        }
        Update: {
          created_at?: string
          effective_date?: string | null
          expiry_date?: string | null
          id?: string
          notes?: string | null
          product_id?: string
          source_confirmed_current_date?: string | null
          source_document?: string | null
          source_key?: string | null
          status?: string
          updated_at?: string
          version_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_versions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          provider: string | null
          quote_only: boolean
          source_key: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          provider?: string | null
          quote_only?: boolean
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          provider?: string | null
          quote_only?: boolean
          source_key?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      reference_counters: {
        Row: {
          counter: number
          entity: string
          year: number
        }
        ComputedFields: never
        Insert: {
          counter?: number
          entity: string
          year: number
        }
        Update: {
          counter?: number
          entity?: string
          year?: number
        }
        Relationships: []
      }
      referrals: {
        Row: {
          converted_client_id: string | null
          created_at: string
          id: string
          notes: string | null
          referral_date: string | null
          referred_person_contact: string | null
          referred_person_name: string | null
          referring_client_id: string | null
          status: string
          thank_you_activity_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          converted_client_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          referral_date?: string | null
          referred_person_contact?: string | null
          referred_person_name?: string | null
          referring_client_id?: string | null
          status?: string
          thank_you_activity_id?: string | null
          updated_at?: string
        }
        Update: {
          converted_client_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          referral_date?: string | null
          referred_person_contact?: string | null
          referred_person_name?: string | null
          referring_client_id?: string | null
          status?: string
          thank_you_activity_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_converted_client_id_fkey"
            columns: ["converted_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referring_client_id_fkey"
            columns: ["referring_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_thank_you_activity_id_fkey"
            columns: ["thank_you_activity_id"]
            isOneToOne: false
            referencedRelation: "relationship_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      relationship_activities: {
        Row: {
          action_type: string | null
          activity_date: string | null
          assigned_user_id: string | null
          client_id: string
          cost: number | null
          created_at: string
          event_type_id: string | null
          id: string
          notes: string | null
          policy_id: string | null
          reference_no: string | null
          status: string
          updated_at: string
          vendor_contact_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type?: string | null
          activity_date?: string | null
          assigned_user_id?: string | null
          client_id: string
          cost?: number | null
          created_at?: string
          event_type_id?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          reference_no?: string | null
          status?: string
          updated_at?: string
          vendor_contact_id?: string | null
        }
        Update: {
          action_type?: string | null
          activity_date?: string | null
          assigned_user_id?: string | null
          client_id?: string
          cost?: number | null
          created_at?: string
          event_type_id?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          reference_no?: string | null
          status?: string
          updated_at?: string
          vendor_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "relationship_activities_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationship_activities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationship_activities_event_type_id_fkey"
            columns: ["event_type_id"]
            isOneToOne: false
            referencedRelation: "relationship_event_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationship_activities_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationship_activities_vendor_contact_id_fkey"
            columns: ["vendor_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      relationship_event_types: {
        Row: {
          created_at: string
          default_action: string | null
          default_timing: string | null
          description: string | null
          event_name: string
          id: string
          status: string
          trigger_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_action?: string | null
          default_timing?: string | null
          description?: string | null
          event_name: string
          id?: string
          status?: string
          trigger_type?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_action?: string | null
          default_timing?: string | null
          description?: string | null
          event_name?: string
          id?: string
          status?: string
          trigger_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      renewal_email_drafts: {
        Row: {
          body: string
          cc_recipients: string[]
          communication_id: string | null
          created_at: string
          dismissal_reason: string | null
          due_date: string
          edited_body: string | null
          edited_subject: string | null
          external_contact_id: string | null
          id: string
          merge_context: NonNullable<Json>
          outbound_message_id: string | null
          recipient_email: string | null
          renewal_id: string
          rule_id: string
          status: string
          subject: string
          task_id: string
          to_recipients: string[]
          updated_at: string
          gmail_outbound_renewal_due: boolean | null
        }
        ComputedFields: "gmail_outbound_renewal_due"
        Insert: {
          body: string
          cc_recipients?: string[]
          communication_id?: string | null
          created_at?: string
          dismissal_reason?: string | null
          due_date: string
          edited_body?: string | null
          edited_subject?: string | null
          external_contact_id?: string | null
          id?: string
          merge_context: NonNullable<Json>
          outbound_message_id?: string | null
          recipient_email?: string | null
          renewal_id: string
          rule_id: string
          status?: string
          subject: string
          task_id: string
          to_recipients?: string[]
          updated_at?: string
        }
        Update: {
          body?: string
          cc_recipients?: string[]
          communication_id?: string | null
          created_at?: string
          dismissal_reason?: string | null
          due_date?: string
          edited_body?: string | null
          edited_subject?: string | null
          external_contact_id?: string | null
          id?: string
          merge_context?: NonNullable<Json>
          outbound_message_id?: string | null
          recipient_email?: string | null
          renewal_id?: string
          rule_id?: string
          status?: string
          subject?: string
          task_id?: string
          to_recipients?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_email_drafts_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: true
            referencedRelation: "communications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_drafts_external_contact_id_fkey"
            columns: ["external_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_drafts_outbound_message_id_fkey"
            columns: ["outbound_message_id"]
            isOneToOne: true
            referencedRelation: "gmail_outbound_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_drafts_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_drafts_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "renewal_email_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_drafts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_email_rules: {
        Row: {
          active: boolean
          created_at: string
          date_basis: string
          external_contact_id: string | null
          id: string
          name: string
          offset_days: number
          recipient: string
          rule_key: string
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          date_basis: string
          external_contact_id?: string | null
          id?: string
          name: string
          offset_days: number
          recipient: string
          rule_key: string
          template_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          date_basis?: string
          external_contact_id?: string | null
          id?: string
          name?: string
          offset_days?: number
          recipient?: string
          rule_key?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_email_rules_external_contact_id_fkey"
            columns: ["external_contact_id"]
            isOneToOne: false
            referencedRelation: "external_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_email_rules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      renewals: {
        Row: {
          client_id: string
          created_at: string
          early_payment_flag: boolean
          grace_period_end_date: string | null
          id: string
          notes: string | null
          notice_received_date: string | null
          policy_expiry_date: string | null
          policy_id: string
          reference_no: string | null
          renewal_completed_date: string | null
          renewal_due_date: string | null
          renewal_notice_date: string | null
          renewal_payment_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          early_payment_flag?: boolean
          grace_period_end_date?: string | null
          id?: string
          notes?: string | null
          notice_received_date?: string | null
          policy_expiry_date?: string | null
          policy_id: string
          reference_no?: string | null
          renewal_completed_date?: string | null
          renewal_due_date?: string | null
          renewal_notice_date?: string | null
          renewal_payment_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          early_payment_flag?: boolean
          grace_period_end_date?: string | null
          id?: string
          notes?: string | null
          notice_received_date?: string | null
          policy_expiry_date?: string | null
          policy_id?: string
          reference_no?: string | null
          renewal_completed_date?: string | null
          renewal_due_date?: string | null
          renewal_notice_date?: string | null
          renewal_payment_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewals_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
        ]
      }
      required_document_items: {
        Row: {
          applies_to: string | null
          created_at: string
          document_name: string
          id: string
          is_required: boolean
          notes: string | null
          phase: string | null
          requirement_template_id: string
          sale_channel: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string | null
          created_at?: string
          document_name: string
          id?: string
          is_required?: boolean
          notes?: string | null
          phase?: string | null
          requirement_template_id: string
          sale_channel?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          applies_to?: string | null
          created_at?: string
          document_name?: string
          id?: string
          is_required?: boolean
          notes?: string | null
          phase?: string | null
          requirement_template_id?: string
          sale_channel?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "required_document_items_requirement_template_id_fkey"
            columns: ["requirement_template_id"]
            isOneToOne: false
            referencedRelation: "required_document_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      required_document_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          product_version_id: string | null
          status: string
          template_name: string
          updated_at: string
          workflow_template_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          product_version_id?: string | null
          status?: string
          template_name: string
          updated_at?: string
          workflow_template_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          product_version_id?: string | null
          status?: string
          template_name?: string
          updated_at?: string
          workflow_template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "required_document_templates_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "required_document_templates_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_attachment_sources: {
        Row: {
          created_at: string
          id: string
          message_id: string
          original_document_id: string
          part_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          original_document_id: string
          part_id: string
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          original_document_id?: string
          part_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_attachment_sources_message_id_part_id_fkey"
            columns: ["message_id", "part_id"]
            isOneToOne: true
            referencedRelation: "gmail_inbox_filings"
            referencedColumns: ["message_id", "part_id"]
          },
          {
            foreignKeyName: "requirement_attachment_sources_original_document_id_fkey"
            columns: ["original_document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_attachment_uploads: {
        Row: {
          actor_id: string
          client_id: string
          created_at: string
          expires_at: string
          file_name: string
          mime_type: string
          record_id: string
          requirement_id: string
          retired_at: string | null
          size: number
          storage_path: string
          target_kind: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          client_id: string
          created_at?: string
          expires_at?: string
          file_name: string
          mime_type: string
          record_id: string
          requirement_id: string
          retired_at?: string | null
          size: number
          storage_path: string
          target_kind: string
        }
        Update: {
          actor_id?: string
          client_id?: string
          created_at?: string
          expires_at?: string
          file_name?: string
          mime_type?: string
          record_id?: string
          requirement_id?: string
          retired_at?: string | null
          size?: number
          storage_path?: string
          target_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "requirement_attachment_uploads_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_uploads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      requirement_attachment_usages: {
        Row: {
          application_requirement_id: string | null
          attached_at: string
          attached_by: string
          claim_requirement_id: string | null
          document_id: string
          id: string
          source_id: string | null
          travel_requirement_id: string | null
          upload_path: string | null
        }
        ComputedFields: never
        Insert: {
          application_requirement_id?: string | null
          attached_at?: string
          attached_by: string
          claim_requirement_id?: string | null
          document_id: string
          id?: string
          source_id?: string | null
          travel_requirement_id?: string | null
          upload_path?: string | null
        }
        Update: {
          application_requirement_id?: string | null
          attached_at?: string
          attached_by?: string
          claim_requirement_id?: string | null
          document_id?: string
          id?: string
          source_id?: string | null
          travel_requirement_id?: string | null
          upload_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "requirement_attachment_usages_application_requirement_id_fkey"
            columns: ["application_requirement_id"]
            isOneToOne: false
            referencedRelation: "application_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_attached_by_fkey"
            columns: ["attached_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_claim_requirement_id_fkey"
            columns: ["claim_requirement_id"]
            isOneToOne: false
            referencedRelation: "claim_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "requirement_attachment_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_travel_requirement_id_fkey"
            columns: ["travel_requirement_id"]
            isOneToOne: false
            referencedRelation: "travel_request_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requirement_attachment_usages_upload_path_fkey"
            columns: ["upload_path"]
            isOneToOne: true
            referencedRelation: "requirement_attachment_uploads"
            referencedColumns: ["storage_path"]
          },
        ]
      }
      tasks: {
        Row: {
          application_id: string | null
          assigned_user_id: string | null
          claim_id: string | null
          client_id: string | null
          completed_date: string | null
          created_at: string
          due_date: string | null
          id: string
          notes: string | null
          policy_id: string | null
          priority: string | null
          reference_no: string | null
          renewal_id: string | null
          status: string
          task_type: string | null
          title: string
          travel_request_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          assigned_user_id?: string | null
          claim_id?: string | null
          client_id?: string | null
          completed_date?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          priority?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          status?: string
          task_type?: string | null
          title: string
          travel_request_id?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string | null
          assigned_user_id?: string | null
          claim_id?: string | null
          client_id?: string | null
          completed_date?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          priority?: string | null
          reference_no?: string | null
          renewal_id?: string | null
          status?: string
          task_type?: string | null
          title?: string
          travel_request_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_pack_reference_attachments: {
        Row: {
          client_level: boolean
          file_name_snapshot: string
          linked_at: string
          linked_by: string
          message_id: string
          part_id: string
          slot: string
          travel_request_id: string
        }
        ComputedFields: never
        Insert: {
          client_level: boolean
          file_name_snapshot: string
          linked_at?: string
          linked_by: string
          message_id: string
          part_id: string
          slot: string
          travel_request_id: string
        }
        Update: {
          client_level?: boolean
          file_name_snapshot?: string
          linked_at?: string
          linked_by?: string
          message_id?: string
          part_id?: string
          slot?: string
          travel_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "travel_pack_reference_attachments_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_pack_reference_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "gmail_inbox_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_pack_reference_attachments_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_request_requirements: {
        Row: {
          applies_to: string | null
          created_at: string
          document_name: string
          id: string
          is_required: boolean
          notes: string | null
          required_document_item_id: string | null
          sort_order: number
          status: string
          travel_request_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string | null
          created_at?: string
          document_name: string
          id?: string
          is_required?: boolean
          notes?: string | null
          required_document_item_id?: string | null
          sort_order?: number
          status?: string
          travel_request_id: string
          updated_at?: string
        }
        Update: {
          applies_to?: string | null
          created_at?: string
          document_name?: string
          id?: string
          is_required?: boolean
          notes?: string | null
          required_document_item_id?: string | null
          sort_order?: number
          status?: string
          travel_request_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "travel_request_requirements_required_document_item_id_fkey"
            columns: ["required_document_item_id"]
            isOneToOne: false
            referencedRelation: "required_document_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_request_requirements_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_requests: {
        Row: {
          applicant_is_traveler: boolean
          assigned_user_id: string | null
          carrier_form_age_band: string
          carrier_form_library_id: string | null
          carrier_form_match_status: string
          client_id: string
          created_at: string
          currency: string | null
          departure_date: string | null
          destination: string | null
          id: string
          itinerary: string | null
          notes: string | null
          payment_acknowledgement_logged_at: string | null
          payment_channel_id: string | null
          payment_destination: string | null
          payment_instruction_logged_at: string | null
          plan_option_id: string | null
          policy_number: string | null
          portal_payment_amount: number | null
          portal_payment_method: string | null
          portal_payment_reference: string | null
          portal_payment_status: string
          portal_processing_status: string
          product_version_id: string | null
          quoted_premium: number | null
          reference_no: string | null
          return_date: string | null
          status: string
          travel_purpose: string | null
          traveler_count: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_is_traveler?: boolean
          assigned_user_id?: string | null
          carrier_form_age_band?: string
          carrier_form_library_id?: string | null
          carrier_form_match_status?: string
          client_id: string
          created_at?: string
          currency?: string | null
          departure_date?: string | null
          destination?: string | null
          id?: string
          itinerary?: string | null
          notes?: string | null
          payment_acknowledgement_logged_at?: string | null
          payment_channel_id?: string | null
          payment_destination?: string | null
          payment_instruction_logged_at?: string | null
          plan_option_id?: string | null
          policy_number?: string | null
          portal_payment_amount?: number | null
          portal_payment_method?: string | null
          portal_payment_reference?: string | null
          portal_payment_status?: string
          portal_processing_status?: string
          product_version_id?: string | null
          quoted_premium?: number | null
          reference_no?: string | null
          return_date?: string | null
          status?: string
          travel_purpose?: string | null
          traveler_count?: number | null
          updated_at?: string
        }
        Update: {
          applicant_is_traveler?: boolean
          assigned_user_id?: string | null
          carrier_form_age_band?: string
          carrier_form_library_id?: string | null
          carrier_form_match_status?: string
          client_id?: string
          created_at?: string
          currency?: string | null
          departure_date?: string | null
          destination?: string | null
          id?: string
          itinerary?: string | null
          notes?: string | null
          payment_acknowledgement_logged_at?: string | null
          payment_channel_id?: string | null
          payment_destination?: string | null
          payment_instruction_logged_at?: string | null
          plan_option_id?: string | null
          policy_number?: string | null
          portal_payment_amount?: number | null
          portal_payment_method?: string | null
          portal_payment_reference?: string | null
          portal_payment_status?: string
          portal_processing_status?: string
          product_version_id?: string | null
          quoted_premium?: number | null
          reference_no?: string | null
          return_date?: string | null
          status?: string
          travel_purpose?: string | null
          traveler_count?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "travel_requests_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_requests_carrier_form_library_id_fkey"
            columns: ["carrier_form_library_id"]
            isOneToOne: false
            referencedRelation: "document_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_requests_payment_channel_id_fkey"
            columns: ["payment_channel_id"]
            isOneToOne: false
            referencedRelation: "payment_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_requests_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_requests_product_version_id_fkey"
            columns: ["product_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      travelers: {
        Row: {
          beneficiary_birthdate: string | null
          beneficiary_contact: string | null
          beneficiary_name: string | null
          beneficiary_relation: string | null
          contact_number: string | null
          created_at: string
          date_of_birth: string | null
          full_name: string
          gender: string | null
          id: string
          id_number: string | null
          id_type: string | null
          nationality: string | null
          plan_option_id: string | null
          sort_order: number
          travel_request_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          contact_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name: string
          gender?: string | null
          id?: string
          id_number?: string | null
          id_type?: string | null
          nationality?: string | null
          plan_option_id?: string | null
          sort_order?: number
          travel_request_id: string
          updated_at?: string
        }
        Update: {
          beneficiary_birthdate?: string | null
          beneficiary_contact?: string | null
          beneficiary_name?: string | null
          beneficiary_relation?: string | null
          contact_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          id_number?: string | null
          id_type?: string | null
          nationality?: string | null
          plan_option_id?: string | null
          sort_order?: number
          travel_request_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "travelers_plan_option_id_fkey"
            columns: ["plan_option_id"]
            isOneToOne: false
            referencedRelation: "plan_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travelers_travel_request_id_fkey"
            columns: ["travel_request_id"]
            isOneToOne: false
            referencedRelation: "travel_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          activated_at: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          invited_at: string | null
          invited_by: string | null
          last_login_at: string | null
          reference_no: string | null
          role: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          invited_at?: string | null
          invited_by?: string | null
          last_login_at?: string | null
          reference_no?: string | null
          role?: string
          status?: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          last_login_at?: string | null
          reference_no?: string | null
          role?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_instances: {
        Row: {
          application_id: string | null
          assigned_user_id: string | null
          claim_id: string | null
          client_id: string | null
          completed_date: string | null
          created_at: string
          current_status: string | null
          current_step_id: string | null
          id: string
          notes: string | null
          policy_id: string | null
          renewal_id: string | null
          start_date: string | null
          updated_at: string
          workflow_template_id: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          assigned_user_id?: string | null
          claim_id?: string | null
          client_id?: string | null
          completed_date?: string | null
          created_at?: string
          current_status?: string | null
          current_step_id?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          renewal_id?: string | null
          start_date?: string | null
          updated_at?: string
          workflow_template_id: string
        }
        Update: {
          application_id?: string | null
          assigned_user_id?: string | null
          claim_id?: string | null
          client_id?: string | null
          completed_date?: string | null
          created_at?: string
          current_status?: string | null
          current_step_id?: string | null
          id?: string
          notes?: string | null
          policy_id?: string | null
          renewal_id?: string | null
          start_date?: string | null
          updated_at?: string
          workflow_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_instances_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_current_step_id_fkey"
            columns: ["current_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_renewal_id_fkey"
            columns: ["renewal_id"]
            isOneToOne: false
            referencedRelation: "renewals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_instances_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          created_at: string
          default_assigned_role: string | null
          default_due_days: number | null
          description: string | null
          id: string
          required_document_rule: string | null
          status: string
          step_name: string
          step_order: number
          updated_at: string
          workflow_template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_assigned_role?: string | null
          default_due_days?: number | null
          description?: string | null
          id?: string
          required_document_rule?: string | null
          status?: string
          step_name: string
          step_order?: number
          updated_at?: string
          workflow_template_id: string
        }
        Update: {
          created_at?: string
          default_assigned_role?: string | null
          default_due_days?: number | null
          description?: string | null
          id?: string
          required_document_rule?: string | null
          status?: string
          step_name?: string
          step_order?: number
          updated_at?: string
          workflow_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          product_category: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          product_category?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          product_category?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      carrier_catalog_control_totals: {
        Row: {
          add_on_count: number | null
          currency_count: number | null
          discount_count: number | null
          plan_count: number | null
          product_name: string | null
          published_rate_sums_by_currency: Json | null
          rate_count: number | null
          version_name: string | null
          version_source_key: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      add_application_medical_questionnaire: {
        Args: {
          p_actor_id: string
          p_application_id: string
          p_subject_key: string
        }
        Returns: {
          application_type: string
          assigned_user_id: string | null
          beneficiary_birthdate: string | null
          beneficiary_contact: string | null
          beneficiary_name: string | null
          beneficiary_relation: string | null
          client_id: string
          coverage_type: string | null
          created_at: string
          date_started: string | null
          date_submitted: string | null
          desired_start_date: string | null
          estimated_premium: number | null
          height_inches: number | null
          id: string
          medical_class: string | null
          medical_notes: string | null
          medical_review_cleared_at: string | null
          medical_review_cleared_by: string | null
          notes: string | null
          pacific_cross_contact_id: string | null
          payment_proof_sent_date: string | null
          payment_received_date: string | null
          plan_option_id: string | null
          policy_id: string | null
          policy_issued_date: string | null
          pre_existing_status: string | null
          preferred_payment_mode: string | null
          product_version_id: string | null
          proposal_received_date: string | null
          proposal_sent_date: string | null
          reference_no: string | null
          remote_sale: boolean
          smoker_status: string | null
          status: string
          updated_at: string
          weight_lbs: number | null
          wizard_state: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      application_medical_original_exists: {
        Args: { p_requirement_id: string }
        Returns: boolean
      }
      application_medical_review_evidence_valid: {
        Args: { p_application_id: string }
        Returns: boolean
      }
      application_medical_review_problem: {
        Args: { p_application_id: string }
        Returns: string
      }
      application_medical_review_subjects: {
        Args: { p_application_id: string }
        Returns: {
          subject: string
        }[]
      }
      application_requirement_is_medical: {
        Args: { p_name: string; p_section: string }
        Returns: boolean
      }
      apply_gmail_outbound_email_effects: {
        Args: { p_id: string }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_document_library_asset: {
        Args: { p_asset_id: string }
        Returns: {
          age_band: string
          approval_status: string
          created_at: string
          distribution_notes: string | null
          document_name: string
          document_type: string | null
          effective_date: string | null
          expiry_date: string | null
          file_path: string | null
          file_size_bytes: number | null
          id: string
          mime_type: string | null
          notes: string | null
          original_file_name: string | null
          preview_path: string | null
          product_version_id: string | null
          status: string
          updated_at: string
          uploaded_by: string | null
          variant: string | null
          version_label: string
        }
        SetofOptions: {
          from: "*"
          to: "document_library"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      begin_requirement_attachment_upload: {
        Args: { p_actor_id: string; p_target: Json; p_upload: Json }
        Returns: undefined
      }
      claim_gmail_inbox_sync: {
        Args: { p_lease_token: string }
        Returns: {
          enabled_at: string
          enabled_by: string
          google_subject: string
          history_id: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          lease_history_id: string | null
          lease_notification_version: number | null
          lease_page_token: string | null
          lease_recovery_history_id: string | null
          lease_token: string | null
          lease_until: string | null
          notification_version: number
          oauth_client_id: string
          page_token: string | null
          pending: boolean
          recovery_history_id: string | null
          watch_expires_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_inbox_sync"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_gmail_outbound_email: {
        Args: { p_actor_id: string; p_id: string }
        Returns: Json
      }
      clear_application_medical_review: {
        Args: {
          p_actor_id: string
          p_application_id: string
          p_expected_updated_at: string
          p_medical_class: string
          p_questionnaire_requirements: Json
        }
        Returns: {
          application_type: string
          assigned_user_id: string | null
          beneficiary_birthdate: string | null
          beneficiary_contact: string | null
          beneficiary_name: string | null
          beneficiary_relation: string | null
          client_id: string
          coverage_type: string | null
          created_at: string
          date_started: string | null
          date_submitted: string | null
          desired_start_date: string | null
          estimated_premium: number | null
          height_inches: number | null
          id: string
          medical_class: string | null
          medical_notes: string | null
          medical_review_cleared_at: string | null
          medical_review_cleared_by: string | null
          notes: string | null
          pacific_cross_contact_id: string | null
          payment_proof_sent_date: string | null
          payment_received_date: string | null
          plan_option_id: string | null
          policy_id: string | null
          policy_issued_date: string | null
          pre_existing_status: string | null
          preferred_payment_mode: string | null
          product_version_id: string | null
          proposal_received_date: string | null
          proposal_sent_date: string | null
          reference_no: string | null
          remote_sale: boolean
          smoker_status: string | null
          status: string
          updated_at: string
          weight_lbs: number | null
          wizard_state: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      commit_gmail_inbox_sync: { Args: { p_input: Json }; Returns: undefined }
      complete_renewal: {
        Args: {
          p_actor_id: string
          p_expected_updated_at: string
          p_new_expiry_date: string
          p_renewal_id: string
        }
        Returns: string
      }
      consume_gmail_oauth_attempt: {
        Args: {
          p_actor_id: string
          p_browser_binding_hash: string
          p_state_hash: string
        }
        Returns: {
          baseline_revision: number
          browser_binding_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          initiating_actor_id: string
          nonce_hash: string
          oauth_client_id: string
          redirect_uri: string
          state_hash: string
          verifier_ciphertext: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_oauth_attempts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      correct_gmail_inbox_message: {
        Args: { p_actor_id: string; p_input: Json }
        Returns: string
      }
      delete_document_safely: {
        Args: { p_actor_id: string; p_document_id: string }
        Returns: Json
      }
      delete_proposal_pdf: {
        Args: { p_actor_id: string; p_client_id: string; p_document_id: string }
        Returns: Json
      }
      detach_requirement_attachment: {
        Args: { p_actor_id: string; p_document_id: string; p_target: Json }
        Returns: Json
      }
      email_mailbox_valid: { Args: { p_address: string }; Returns: boolean }
      email_recipients_valid: {
        Args: { p_allow_empty?: boolean; p_cc: string[]; p_to: string[] }
        Returns: boolean
      }
      enable_gmail_inbox: {
        Args: { p_actor_id: string; p_input: Json }
        Returns: {
          enabled_at: string
          enabled_by: string
          google_subject: string
          history_id: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          lease_history_id: string | null
          lease_notification_version: number | null
          lease_page_token: string | null
          lease_recovery_history_id: string | null
          lease_token: string | null
          lease_until: string | null
          notification_version: number
          oauth_client_id: string
          page_token: string | null
          pending: boolean
          recovery_history_id: string | null
          watch_expires_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_inbox_sync"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      enqueue_gmail_inbox_notification: {
        Args: { p_input: Json }
        Returns: undefined
      }
      ensure_travel_collection: {
        Args: { p_travel_request_id: string }
        Returns: string
      }
      fail_prepared_gmail_outbound_email: {
        Args: { p_actor_id: string; p_error_code: string; p_id: string }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      file_commission_voucher: {
        Args: {
          p_actor_id: string
          p_commission_id: string
          p_expected_document_id: string
          p_file_name: string
          p_storage_path: string
          p_voucher_reference: string
        }
        Returns: string
      }
      file_gmail_inbox_attachment: { Args: { p_input: Json }; Returns: string }
      finish_gmail_outbound_email: {
        Args: { p_dispatch_token: string; p_id: string; p_result: Json }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_gmail_inbox_revision: {
        Args: { p_actor_id: string }
        Returns: string
      }
      get_gmail_inbox_thread_target: {
        Args: { p_gmail_thread_id: string; p_google_subject: string }
        Returns: {
          client_id: string
          id: string
          kind: string
          label: string
          participants: string[]
          status: string
        }[]
      }
      get_gmail_outbound_email: {
        Args: { p_actor_id: string; p_id: string }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_requirement_attachment_original: {
        Args: { p_actor_id: string; p_message_id: string; p_part_id: string }
        Returns: string
      }
      gmail_inbox_actor_can_read: {
        Args: { p_actor_id: string; p_client_id: string }
        Returns: boolean
      }
      gmail_inbox_correction_document_target: {
        Args: { p_document_id: string }
        Returns: Json
      }
      gmail_inbox_correction_documents: {
        Args: { p_message_id: string }
        Returns: {
          application_id: string | null
          application_requirement_id: string | null
          claim_id: string | null
          claim_requirement_id: string | null
          client_id: string | null
          commission_id: string | null
          created_at: string
          document_type: string | null
          file_path: string | null
          id: string
          name: string
          notes: string | null
          policy_id: string | null
          reference_no: string | null
          renewal_id: string | null
          source_library_document_id: string | null
          status: string
          travel_request_id: string | null
          travel_requirement_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
          version: number
          visibility: string
        }[]
        SetofOptions: {
          from: "*"
          to: "documents"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      gmail_inbox_correction_file_blockers: {
        Args: { p_message_id: string; p_path: string }
        Returns: string[]
      }
      gmail_inbox_correction_outbound: {
        Args: { p_message_id: string }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      gmail_inbox_correction_record_state: {
        Args: { p_id: string; p_kind: string }
        Returns: Json
      }
      gmail_inbox_correction_requirements: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_id: string
          kind: string
          label: string
          record_id: string
          requirement_id: string
          state: Json
          status: string
        }[]
      }
      gmail_inbox_correction_snapshot: {
        Args: { p_kind: string; p_message_id: string; p_target_id: string }
        Returns: Json
      }
      gmail_inbox_correction_usage_blockers: {
        Args: { p_message_id: string; p_usage_id: string }
        Returns: string[]
      }
      gmail_inbox_correction_usages: {
        Args: { p_message_id: string }
        Returns: {
          client_id: string
          document_id: string
          has_other_evidence: boolean
          id: string
          kind: string
          label: string
          part_id: string
          record_id: string
          requirement_id: string
          status: string
        }[]
      }
      gmail_inbox_record_status: {
        Args: { p_id: string; p_kind: string }
        Returns: string
      }
      gmail_inbox_record_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_id: string
          id: string
          kind: string
          label: string
          participants: string[]
        }[]
      }
      gmail_outbound_actor_can_send: {
        Args: { p_actor_id: string }
        Returns: boolean
      }
      gmail_outbound_connection_ok: {
        Args: { p_google_subject: string; p_oauth_client_id: string }
        Returns: boolean
      }
      gmail_outbound_lock_source: {
        Args: { p_origin: Json }
        Returns: undefined
      }
      gmail_outbound_renewal_due: {
        Args: {
          p_draft: Omit<
            Database["public"]["Tables"]["renewal_email_drafts"]["Row"],
            Database["public"]["Tables"]["renewal_email_drafts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      gmail_outbound_required_to: {
        Args: {
          p_external_contact_id: string
          p_legacy_primary?: string
          p_origin: Json
        }
        Returns: string
      }
      gmail_outbound_source_key: {
        Args: { p_origin: Json; p_recipient: string }
        Returns: string
      }
      gmail_outbound_source_problem: {
        Args: {
          p_actor_id: string
          p_attachments: Json
          p_client_id: string
          p_external_contact_id: string
          p_origin: Json
          p_outbound_id: string
          p_phase: string
          p_recipient: string
          p_target_id: string
          p_target_kind: string
        }
        Returns: string
      }
      invalidate_application_medical_review: {
        Args: { p_application_id: string }
        Returns: undefined
      }
      lapse_renewal: {
        Args: {
          p_actor_id: string
          p_expected_updated_at: string
          p_renewal_id: string
        }
        Returns: string
      }
      link_gmail_inbox_message: {
        Args: {
          p_actor_id: string
          p_kind: string
          p_message_id: string
          p_target_id: string
        }
        Returns: string
      }
      list_agency_outbound_email: {
        Args: {
          p_actor_id: string
          p_from?: string
          p_offset?: number
          p_query?: string
          p_status?: string
          p_to?: string
        }
        Returns: {
          accepted_at: string
          actor_name: string
          attachment_count: number
          cc_recipients: string[]
          client_id: string
          client_name: string
          client_reference: string
          created_at: string
          effective_state: string
          effects_pending: boolean
          id: string
          occurred_at: string
          origin_type: string
          subject: string
          target_id: string
          target_kind: string
          thread_mismatch: boolean
          to_recipients: string[]
        }[]
      }
      list_gmail_inbox_messages: {
        Args: { p_actor_id: string; p_message_id?: string; p_offset?: number }
        Returns: {
          attachments: NonNullable<Json>
          authentication_results: string | null
          body_text: string
          body_truncated: boolean
          cc_addresses: string[]
          client_id: string | null
          communication_id: string | null
          created_at: string
          filed_parts: NonNullable<Json>
          from_address: string
          from_name: string
          gmail_message_id: string
          gmail_thread_id: string
          google_subject: string
          id: string
          in_reply_to: string | null
          is_auto_reply: boolean
          linked_at: string | null
          linked_by: string | null
          message_references: string[]
          received_at: string
          rfc_message_id: string | null
          subject: string
          target_id: string | null
          target_kind: string | null
          to_addresses: string[]
          unread: boolean | null
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_inbox_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_gmail_inbox_targets: {
        Args: { p_actor_id: string }
        Returns: {
          client_id: string
          id: string
          kind: string
          label: string
          participants: string[]
          status: string
        }[]
      }
      list_gmail_inbox_unread_unknown: {
        Args: { p_limit: number }
        Returns: string[]
      }
      list_gmail_outbound_email: {
        Args: {
          p_actor_id: string
          p_client_id: string
          p_reply_to_message_id?: string
        }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_requirement_email_attachments: {
        Args: {
          p_actor_id: string
          p_offset?: number
          p_scope: Json
          p_search?: string
        }
        Returns: Json
      }
      list_travel_reference_attachments: {
        Args: { p_actor_id: string; p_travel_request_id: string }
        Returns: Json
      }
      list_travel_reference_candidates: {
        Args: {
          p_actor_id: string
          p_offset?: number
          p_search?: string
          p_travel_request_id: string
        }
        Returns: Json
      }
      lock_gmail_inbox_target: {
        Args: { p_client_id: string; p_kind: string; p_target_id: string }
        Returns: boolean
      }
      mark_gmail_inbox_message_read: {
        Args: { p_actor_id: string; p_message_id: string }
        Returns: string
      }
      next_reference: { Args: { prefix: string }; Returns: string }
      prepare_gmail_outbound_email: {
        Args: { p_actor_id: string; p_input: Json }
        Returns: {
          acceptance_metadata: NonNullable<Json>
          accepted_at: string | null
          actor_id: string
          attachments: NonNullable<Json>
          body: string
          cc_recipients: string[]
          client_id: string
          communication_id: string
          created_at: string
          dispatch_started_at: string | null
          dispatch_token: string | null
          effects_applied_at: string | null
          error_code: string | null
          external_contact_id: string | null
          generation: number
          gmail_message_id: string | null
          gmail_thread_id: string | null
          google_subject: string
          id: string
          in_reply_to: string | null
          message_references: string[]
          oauth_client_id: string
          origin: NonNullable<Json>
          payload_hash: string
          prepared_by: string
          provider_http_status: number | null
          recipient_email: string
          repeat_of: string | null
          reply_to_message_id: string | null
          requested_thread_id: string | null
          rfc_message_id: string
          sender_email: string
          source_key: string
          state: string
          subject: string
          target_id: string
          target_kind: string
          template_name: string | null
          to_recipients: string[]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "gmail_outbound_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      preview_gmail_inbox_correction: {
        Args: {
          p_actor_id: string
          p_kind: string
          p_message_id: string
          p_target_id: string
        }
        Returns: Json
      }
      preview_gmail_inbox_correction_core: {
        Args: {
          p_actor_id: string
          p_kind: string
          p_message_id: string
          p_target_id: string
        }
        Returns: Json
      }
      queue_due_renewal_emails: {
        Args: { p_renewal_id?: string }
        Returns: {
          draft_id: string
          outcome: string
          renewal_id: string
          rule_key: string
          task_id: string
        }[]
      }
      receive_requirement_attachment: {
        Args: { p_actor_id: string; p_source: Json; p_target: Json }
        Returns: Json
      }
      record_gmail_connection_check: {
        Args: {
          p_actor_id: string
          p_error_code?: string
          p_expected_revision: number
          p_status: string
        }
        Returns: boolean
      }
      register_proposal_receipt: { Args: { p_input: Json }; Returns: string }
      release_gmail_inbox_sync: {
        Args: { p_error_code?: string; p_lease_token: string }
        Returns: undefined
      }
      renewal_draft_send_in_flight: {
        Args: { p_outbound_id: string }
        Returns: boolean
      }
      renewal_email_due_date: {
        Args: { p_renewal_id: string; p_rule_id: string }
        Returns: string
      }
      replace_proposal_pdf: {
        Args: {
          p_actor_id: string
          p_client_id: string
          p_name: string
          p_storage_path: string
        }
        Returns: string
      }
      requirement_attachment_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_id: string
          kind: string
          label: string
          record_id: string
          requirement_id: string
          status: string
        }[]
      }
      resolve_requirement_attachment_scope: {
        Args: { p_actor_id: string; p_scope: Json }
        Returns: Json
      }
      save_gmail_connection: {
        Args: {
          p_actor_id: string
          p_connection: Json
          p_expected_revision: number
        }
        Returns: boolean
      }
      set_travel_reference_attachment: {
        Args: { p_actor_id: string; p_input: Json }
        Returns: Json
      }
      sync_policy_renewal: {
        Args: { p_policy_id: string }
        Returns: {
          outcome: string
          renewal_id: string
        }[]
      }
      sync_policy_renewals: {
        Args: Record<PropertyKey, never>
        Returns: {
          outcome: string
          policy_id: string
          renewal_id: string
        }[]
      }
      transition_commission: {
        Args: { p_actor_id: string; p_commission_id: string; p_step: string }
        Returns: string
      }
      travel_reference_source_eligible: {
        Args: {
          p_message: Omit<
            Database["public"]["Tables"]["gmail_inbox_messages"]["Row"],
            Database["public"]["Tables"]["gmail_inbox_messages"]["ComputedFields"]
          >
          p_travel: Omit<
            Database["public"]["Tables"]["travel_requests"]["Row"],
            Database["public"]["Tables"]["travel_requests"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      unlink_travel_reference_attachment: {
        Args: {
          p_actor_id: string
          p_slot: string
          p_travel_request_id: string
        }
        Returns: Json
      }
      update_gmail_inbox_watch: {
        Args: { p_expires_at: string; p_google_subject: string }
        Returns: undefined
      }
      update_renewal_email_draft: {
        Args: {
          p_actor_id: string
          p_body?: string
          p_cc_recipients?: string[]
          p_draft_id: string
          p_expected_updated_at: string
          p_operation: string
          p_subject?: string
          p_to_recipients?: string[]
        }
        Returns: {
          body: string
          cc_recipients: string[]
          communication_id: string | null
          created_at: string
          dismissal_reason: string | null
          due_date: string
          edited_body: string | null
          edited_subject: string | null
          external_contact_id: string | null
          id: string
          merge_context: NonNullable<Json>
          outbound_message_id: string | null
          recipient_email: string | null
          renewal_id: string
          rule_id: string
          status: string
          subject: string
          task_id: string
          to_recipients: string[]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "renewal_email_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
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
