
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "appointment_events": {
                  Row: {
                    "actor_id": string | null,"appointment_id": string,"at": string,"clinic_id": string,"from_status": Database["public"]['Enums']["appointment_status"] | null,"id": number,"to_status": Database["public"]['Enums']["appointment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"appointment_id": string,"at"?: string,"clinic_id": string,"from_status"?: Database["public"]['Enums']["appointment_status"] | null,"id"?: never,"to_status": Database["public"]['Enums']["appointment_status"]
                  }
                  Update: {
                    "actor_id"?: string | null,"appointment_id"?: string,"at"?: string,"clinic_id"?: string,"from_status"?: Database["public"]['Enums']["appointment_status"] | null,"id"?: never,"to_status"?: Database["public"]['Enums']["appointment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_events_appointment_id_clinic_id_fkey"
      columns: ["appointment_id","clinic_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "block_end_at": string,"branch_id": string,"clinic_id": string,"confirmed_at": string | null,"created_at": string,"delay_min": number,"doctor_id": string,"end_at": string,"fee_paise": number,"hold_expires_at": string | null,"id": string,"mode": Database["public"]['Enums']["schedule_mode"],"patient_id": string,"queue_session_id": string | null,"rescheduled_from": string | null,"seat": number | null,"service_id": string,"source": Database["public"]['Enums']["appointment_source"],"start_at": string,"status": Database["public"]['Enums']["appointment_status"],"token_no": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "block_end_at": string,"branch_id": string,"clinic_id": string,"confirmed_at"?: string | null,"created_at"?: string,"delay_min"?: number,"doctor_id": string,"end_at": string,"fee_paise": number,"hold_expires_at"?: string | null,"id"?: string,"mode": Database["public"]['Enums']["schedule_mode"],"patient_id": string,"queue_session_id"?: string | null,"rescheduled_from"?: string | null,"seat"?: number | null,"service_id": string,"source": Database["public"]['Enums']["appointment_source"],"start_at": string,"status": Database["public"]['Enums']["appointment_status"],"token_no"?: number | null
                  }
                  Update: {
                    "block_end_at"?: string,"branch_id"?: string,"clinic_id"?: string,"confirmed_at"?: string | null,"created_at"?: string,"delay_min"?: number,"doctor_id"?: string,"end_at"?: string,"fee_paise"?: number,"hold_expires_at"?: string | null,"id"?: string,"mode"?: Database["public"]['Enums']["schedule_mode"],"patient_id"?: string,"queue_session_id"?: string | null,"rescheduled_from"?: string | null,"seat"?: number | null,"service_id"?: string,"source"?: Database["public"]['Enums']["appointment_source"],"start_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"],"token_no"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_branch_id_clinic_id_fkey"
      columns: ["branch_id","clinic_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "appointments_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "appointments_patient_id_clinic_id_fkey"
      columns: ["patient_id","clinic_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "appointments_queue_session_id_clinic_id_fkey"
      columns: ["queue_session_id","clinic_id"]
isOneToOne: false
      referencedRelation: "queue_sessions"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "appointments_rescheduled_from_fkey"
      columns: ["rescheduled_from"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_service_id_clinic_id_fkey"
      columns: ["service_id","clinic_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"clinic_id": string | null,"diff": Json | null,"entity": string,"entity_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"clinic_id"?: string | null,"diff"?: Json | null,"entity": string,"entity_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"clinic_id"?: string | null,"diff"?: Json | null,"entity"?: string,"entity_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "active": boolean,"address": string,"clinic_id": string,"id": string,"map_url": string,"name": string,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string,"clinic_id": string,"id"?: string,"map_url"?: string,"name": string,"phone"?: string
                  }
                  Update: {
                    "active"?: boolean,"address"?: string,"clinic_id"?: string,"id"?: string,"map_url"?: string,"name"?: string,"phone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"broadcasts": {
                  Row: {
                    "body": string,"clinic_id": string,"created_at": string,"created_by": string,"id": string,"recipients": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"clinic_id": string,"created_at"?: string,"created_by": string,"id"?: string,"recipients"?: number
                  }
                  Update: {
                    "body"?: string,"clinic_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"recipients"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "broadcasts_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"clinics": {
                  Row: {
                    "cancel_cutoff_min": number,"created_at": string,"hold_minutes": number,"id": string,"last_receipt_no": number,"name": string,"pay_mode": string,"privacy_contact": string,"remind_24h": boolean,"remind_2h": boolean,"slug": string,"status": Database["public"]['Enums']["clinic_status"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_cutoff_min"?: number,"created_at"?: string,"hold_minutes"?: number,"id"?: string,"last_receipt_no"?: number,"name": string,"pay_mode"?: string,"privacy_contact"?: string,"remind_24h"?: boolean,"remind_2h"?: boolean,"slug": string,"status"?: Database["public"]['Enums']["clinic_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "cancel_cutoff_min"?: number,"created_at"?: string,"hold_minutes"?: number,"id"?: string,"last_receipt_no"?: number,"name"?: string,"pay_mode"?: string,"privacy_contact"?: string,"remind_24h"?: boolean,"remind_2h"?: boolean,"slug"?: string,"status"?: Database["public"]['Enums']["clinic_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"consents": {
                  Row: {
                    "at": string,"clinic_id": string,"contact_id": string,"evidence": string,"granted": boolean,"id": number,"notice_version": string,"patient_id": string | null,"purpose": Database["public"]['Enums']["consent_purpose"],"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"clinic_id": string,"contact_id": string,"evidence": string,"granted": boolean,"id"?: never,"notice_version": string,"patient_id"?: string | null,"purpose": Database["public"]['Enums']["consent_purpose"],"source": string
                  }
                  Update: {
                    "at"?: string,"clinic_id"?: string,"contact_id"?: string,"evidence"?: string,"granted"?: boolean,"id"?: never,"notice_version"?: string,"patient_id"?: string | null,"purpose"?: Database["public"]['Enums']["consent_purpose"],"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_contact_id_clinic_id_fkey"
      columns: ["contact_id","clinic_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "consents_patient_id_clinic_id_fkey"
      columns: ["patient_id","clinic_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "clinic_id": string,"created_at": string,"id": string,"language": string,"opted_out_at": string | null,"phone": string | null,"wa_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"id"?: string,"language"?: string,"opted_out_at"?: string | null,"phone"?: string | null,"wa_user_id"?: string | null
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"id"?: string,"language"?: string,"opted_out_at"?: string | null,"phone"?: string | null,"wa_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "clinic_id": string,"contact_id": string,"id": string,"last_inbound_at": string | null,"mode": string,"state": NonNullable<Json>,"unread": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"contact_id": string,"id"?: string,"last_inbound_at"?: string | null,"mode"?: string,"state"?: NonNullable<Json>,"unread"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "clinic_id"?: string,"contact_id"?: string,"id"?: string,"last_inbound_at"?: string | null,"mode"?: string,"state"?: NonNullable<Json>,"unread"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_contact_id_clinic_id_fkey"
      columns: ["contact_id","clinic_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"data_requests": {
                  Row: {
                    "clinic_id": string,"contact_id": string,"created_at": string,"created_by": string,"due_at": string,"handled_at": string | null,"handled_by": string | null,"id": string,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"contact_id": string,"created_at"?: string,"created_by": string,"due_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"status"?: string,"type": string
                  }
                  Update: {
                    "clinic_id"?: string,"contact_id"?: string,"created_at"?: string,"created_by"?: string,"due_at"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_requests_contact_id_clinic_id_fkey"
      columns: ["contact_id","clinic_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"doctor_branches": {
                  Row: {
                    "branch_id": string,"clinic_id": string,"doctor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"clinic_id": string,"doctor_id": string
                  }
                  Update: {
                    "branch_id"?: string,"clinic_id"?: string,"doctor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctor_branches_branch_id_clinic_id_fkey"
      columns: ["branch_id","clinic_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "doctor_branches_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"doctor_services": {
                  Row: {
                    "clinic_id": string,"doctor_id": string,"fee_paise": number | null,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"doctor_id": string,"fee_paise"?: number | null,"service_id": string
                  }
                  Update: {
                    "clinic_id"?: string,"doctor_id"?: string,"fee_paise"?: number | null,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctor_services_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "doctor_services_service_id_clinic_id_fkey"
      columns: ["service_id","clinic_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"doctors": {
                  Row: {
                    "active": boolean,"clinic_id": string,"display_name": string,"id": string,"speciality": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"clinic_id": string,"display_name": string,"id"?: string,"speciality"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"clinic_id"?: string,"display_name"?: string,"id"?: string,"speciality"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "doctors_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "doctors_clinic_id_user_id_fkey"
      columns: ["clinic_id","user_id"]
isOneToOne: true
      referencedRelation: "memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"follow_ups": {
                  Row: {
                    "clinic_id": string,"created_at": string,"created_by": string,"doctor_id": string,"due_on": string,"id": string,"patient_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"created_by": string,"doctor_id": string,"due_on": string,"id"?: string,"patient_id": string,"status"?: string
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"created_by"?: string,"doctor_id"?: string,"due_on"?: string,"id"?: string,"patient_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follow_ups_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "follow_ups_patient_id_clinic_id_fkey"
      columns: ["patient_id","clinic_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount_paise": number,"clinic_id": string,"created_at": string,"due_on": string,"id": string,"number": number,"paid_at": string | null,"period_end": string,"period_start": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"clinic_id": string,"created_at"?: string,"due_on": string,"id"?: string,"number"?: never,"paid_at"?: string | null,"period_end": string,"period_start": string,"status"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"clinic_id"?: string,"created_at"?: string,"due_on"?: string,"id"?: string,"number"?: never,"paid_at"?: string | null,"period_end"?: string,"period_start"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "active": boolean,"branch_ids": (string)[] | null,"can_export": boolean,"can_refund": boolean,"clinic_id": string,"created_at": string,"id": string,"role": Database["public"]['Enums']["member_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"branch_ids"?: (string)[] | null,"can_export"?: boolean,"can_refund"?: boolean,"clinic_id": string,"created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["member_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"branch_ids"?: (string)[] | null,"can_export"?: boolean,"can_refund"?: boolean,"clinic_id"?: string,"created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["member_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "appointment_id": string | null,"attempts": number,"body": string,"broadcast_id": string | null,"business_initiated": boolean,"clinic_id": string,"conversation_id": string,"created_at": string,"dedupe_key": string | null,"direction": string,"error_code": string | null,"handled_at": string | null,"id": number,"kind": string | null,"locked_until": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"send_before": string | null,"status": Database["public"]['Enums']["message_status"],"wa_message_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"attempts"?: number,"body"?: string,"broadcast_id"?: string | null,"business_initiated"?: boolean,"clinic_id": string,"conversation_id": string,"created_at"?: string,"dedupe_key"?: string | null,"direction": string,"error_code"?: string | null,"handled_at"?: string | null,"id"?: never,"kind"?: string | null,"locked_until"?: string | null,"next_attempt_at"?: string,"payload": NonNullable<Json>,"send_before"?: string | null,"status": Database["public"]['Enums']["message_status"],"wa_message_id"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"attempts"?: number,"body"?: string,"broadcast_id"?: string | null,"business_initiated"?: boolean,"clinic_id"?: string,"conversation_id"?: string,"created_at"?: string,"dedupe_key"?: string | null,"direction"?: string,"error_code"?: string | null,"handled_at"?: string | null,"id"?: never,"kind"?: string | null,"locked_until"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"send_before"?: string | null,"status"?: Database["public"]['Enums']["message_status"],"wa_message_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_broadcast_id_fkey"
      columns: ["broadcast_id"]
isOneToOne: false
      referencedRelation: "broadcasts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_conversation_id_clinic_id_fkey"
      columns: ["conversation_id","clinic_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"notices": {
                  Row: {
                    "appointment_id": string | null,"attempts": number,"broadcast_id": string | null,"clinic_id": string,"contact_id": string,"created_at": string,"dedupe_key": string,"done_at": string | null,"follow_up_id": string | null,"handled_at": string | null,"id": number,"kind": string,"locked_until": string,"payment_id": string | null,"problem": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"attempts"?: number,"broadcast_id"?: string | null,"clinic_id": string,"contact_id": string,"created_at"?: string,"dedupe_key": string,"done_at"?: string | null,"follow_up_id"?: string | null,"handled_at"?: string | null,"id"?: never,"kind": string,"locked_until"?: string,"payment_id"?: string | null,"problem"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"attempts"?: number,"broadcast_id"?: string | null,"clinic_id"?: string,"contact_id"?: string,"created_at"?: string,"dedupe_key"?: string,"done_at"?: string | null,"follow_up_id"?: string | null,"handled_at"?: string | null,"id"?: never,"kind"?: string,"locked_until"?: string,"payment_id"?: string | null,"problem"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notices_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notices_broadcast_id_fkey"
      columns: ["broadcast_id"]
isOneToOne: false
      referencedRelation: "broadcasts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notices_contact_id_clinic_id_fkey"
      columns: ["contact_id","clinic_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "notices_follow_up_id_fkey"
      columns: ["follow_up_id"]
isOneToOne: false
      referencedRelation: "follow_ups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notices_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"patients": {
                  Row: {
                    "birth_year": number | null,"clinic_id": string,"contact_id": string,"created_at": string,"id": string,"is_minor": boolean,"merged_into": string | null,"name": string,"relation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_year"?: number | null,"clinic_id": string,"contact_id": string,"created_at"?: string,"id"?: string,"is_minor"?: boolean,"merged_into"?: string | null,"name": string,"relation"?: string
                  }
                  Update: {
                    "birth_year"?: number | null,"clinic_id"?: string,"contact_id"?: string,"created_at"?: string,"id"?: string,"is_minor"?: boolean,"merged_into"?: string | null,"name"?: string,"relation"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_contact_id_clinic_id_fkey"
      columns: ["contact_id","clinic_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "patients_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"appointment_id": string,"attempts": number,"attention": string | null,"chat": boolean,"clinic_id": string,"created_at": string,"created_by": string | null,"id": string,"link_closed": boolean,"link_url": string | null,"locked_until": string,"method": string,"paid_at": string | null,"razorpay_link_id": string | null,"razorpay_payment_id": string | null,"receipt_no": number | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"appointment_id": string,"attempts"?: number,"attention"?: string | null,"chat"?: boolean,"clinic_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"link_closed"?: boolean,"link_url"?: string | null,"locked_until"?: string,"method": string,"paid_at"?: string | null,"razorpay_link_id"?: string | null,"razorpay_payment_id"?: string | null,"receipt_no"?: number | null,"status"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"appointment_id"?: string,"attempts"?: number,"attention"?: string | null,"chat"?: boolean,"clinic_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"link_closed"?: boolean,"link_url"?: string | null,"locked_until"?: string,"method"?: string,"paid_at"?: string | null,"razorpay_link_id"?: string | null,"razorpay_payment_id"?: string | null,"receipt_no"?: number | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_appointment_id_clinic_id_fkey"
      columns: ["appointment_id","clinic_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string,"period": string,"price_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name": string,"period": string,"price_paise": number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"period"?: string,"price_paise"?: number
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id": string,"name"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"queue_sessions": {
                  Row: {
                    "branch_id": string,"clinic_id": string,"delay_min": number,"doctor_id": string,"ends_at": string,"id": string,"last_token": number,"max_tokens": number,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"clinic_id": string,"delay_min"?: number,"doctor_id": string,"ends_at": string,"id"?: string,"last_token"?: number,"max_tokens": number,"starts_at": string
                  }
                  Update: {
                    "branch_id"?: string,"clinic_id"?: string,"delay_min"?: number,"doctor_id"?: string,"ends_at"?: string,"id"?: string,"last_token"?: number,"max_tokens"?: number,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "queue_sessions_branch_id_clinic_id_fkey"
      columns: ["branch_id","clinic_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "queue_sessions_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"razorpay_accounts": {
                  Row: {
                    "clinic_id": string,"connected_at": string,"key_id": string,"mode": string,"public_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"connected_at"?: string,"key_id": string,"mode": string,"public_id"?: string
                  }
                  Update: {
                    "clinic_id"?: string,"connected_at"?: string,"key_id"?: string,"mode"?: string,"public_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "razorpay_accounts_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: true
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"razorpay_secrets": {
                  Row: {
                    "ciphertext": string,"clinic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ciphertext": string,"clinic_id": string
                  }
                  Update: {
                    "ciphertext"?: string,"clinic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "razorpay_secrets_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: true
      referencedRelation: "razorpay_accounts"
      referencedColumns: ["clinic_id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_paise": number,"attempts": number,"clinic_id": string,"created_at": string,"id": string,"locked_until": string,"payment_id": string,"razorpay_refund_id": string | null,"requested_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"attempts"?: number,"clinic_id": string,"created_at"?: string,"id"?: string,"locked_until"?: string,"payment_id": string,"razorpay_refund_id"?: string | null,"requested_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"attempts"?: number,"clinic_id"?: string,"created_at"?: string,"id"?: string,"locked_until"?: string,"payment_id"?: string,"razorpay_refund_id"?: string | null,"requested_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_payment_id_clinic_id_fkey"
      columns: ["payment_id","clinic_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"schedules": {
                  Row: {
                    "branch_id": string,"buffer_min": number,"capacity": number,"clinic_id": string,"doctor_id": string,"end_time": string,"id": string,"max_tokens": number | null,"mode": Database["public"]['Enums']["schedule_mode"],"slot_min": number | null,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"buffer_min"?: number,"capacity"?: number,"clinic_id": string,"doctor_id": string,"end_time": string,"id"?: string,"max_tokens"?: number | null,"mode"?: Database["public"]['Enums']["schedule_mode"],"slot_min"?: number | null,"start_time": string,"weekday": number
                  }
                  Update: {
                    "branch_id"?: string,"buffer_min"?: number,"capacity"?: number,"clinic_id"?: string,"doctor_id"?: string,"end_time"?: string,"id"?: string,"max_tokens"?: number | null,"mode"?: Database["public"]['Enums']["schedule_mode"],"slot_min"?: number | null,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedules_branch_id_clinic_id_fkey"
      columns: ["branch_id","clinic_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "schedules_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"clinic_id": string,"fee_paise": number,"id": string,"name_en": string,"name_hi": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"clinic_id": string,"fee_paise"?: number,"id"?: string,"name_en": string,"name_hi"?: string
                  }
                  Update: {
                    "active"?: boolean,"clinic_id"?: string,"fee_paise"?: number,"id"?: string,"name_en"?: string,"name_hi"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "clinic_id": string,"plan_id": string,"started_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"plan_id": string,"started_on"?: string
                  }
                  Update: {
                    "clinic_id"?: string,"plan_id"?: string,"started_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: true
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"templates": {
                  Row: {
                    "category": string,"clinic_id": string,"language": string,"name": string,"rejection_reason": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"clinic_id": string,"language": string,"name": string,"rejection_reason"?: string,"status"?: string
                  }
                  Update: {
                    "category"?: string,"clinic_id"?: string,"language"?: string,"name"?: string,"rejection_reason"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "templates_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "branch_id": string | null,"clinic_id": string,"doctor_id": string | null,"ends_at": string,"id": string,"note": string,"reason": Database["public"]['Enums']["time_off_reason"],"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"clinic_id": string,"doctor_id"?: string | null,"ends_at": string,"id"?: string,"note"?: string,"reason": Database["public"]['Enums']["time_off_reason"],"starts_at": string
                  }
                  Update: {
                    "branch_id"?: string | null,"clinic_id"?: string,"doctor_id"?: string | null,"ends_at"?: string,"id"?: string,"note"?: string,"reason"?: Database["public"]['Enums']["time_off_reason"],"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_branch_id_clinic_id_fkey"
      columns: ["branch_id","clinic_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","clinic_id"]
    },{
      foreignKeyName: "time_off_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_off_doctor_id_clinic_id_fkey"
      columns: ["doctor_id","clinic_id"]
isOneToOne: false
      referencedRelation: "doctors"
      referencedColumns: ["id","clinic_id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "attempts": number,"clinic_id": string | null,"error": string | null,"event_key": string,"id": number,"locked_until": string,"payload": NonNullable<Json>,"processed_at": string | null,"provider": string,"received_at": string,"sender": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"clinic_id"?: string | null,"error"?: string | null,"event_key": string,"id"?: never,"locked_until"?: string,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"sender"?: string
                  }
                  Update: {
                    "attempts"?: number,"clinic_id"?: string | null,"error"?: string | null,"event_key"?: string,"id"?: never,"locked_until"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"sender"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_events_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_accounts": {
                  Row: {
                    "clinic_id": string,"connected_at": string,"display_phone": string,"flow_id": string | null,"phone_number_id": string,"status": string,"status_note": string,"waba_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"connected_at"?: string,"display_phone"?: string,"flow_id"?: string | null,"phone_number_id": string,"status"?: string,"status_note"?: string,"waba_id": string
                  }
                  Update: {
                    "clinic_id"?: string,"connected_at"?: string,"display_phone"?: string,"flow_id"?: string | null,"phone_number_id"?: string,"status"?: string,"status_note"?: string,"waba_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_accounts_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: true
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_secrets": {
                  Row: {
                    "clinic_id": string,"token_ciphertext": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"token_ciphertext": string
                  }
                  Update: {
                    "clinic_id"?: string,"token_ciphertext"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_secrets_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: true
      referencedRelation: "whatsapp_accounts"
      referencedColumns: ["clinic_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_data_request":
{ Args: { "p_contact": string,"p_type": string }; Returns: undefined
                           },
"add_membership":
{ Args: { "p_actor": string,"p_clinic": string,"p_role": Database["public"]['Enums']["member_role"],"p_user": string }; Returns: string
                           },
"apply_payment":
{ Args: { "p_amount": number,"p_clinic": string,"p_payment": string,"p_rzp_payment": string }; Returns: undefined
                           },
"apply_refund":
{ Args: { "p_amount": number,"p_clinic": string,"p_rzp_payment": string,"p_rzp_refund": string,"p_status": string }; Returns: undefined
                           },
"authorize_export":
{ Args: { "p_clinic": string }; Returns: undefined
                           },
"authorize_password_link":
{ Args: { "p_actor": string,"p_clinic": string,"p_user": string }; Returns: boolean
                           },
"available_slots":
{ Args: { "p_branch": string,"p_date": string,"p_doctor": string }; Returns: {
              "end_at": string,"free": number,"mode": Database["public"]['Enums']["schedule_mode"],"start_at": string
            }[]
                           },
"broadcast_audience":
{ Args: { "p_clinic": string }; Returns: number
                           },
"cancel_by_patient":
{ Args: { "p_appointment": string,"p_contact": string }; Returns: undefined
                           },
"cancel_follow_up":
{ Args: { "p_id": string }; Returns: undefined
                           },
"check_request":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"claim_events":
{ Args: { "p_limit": number }; Returns: {
              "attempts": number,
"clinic_id": string | null,
"error": string | null,
"event_key": string,
"id": number,
"locked_until": string,
"payload": NonNullable<Json>,
"processed_at": string | null,
"provider": string,
"received_at": string,
"sender": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "webhook_events"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_messages":
{ Args: { "p_limit": number }; Returns: {
              "appointment_id": string | null,
"attempts": number,
"body": string,
"broadcast_id": string | null,
"business_initiated": boolean,
"clinic_id": string,
"conversation_id": string,
"created_at": string,
"dedupe_key": string | null,
"direction": string,
"error_code": string | null,
"handled_at": string | null,
"id": number,
"kind": string | null,
"locked_until": string | null,
"next_attempt_at": string,
"payload": NonNullable<Json>,
"send_before": string | null,
"status": Database["public"]['Enums']["message_status"],
"wa_message_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "messages"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_notices":
{ Args: { "p_limit": number }; Returns: {
              "appointment_id": string | null,
"attempts": number,
"broadcast_id": string | null,
"clinic_id": string,
"contact_id": string,
"created_at": string,
"dedupe_key": string,
"done_at": string | null,
"follow_up_id": string | null,
"handled_at": string | null,
"id": number,
"kind": string,
"locked_until": string,
"payment_id": string | null,
"problem": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "notices"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_payment_work":
{ Args: { "p_limit": number }; Returns: {
              "amount_paise": number,
"appointment_id": string,
"attempts": number,
"attention": string | null,
"chat": boolean,
"clinic_id": string,
"created_at": string,
"created_by": string | null,
"id": string,
"link_closed": boolean,
"link_url": string | null,
"locked_until": string,
"method": string,
"paid_at": string | null,
"razorpay_link_id": string | null,
"razorpay_payment_id": string | null,
"receipt_no": number | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_refunds":
{ Args: { "p_limit": number }; Returns: {
              "amount_paise": number,
"attempts": number,
"clinic_id": string,
"created_at": string,
"id": string,
"locked_until": string,
"payment_id": string,
"razorpay_refund_id": string | null,
"requested_by": string | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "refunds"
        isOneToOne: false
        isSetofReturn: true
      } },
"clinic_report":
{ Args: { "p_branch"?: string,"p_clinic": string,"p_doctor"?: string,"p_from": string,"p_to": string }; Returns: {
              "label": string,"section": string,"value": number
            }[]
                           },
"close_data_request":
{ Args: { "p_id": string,"p_status": string }; Returns: undefined
                           },
"close_invoice":
{ Args: { "p_id": string,"p_status": string }; Returns: undefined
                           },
"confirm_appointment":
{ Args: { "p_id": string }; Returns: undefined
                           },
"create_booking":
{ Args: { "p_branch": string,"p_doctor": string,"p_hold"?: boolean,"p_patient": string,"p_service": string,"p_source": Database["public"]['Enums']["appointment_source"],"p_start": string }; Returns: string
                           },
"create_clinic":
{ Args: { "p_name": string,"p_slug": string }; Returns: string
                           },
"create_invoice":
{ Args: { "p_amount": number,"p_clinic": string,"p_due": string,"p_end": string,"p_start": string }; Returns: undefined
                           },
"erase_contact":
{ Args: { "p_id": string }; Returns: undefined
                           },
"export_contact_data":
{ Args: { "p_id": string }; Returns: Json
                           },
"finish_event":
{ Args: { "p_conversation": string,"p_event": number,"p_mode": string,"p_replies": Json,"p_state": Json }; Returns: undefined
                           },
"hand_back":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"log_admin_sign_in":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_handled":
{ Args: { "p_message"?: number,"p_notice"?: number }; Returns: undefined
                           },
"mark_read":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"merge_patients":
{ Args: { "p_drop": string,"p_keep": string }; Returns: undefined
                           },
"platform_clinics":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"last_activity": string,"name": string,"overdue": number,"plan": string,"status": string
            }[]
                           },
"platform_connection":
{ Args: { "p_clinic": string }; Returns: Json
                           },
"platform_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"platform_usage":
{ Args: { "p_month": string }; Returns: {
              "category": string,"clinic_id": string,"clinic_name": string,"messages": number
            }[]
                           },
"public_clinic":
{ Args: { "p_slug": string }; Returns: {
              "address": string,"name": string,"phone": string,"privacy_contact": string
            }[]
                           },
"queue_health":
{ Args: Record<PropertyKey, never>; Returns: {
              "failed": number,"oldest_seconds": number,"problem_accounts": number,"sent": number
            }[]
                           },
"queue_paylink":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"queue_reminders":
{ Args: { "p_now"?: string }; Returns: undefined
                           },
"record_consent":
{ Args: { "p_granted": boolean,"p_patient": string,"p_purpose": Database["public"]['Enums']["consent_purpose"] }; Returns: undefined
                           },
"record_desk_payment":
{ Args: { "p_amount": number,"p_appointment": string,"p_method": string }; Returns: string
                           },
"request_payment_link":
{ Args: { "p_appointment": string }; Returns: string
                           },
"request_refund":
{ Args: { "p_amount": number,"p_payment": string }; Returns: string
                           },
"reschedule_appointment":
{ Args: { "p_branch": string,"p_doctor": string,"p_id": string,"p_start": string }; Returns: string
                           },
"resolve_payment":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"resume_sending":
{ Args: { "p_clinic": string }; Returns: undefined
                           },
"retry_message":
{ Args: { "p_message": number }; Returns: undefined
                           },
"save_notification_settings":
{ Args: { "p_cancel_cutoff_min": number,"p_clinic": string,"p_remind_24h": boolean,"p_remind_2h": boolean }; Returns: undefined
                           },
"save_patient":
{ Args: { "p_birth_year"?: number,"p_clinic": string,"p_guardian"?: boolean,"p_is_minor"?: boolean,"p_name": string,"p_patient"?: string,"p_phone": string,"p_relation"?: string }; Returns: string
                           },
"save_pay_mode":
{ Args: { "p_clinic": string,"p_mode": string }; Returns: undefined
                           },
"save_plan":
{ Args: { "p_name": string,"p_period": string,"p_price": number }; Returns: undefined
                           },
"save_razorpay_keys":
{ Args: { "p_actor": string,"p_ciphertext": string,"p_clinic": string,"p_key_id": string,"p_mode": string }; Returns: undefined
                           },
"schedule_follow_up":
{ Args: { "p_doctor": string,"p_due": string,"p_patient": string }; Returns: string
                           },
"send_broadcast":
{ Args: { "p_body": string,"p_clinic": string }; Returns: number
                           },
"send_details":
{ Args: { "p_appointment": string }; Returns: undefined
                           },
"send_reply":
{ Args: { "p_body": string,"p_conversation": string }; Returns: undefined
                           },
"set_appointment_status":
{ Args: { "p_id": string,"p_status": Database["public"]['Enums']["appointment_status"] }; Returns: undefined
                           },
"set_clinic_status":
{ Args: { "p_clinic": string,"p_status": Database["public"]['Enums']["clinic_status"] }; Returns: undefined
                           },
"set_delay":
{ Args: { "p_branch": string,"p_doctor": string,"p_minutes": number }; Returns: undefined
                           },
"set_member_branches":
{ Args: { "p_branches": (string)[],"p_membership": string }; Returns: undefined
                           },
"set_privacy_contact":
{ Args: { "p_clinic": string,"p_contact": string }; Returns: undefined
                           },
"set_subscription":
{ Args: { "p_clinic": string,"p_plan": string }; Returns: undefined
                           },
"start_payment":
{ Args: { "p_appointment": string,"p_contact": string }; Returns: {
              "amount_paise": number,
"appointment_id": string,
"attempts": number,
"attention": string | null,
"chat": boolean,
"clinic_id": string,
"created_at": string,
"created_by": string | null,
"id": string,
"link_closed": boolean,
"link_url": string | null,
"locked_until": string,
"method": string,
"paid_at": string | null,
"razorpay_link_id": string | null,
"razorpay_payment_id": string | null,
"receipt_no": number | null,
"status": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"take_over":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"undo_appointment_status":
{ Args: { "p_id": string }; Returns: undefined
                           },
"update_membership":
{ Args: { "p_active": boolean,"p_can_export": boolean,"p_can_refund": boolean,"p_membership": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: undefined
                           }
          }
          Enums: {
            "appointment_source": "whatsapp"|"walk_in"|"phone","appointment_status": "held"|"booked"|"checked_in"|"with_doctor"|"completed"|"cancelled"|"no_show"|"expired"|"rescheduled","clinic_status": "active"|"suspended","consent_purpose": "utility"|"marketing"|"guardian","member_role": "owner"|"receptionist"|"doctor","message_status": "received"|"queued"|"sending"|"sent"|"delivered"|"read"|"failed"|"unknown"|"cancelled","schedule_mode": "slot"|"token","time_off_reason": "leave"|"holiday"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "appointment_source": ["whatsapp", "walk_in", "phone"],"appointment_status": ["held", "booked", "checked_in", "with_doctor", "completed", "cancelled", "no_show", "expired", "rescheduled"],"clinic_status": ["active", "suspended"],"consent_purpose": ["utility", "marketing", "guardian"],"member_role": ["owner", "receptionist", "doctor"],"message_status": ["received", "queued", "sending", "sent", "delivered", "read", "failed", "unknown", "cancelled"],"schedule_mode": ["slot", "token"],"time_off_reason": ["leave", "holiday"]
          }
        }
} as const
