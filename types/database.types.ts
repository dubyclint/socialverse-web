export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      pages: {
        Row: {
          id: string
          name: string
          handle: string
          category: string | null
          bio: string | null
          avatar_url: string | null
          is_verified: boolean
          verified_type: string | null
          cover_url: string | null
          website: string | null
          contact_email: string | null
          contact_phone: string | null
          location: string | null
          founded_year: number | null
          created_by_user_id: string
          followers_count: number
          posts_count: number
          show_owner: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          handle: string
          category?: string | null
          bio?: string | null
          avatar_url?: string | null
          is_verified?: boolean
          verified_type?: string | null
          cover_url?: string | null
          website?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          location?: string | null
          founded_year?: number | null
          created_by_user_id: string
          followers_count?: number
          posts_count?: number
          show_owner?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          handle?: string
          category?: string | null
          bio?: string | null
          avatar_url?: string | null
          is_verified?: boolean
          verified_type?: string | null
          cover_url?: string | null
          website?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          location?: string | null
          founded_year?: number | null
          created_by_user_id?: string
          followers_count?: number
          posts_count?: number
          show_owner?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      page_admins: {
        Row: {
          id: string
          page_id: string
          user_id: string
          role: Database['public']['Enums']['page_role']
          created_at: string
        }
        Insert: {
          id?: string
          page_id: string
          user_id: string
          role: Database['public']['Enums']['page_role']
          created_at?: string
        }
        Update: {
          id?: string
          page_id?: string
          user_id?: string
          role?: Database['public']['Enums']['page_role']
          created_at?: string
        }
        Relationships: []
      }
      page_follows: {
        Row: {
          page_id: string
          user_id: string
          created_at: string
        }
        Insert: {
          page_id: string
          user_id: string
          created_at?: string
        }
        Update: {
          page_id?: string
          user_id?: string
          created_at?: string
        }
        Relationships: []
      }
      ad_interactions: {
        Row: {
          campaign_id: string
          cost_incurred: number
          created_at: string
          id: string
          interaction_type: string
          ip_address: string | null
          user_agent: string | null
          viewer_id: string | null
        }
        Insert: {
          campaign_id: string
          cost_incurred?: number
          created_at?: string
          id?: string
          interaction_type: string
          ip_address?: string | null
          user_agent?: string | null
          viewer_id?: string | null
        }
        Update: {
          campaign_id?: string
          cost_incurred?: number
          created_at?: string
          id?: string
          interaction_type?: string
          ip_address?: string | null
          user_agent?: string | null
          viewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_interactions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ads_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_actions: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: Json
          id: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      ads_campaigns: {
        Row: {
          ad_creative_url: string
          advertiser_id: string
          bid_per_unit: number
          billing_model: Database["public"]["Enums"]["ad_billing_type_mode"]
          created_at: string
          ends_at: string
          id: string
          remaining_budget: number
          starts_at: string
          status: Database["public"]["Enums"]["ad_campaign_lifecycle_status"]
          target_destination_url: string
          targeting_demographics: Json
          title: string
          total_budget: number
          updated_at: string
        }
        Insert: {
          ad_creative_url: string
          advertiser_id: string
          bid_per_unit: number
          billing_model?: Database["public"]["Enums"]["ad_billing_type_mode"]
          created_at?: string
          ends_at: string
          id?: string
          remaining_budget: number
          starts_at: string
          status?: Database["public"]["Enums"]["ad_campaign_lifecycle_status"]
          target_destination_url: string
          targeting_demographics?: Json
          title: string
          total_budget: number
          updated_at?: string
        }
        Update: {
          ad_creative_url?: string
          advertiser_id?: string
          bid_per_unit?: number
          billing_model?: Database["public"]["Enums"]["ad_billing_type_mode"]
          created_at?: string
          ends_at?: string
          id?: string
          remaining_budget?: number
          starts_at?: string
          status?: Database["public"]["Enums"]["ad_campaign_lifecycle_status"]
          target_destination_url?: string
          targeting_demographics?: Json
          title?: string
          total_budget?: number
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          id: number
          ip_address: string
          timestamp: string
          user_agent: string
          user_id: string
        }
        Insert: {
          action: string
          id?: number
          ip_address: string
          timestamp: string
          user_agent: string
          user_id: string
        }
        Update: {
          action?: string
          id?: number
          ip_address?: string
          timestamp?: string
          user_agent?: string
          user_id?: string
        }
        Relationships: []
      }
      badge_requests: {
        Row: {
          created_at: string
          evidence: Json
          id: string
          reason: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          evidence?: Json
          id?: string
          reason?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          evidence?: Json
          id?: string
          reason?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      balance_adjustments: {
        Row: {
          action: string
          admin_id: string | null
          amount: number
          created_at: string
          id: string
          reason: string | null
          user_id: string
        }
        Insert: {
          action?: string
          admin_id?: string | null
          amount: number
          created_at?: string
          id?: string
          reason?: string | null
          user_id: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          amount?: number
          created_at?: string
          id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      call_sessions: {
        Row: {
          call_mode: Database["public"]["Enums"]["call_type_mode"]
          created_at: string
          ended_at: string | null
          host_id: string
          id: string
          recipient_id: string
          room_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["call_lifecycle_status"]
          updated_at: string
        }
        Insert: {
          call_mode?: Database["public"]["Enums"]["call_type_mode"]
          created_at?: string
          ended_at?: string | null
          host_id: string
          id?: string
          recipient_id: string
          room_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["call_lifecycle_status"]
          updated_at?: string
        }
        Update: {
          call_mode?: Database["public"]["Enums"]["call_type_mode"]
          created_at?: string
          ended_at?: string | null
          host_id?: string
          id?: string
          recipient_id?: string
          room_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["call_lifecycle_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_sessions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_sessions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      call_signaling_payloads: {
        Row: {
          call_id: string
          created_at: string
          id: string
          payload_type: string
          sdp_or_candidate_data: Json
          sender_id: string
        }
        Insert: {
          call_id: string
          created_at?: string
          id?: string
          payload_type: string
          sdp_or_candidate_data: Json
          sender_id: string
        }
        Update: {
          call_id?: string
          created_at?: string
          id?: string
          payload_type?: string
          sdp_or_candidate_data?: Json
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_signaling_payloads_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "call_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji_code: string
          id: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji_code: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji_code?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_views: {
        Row: { message_id: string, user_id: string, viewed_at: string }
        Insert: { message_id: string, user_id: string, viewed_at?: string }
        Update: { message_id?: string, user_id?: string, viewed_at?: string }
        Relationships: []
      }
      chat_messages: {
        Row: {
          attachment_urls: string[]
          created_at: string
          deleted_at: string | null
          deleted_for_everyone: boolean
          edited_at: string | null
          expires_at: string | null
          is_view_once: boolean
          view_once_burn_at: string | null
          view_once_burned_at: string | null
          viewed_at: string | null
          id: string
          message_text: string | null
          message_type: string
          metadata: Json
          reply_to_id: string | null
          room_id: string
          sender_id: string
        }
        Insert: {
          attachment_urls?: string[]
          created_at?: string
          deleted_at?: string | null
          deleted_for_everyone?: boolean
          edited_at?: string | null
          expires_at?: string | null
          is_view_once?: boolean
          view_once_burn_at?: string | null
          view_once_burned_at?: string | null
          viewed_at?: string | null
          id?: string
          message_text?: string | null
          message_type?: string
          metadata?: Json
          reply_to_id?: string | null
          room_id: string
          sender_id: string
        }
        Update: {
          attachment_urls?: string[]
          created_at?: string
          deleted_at?: string | null
          deleted_for_everyone?: boolean
          edited_at?: string | null
          expires_at?: string | null
          is_view_once?: boolean
          view_once_burn_at?: string | null
          view_once_burned_at?: string | null
          viewed_at?: string | null
          id?: string
          message_text?: string | null
          message_type?: string
          metadata?: Json
          reply_to_id?: string | null
          room_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_reply_to_fk"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_read_receipts: {
        Row: {
          id: string
          last_read_message_id: string
          read_at: string
          room_id: string
          user_id: string
        }
        Insert: {
          id?: string
          last_read_message_id: string
          read_at?: string
          room_id: string
          user_id: string
        }
        Update: {
          id?: string
          last_read_message_id?: string
          read_at?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_read_receipts_last_read_message_id_fkey"
            columns: ["last_read_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_read_receipts_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_read_receipts_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_members: {
        Row: {
          id: string
          is_archived: boolean
          is_pinned: boolean
          joined_at: string
          last_delivered_at: string | null
          last_read_at: string | null
          member_role: string
          muted_until: string | null
          room_id: string
          user_id: string
        }
        Insert: {
          id?: string
          is_archived?: boolean
          is_pinned?: boolean
          joined_at?: string
          last_delivered_at?: string | null
          last_read_at?: string | null
          member_role?: string
          muted_until?: string | null
          room_id: string
          user_id: string
        }
        Update: {
          id?: string
          is_archived?: boolean
          is_pinned?: boolean
          joined_at?: string
          last_delivered_at?: string | null
          last_read_at?: string | null
          member_role?: string
          muted_until?: string | null
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          created_at: string
          created_by: string | null
          disappearing_seconds: number | null
          page_id: string | null
          page_visitor_id: string | null
          id: string
          is_group_chat: boolean
          last_message_at: string | null
          room_avatar: string | null
          room_name: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          disappearing_seconds?: number | null
          page_id?: string | null
          page_visitor_id?: string | null
          id?: string
          is_group_chat?: boolean
          last_message_at?: string | null
          room_avatar?: string | null
          room_name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          disappearing_seconds?: number | null
          page_id?: string | null
          page_visitor_id?: string | null
          id?: string
          is_group_chat?: boolean
          last_message_at?: string | null
          room_avatar?: string | null
          room_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_sessions: {
        Row: {
          agent_id: string | null
          ended_at: string | null
          escalated_to: string | null
          messages: Json
          session_id: string
          started_at: string
          status: string
          topic: string | null
          user_id: string
        }
        Insert: {
          agent_id?: string | null
          ended_at?: string | null
          escalated_to?: string | null
          messages?: Json
          session_id: string
          started_at?: string
          status?: string
          topic?: string | null
          user_id: string
        }
        Update: {
          agent_id?: string | null
          ended_at?: string | null
          escalated_to?: string | null
          messages?: Json
          session_id?: string
          started_at?: string
          status?: string
          topic?: string | null
          user_id?: string
        }
        Relationships: []
      }
      chat_typing_status: {
        Row: {
          is_typing: boolean
          room_id: string
          started_typing_at: string
          user_id: string
        }
        Insert: {
          is_typing?: boolean
          room_id: string
          started_typing_at?: string
          user_id: string
        }
        Update: {
          is_typing?: boolean
          room_id?: string
          started_typing_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_typing_status_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_typing_status_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          content: string
          created_at: string
          id: string
          parent_id: string | null
          post_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      country_tiers: {
        Row: {
          country_code: string
          tier: number
          updated_at: string
        }
        Insert: {
          country_code: string
          tier: number
          updated_at?: string
        }
        Update: {
          country_code?: string
          tier?: number
          updated_at?: string
        }
        Relationships: []
      }
      deposits: {
        Row: {
          created_at: string
          credited_pewgift: number
          external_ref: string | null
          fee_pewgift: number
          gross_pewgift: number
          id: string
          idempotency_key: string
          metadata: Json
          platform_rate_pct: number
          provider_code: string | null
          rate_used: number
          route: Database["public"]["Enums"]["deposit_route"]
          settled_at: string | null
          source_amount: number
          source_currency: string
          status: Database["public"]["Enums"]["deposit_state"]
          user_id: string
        }
        Insert: {
          created_at?: string
          credited_pewgift?: number
          external_ref?: string | null
          fee_pewgift?: number
          gross_pewgift?: number
          id?: string
          idempotency_key: string
          metadata?: Json
          platform_rate_pct?: number
          provider_code?: string | null
          rate_used: number
          route: Database["public"]["Enums"]["deposit_route"]
          settled_at?: string | null
          source_amount: number
          source_currency: string
          status?: Database["public"]["Enums"]["deposit_state"]
          user_id: string
        }
        Update: {
          created_at?: string
          credited_pewgift?: number
          external_ref?: string | null
          fee_pewgift?: number
          gross_pewgift?: number
          id?: string
          idempotency_key?: string
          metadata?: Json
          platform_rate_pct?: number
          provider_code?: string | null
          rate_used?: number
          route?: Database["public"]["Enums"]["deposit_route"]
          settled_at?: string | null
          source_amount?: number
          source_currency?: string
          status?: Database["public"]["Enums"]["deposit_state"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposits_provider_code_fkey"
            columns: ["provider_code"]
            isOneToOne: false
            referencedRelation: "payment_providers"
            referencedColumns: ["code"]
          },
        ]
      }
      escrow_agreements: {
        Row: {
          arbitrator_id: string | null
          client_id: string
          created_at: string
          description: string | null
          id: string
          provider_id: string
          status: Database["public"]["Enums"]["escrow_contract_state"]
          title: string
          total_contract_value: number
          updated_at: string
        }
        Insert: {
          arbitrator_id?: string | null
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          provider_id: string
          status?: Database["public"]["Enums"]["escrow_contract_state"]
          title: string
          total_contract_value: number
          updated_at?: string
        }
        Update: {
          arbitrator_id?: string | null
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          provider_id?: string
          status?: Database["public"]["Enums"]["escrow_contract_state"]
          title?: string
          total_contract_value?: number
          updated_at?: string
        }
        Relationships: []
      }
      escrow_disputes: {
        Row: {
          admin_action: Database["public"]["Enums"]["escrow_status"] | null
          admin_notes: string | null
          created_at: string | null
          evidence_urls: string[] | null
          id: string
          initiated_by: string | null
          reason: string
          resolved_at: string | null
          resolved_by: string | null
          status: string | null
          transaction_id: string | null
        }
        Insert: {
          admin_action?: Database["public"]["Enums"]["escrow_status"] | null
          admin_notes?: string | null
          created_at?: string | null
          evidence_urls?: string[] | null
          id?: string
          initiated_by?: string | null
          reason: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string | null
          transaction_id?: string | null
        }
        Update: {
          admin_action?: Database["public"]["Enums"]["escrow_status"] | null
          admin_notes?: string | null
          created_at?: string | null
          evidence_urls?: string[] | null
          id?: string
          initiated_by?: string | null
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string | null
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "escrow_disputes_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "escrow_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      escrow_milestones: {
        Row: {
          created_at: string
          escrow_id: string
          id: string
          milestone_title: string
          milestone_value: number
          status: Database["public"]["Enums"]["escrow_milestone_state"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          escrow_id: string
          id?: string
          milestone_title: string
          milestone_value: number
          status?: Database["public"]["Enums"]["escrow_milestone_state"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          escrow_id?: string
          id?: string
          milestone_title?: string
          milestone_value?: number
          status?: Database["public"]["Enums"]["escrow_milestone_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "escrow_milestones_escrow_id_fkey"
            columns: ["escrow_id"]
            isOneToOne: false
            referencedRelation: "escrow_agreements"
            referencedColumns: ["id"]
          },
        ]
      }
      escrow_transactions: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string | null
          id: string
          seller_id: string
          status: Database["public"]["Enums"]["escrow_status"] | null
          updated_at: string | null
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string | null
          id?: string
          seller_id: string
          status?: Database["public"]["Enums"]["escrow_status"] | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string | null
          id?: string
          seller_id?: string
          status?: Database["public"]["Enums"]["escrow_status"] | null
          updated_at?: string | null
        }
        Relationships: []
      }
      external_ad_slots: {
        Row: {
          bid_per_mille: number
          client_id: string
          created_at: string
          id: string
          interest_ids: string[]
          is_active: boolean
          label: string
          provider: string
          slot_id: string
          updated_at: string
        }
        Insert: {
          bid_per_mille?: number
          client_id: string
          created_at?: string
          id?: string
          interest_ids?: string[]
          is_active?: boolean
          label: string
          provider?: string
          slot_id: string
          updated_at?: string
        }
        Update: {
          bid_per_mille?: number
          client_id?: string
          created_at?: string
          id?: string
          interest_ids?: string[]
          is_active?: boolean
          label?: string
          provider?: string
          slot_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      fee_settings: {
        Row: {
          country_code: string | null
          flat_fee: number
          id: string
          is_active: boolean
          max_amount: number | null
          min_amount: number
          percent_rate: number
          route: Database["public"]["Enums"]["deposit_route"] | null
          scope: string
          updated_at: string
        }
        Insert: {
          country_code?: string | null
          flat_fee?: number
          id?: string
          is_active?: boolean
          max_amount?: number | null
          min_amount?: number
          percent_rate?: number
          route?: Database["public"]["Enums"]["deposit_route"] | null
          scope: string
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          flat_fee?: number
          id?: string
          is_active?: boolean
          max_amount?: number | null
          min_amount?: number
          percent_rate?: number
          route?: Database["public"]["Enums"]["deposit_route"] | null
          scope?: string
          updated_at?: string
        }
        Relationships: []
      }
      feed_generation_logs: {
        Row: {
          action_performed: string
          created_at: string | null
          id: string
          user_id: string | null
        }
        Insert: {
          action_performed: string
          created_at?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action_performed?: string
          created_at?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      file_uploads: {
        Row: {
          bucket: string
          created_at: string
          deleted_at: string | null
          file_size: number
          file_type: string
          filename: string
          id: string
          metadata: Json
          uploaded_at: string
          user_id: string
        }
        Insert: {
          bucket: string
          created_at?: string
          deleted_at?: string | null
          file_size: number
          file_type: string
          filename: string
          id?: string
          metadata?: Json
          uploaded_at?: string
          user_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          deleted_at?: string | null
          file_size?: number
          file_type?: string
          filename?: string
          id?: string
          metadata?: Json
          uploaded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      filter_requests: {
        Row: {
          approved_filters: Json
          filters: Json
          id: string
          rejected_filters: Json
          rejection_reason: string
          status: string
          submitted_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_filters?: Json
          filters?: Json
          id?: string
          rejected_filters?: Json
          rejection_reason?: string
          status?: string
          submitted_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_filters?: Json
          filters?: Json
          id?: string
          rejected_filters?: Json
          rejection_reason?: string
          status?: string
          submitted_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      flagged_content: {
        Row: {
          content_id: string
          content_type: string
          created_at: string
          flagged_by: string | null
          id: string
          reason: string | null
          resolved_at: string | null
        }
        Insert: {
          content_id: string
          content_type: string
          created_at?: string
          flagged_by?: string | null
          id?: string
          reason?: string | null
          resolved_at?: string | null
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string
          flagged_by?: string | null
          id?: string
          reason?: string | null
          resolved_at?: string | null
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string | null
          follower_id: string
          following_id: string
          id: string
        }
        Insert: {
          created_at?: string | null
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string | null
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: []
      }
      gamification_activity_log: {
        Row: {
          action_type: string
          created_at: string
          id: string
          metadata: Json
          user_id: string
          xp_awarded: number
        }
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          metadata?: Json
          user_id: string
          xp_awarded: number
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          metadata?: Json
          user_id?: string
          xp_awarded?: number
        }
        Relationships: []
      }
      gift_catalog: {
        Row: {
          cost_credits: number
          created_at: string
          icon_url: string | null
          id: string
          is_active: boolean
          name: string
          tier: Database["public"]["Enums"]["gift_tier_level"]
        }
        Insert: {
          cost_credits: number
          created_at?: string
          icon_url?: string | null
          id?: string
          is_active?: boolean
          name: string
          tier?: Database["public"]["Enums"]["gift_tier_level"]
        }
        Update: {
          cost_credits?: number
          created_at?: string
          icon_url?: string | null
          id?: string
          is_active?: boolean
          name?: string
          tier?: Database["public"]["Enums"]["gift_tier_level"]
        }
        Relationships: []
      }
      gift_limits: {
        Row: {
          daily_limit: number | null
          daily_sent: number | null
          monthly_limit: number | null
          monthly_sent: number | null
          per_gift_limit: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          daily_limit?: number | null
          daily_sent?: number | null
          monthly_limit?: number | null
          monthly_sent?: number | null
          per_gift_limit?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          daily_limit?: number | null
          daily_sent?: number | null
          monthly_limit?: number | null
          monthly_sent?: number | null
          per_gift_limit?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      gift_transactions: {
        Row: {
          created_at: string
          credit_value: number
          gift_id: string
          id: string
          recipient_id: string
          sender_id: string
          stream_id: string | null
        }
        Insert: {
          created_at?: string
          credit_value: number
          gift_id: string
          id?: string
          recipient_id: string
          sender_id: string
          stream_id?: string | null
        }
        Update: {
          created_at?: string
          credit_value?: number
          gift_id?: string
          id?: string
          recipient_id?: string
          sender_id?: string
          stream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gift_transactions_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "gift_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_transactions_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      idempotency_keys: {
        Row: {
          created_at: string
          key: string
          response: Json | null
          scope: string
        }
        Insert: {
          created_at?: string
          key: string
          response?: Json | null
          scope: string
        }
        Update: {
          created_at?: string
          key?: string
          response?: Json | null
          scope?: string
        }
        Relationships: []
      }
      interests: {
        Row: {
          category: string
          created_at: string
          description: string | null
          icon: string | null
          icon_url: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      match_events: {
        Row: {
          created_at: string
          description: string | null
          ends_at: string | null
          host_id: string | null
          id: string
          metadata: Json
          starts_at: string | null
          title: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          ends_at?: string | null
          host_id?: string | null
          id?: string
          metadata?: Json
          starts_at?: string | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          ends_at?: string | null
          host_id?: string | null
          id?: string
          metadata?: Json
          starts_at?: string | null
          title?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          event_type: Database["public"]["Enums"]["notification_event_type"]
          id: string
          is_read: boolean
          message_text: string
          notifier_id: string | null
          recipient_id: string
          recipient_page_id: string | null
          source_id: string
        }
        Insert: {
          created_at?: string
          event_type: Database["public"]["Enums"]["notification_event_type"]
          id?: string
          is_read?: boolean
          message_text: string
          notifier_id?: string | null
          recipient_id: string
          recipient_page_id?: string | null
          source_id: string
        }
        Update: {
          created_at?: string
          event_type?: Database["public"]["Enums"]["notification_event_type"]
          id?: string
          is_read?: boolean
          message_text?: string
          notifier_id?: string | null
          recipient_id?: string
          recipient_page_id?: string | null
          source_id?: string
        }
        Relationships: []
      }
      p2p_listings: {
        Row: {
          alt_payment_method_id: string | null
          asset_code: string
          available_pewgift: number
          created_at: string
          id: string
          is_active: boolean
          margin_pct: number
          max_amount: number
          min_amount: number
          payment_method_id: string | null
          seller_id: string
          terms: string | null
          updated_at: string
        }
        Insert: {
          alt_payment_method_id?: string | null
          asset_code: string
          available_pewgift?: number
          created_at?: string
          id?: string
          is_active?: boolean
          margin_pct?: number
          max_amount: number
          min_amount?: number
          payment_method_id?: string | null
          seller_id: string
          terms?: string | null
          updated_at?: string
        }
        Update: {
          alt_payment_method_id?: string | null
          asset_code?: string
          available_pewgift?: number
          created_at?: string
          id?: string
          is_active?: boolean
          margin_pct?: number
          max_amount?: number
          min_amount?: number
          payment_method_id?: string | null
          seller_id?: string
          terms?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "p2p_listings_alt_payment_method_id_fkey"
            columns: ["alt_payment_method_id"]
            isOneToOne: false
            referencedRelation: "seller_payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "p2p_listings_asset_code_fkey"
            columns: ["asset_code"]
            isOneToOne: false
            referencedRelation: "supported_assets"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "p2p_listings_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "seller_payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "p2p_listings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "seller_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      p2p_trades: {
        Row: {
          amount: number
          asset_code: string | null
          buyer_id: string
          chat_room_id: string | null
          created_at: string
          dispute_reason: string | null
          expires_at: string | null
          fee_pewgift: number
          id: string
          listing_id: string | null
          margin_pct: number
          paid_declared_at: string | null
          payment_method_id: string | null
          rate_used: number | null
          released_at: string | null
          seller_id: string
          source_amount: number | null
          status: Database["public"]["Enums"]["p2p_trade_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          asset_code?: string | null
          buyer_id: string
          chat_room_id?: string | null
          created_at?: string
          dispute_reason?: string | null
          expires_at?: string | null
          fee_pewgift?: number
          id?: string
          listing_id?: string | null
          margin_pct?: number
          paid_declared_at?: string | null
          payment_method_id?: string | null
          rate_used?: number | null
          released_at?: string | null
          seller_id: string
          source_amount?: number | null
          status?: Database["public"]["Enums"]["p2p_trade_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          asset_code?: string | null
          buyer_id?: string
          chat_room_id?: string | null
          created_at?: string
          dispute_reason?: string | null
          expires_at?: string | null
          fee_pewgift?: number
          id?: string
          listing_id?: string | null
          margin_pct?: number
          paid_declared_at?: string | null
          payment_method_id?: string | null
          rate_used?: number | null
          released_at?: string | null
          seller_id?: string
          source_amount?: number | null
          status?: Database["public"]["Enums"]["p2p_trade_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "p2p_trades_asset_code_fkey"
            columns: ["asset_code"]
            isOneToOne: false
            referencedRelation: "supported_assets"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "p2p_trades_chat_room_id_fkey"
            columns: ["chat_room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "p2p_trades_chat_room_id_fkey"
            columns: ["chat_room_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "p2p_trades_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "p2p_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "p2p_trades_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "seller_payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      pals: {
        Row: {
          created_at: string
          id: string
          pal_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          pal_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pal_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          last4: string | null
          metadata: Json
          provider: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          metadata?: Json
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          metadata?: Json
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_providers: {
        Row: {
          code: string
          config: Json
          created_at: string
          display_name: string
          fee_flat: number
          fee_percent: number
          id: string
          is_enabled: boolean
          max_amount: number | null
          min_amount: number | null
          route: Database["public"]["Enums"]["deposit_route"]
          sort_order: number
          supported_currencies: string[]
          updated_at: string
          web_only: boolean
        }
        Insert: {
          code: string
          config?: Json
          created_at?: string
          display_name: string
          fee_flat?: number
          fee_percent?: number
          id?: string
          is_enabled?: boolean
          max_amount?: number | null
          min_amount?: number | null
          route: Database["public"]["Enums"]["deposit_route"]
          sort_order?: number
          supported_currencies?: string[]
          updated_at?: string
          web_only?: boolean
        }
        Update: {
          code?: string
          config?: Json
          created_at?: string
          display_name?: string
          fee_flat?: number
          fee_percent?: number
          id?: string
          is_enabled?: boolean
          max_amount?: number | null
          min_amount?: number | null
          route?: Database["public"]["Enums"]["deposit_route"]
          sort_order?: number
          supported_currencies?: string[]
          updated_at?: string
          web_only?: boolean
        }
        Relationships: []
      }
      permissions: {
        Row: {
          action: string
          description: string | null
          id: string
          min_role: string
          resource: string
        }
        Insert: {
          action: string
          description?: string | null
          id?: string
          min_role?: string
          resource: string
        }
        Update: {
          action?: string
          description?: string | null
          id?: string
          min_role?: string
          resource?: string
        }
        Relationships: []
      }
      phone_history: {
        Row: {
          changed_at: string
          id: number
          new_phone: string | null
          old_phone: string | null
          reason: string
          revert_until: string | null
          reverted_at: string | null
          user_id: string
        }
        Insert: {
          changed_at?: string
          id?: number
          new_phone?: string | null
          old_phone?: string | null
          reason: string
          revert_until?: string | null
          reverted_at?: string | null
          user_id: string
        }
        Update: {
          changed_at?: string
          id?: number
          new_phone?: string | null
          old_phone?: string | null
          reason?: string
          revert_until?: string | null
          reverted_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "phone_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      phone_verifications: {
        Row: {
          chat_id: string | null
          created_at: string
          phone: string
          phone_country: string | null
          token: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          chat_id?: string | null
          created_at?: string
          phone: string
          phone_country?: string | null
          token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          chat_id?: string | null
          created_at?: string
          phone?: string
          phone_country?: string | null
          token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "phone_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      platform_configurations: {
        Row: {
          config_key: string
          config_values: Json
          created_at: string
          id: number
          updated_at: string
        }
        Insert: {
          config_key: string
          config_values?: Json
          created_at?: string
          id?: number
          updated_at?: string
        }
        Update: {
          config_key?: string
          config_values?: Json
          created_at?: string
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      policies: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          slug: string | null
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          slug?: string | null
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          slug?: string | null
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          comment_text: string
          created_at: string
          edited_at: string | null
          id: string
          page_id: string | null
          parent_id: string | null
          post_id: string
          user_id: string
        }
        Insert: {
          comment_text: string
          created_at?: string
          edited_at?: string | null
          id?: string
          page_id?: string | null
          parent_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          comment_text?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          page_id?: string | null
          parent_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_drafts: {
        Row: {
          content: string
          created_at: string
          id: string
          last_saved_at: string
          media_urls: string[]
          mentions: string[]
          privacy: string
          scheduled_at: string | null
          tags: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string
          created_at?: string
          id?: string
          last_saved_at?: string
          media_urls?: string[]
          mentions?: string[]
          privacy?: string
          scheduled_at?: string | null
          tags?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          last_saved_at?: string
          media_urls?: string[]
          mentions?: string[]
          privacy?: string
          scheduled_at?: string | null
          tags?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_gifts: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          post_id: string | null
          receiver_id: string | null
          sender_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          post_id?: string | null
          receiver_id?: string | null
          sender_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          post_id?: string | null
          receiver_id?: string | null
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_gifts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_gifts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          id: string
          page_id: string | null
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          page_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          page_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_shares: {
        Row: {
          id: string
          post_id: string
          shared_at: string
          shared_to: string | null
          user_id: string
        }
        Insert: {
          id?: string
          post_id: string
          shared_at?: string
          shared_to?: string | null
          user_id: string
        }
        Update: {
          id?: string
          post_id?: string
          shared_at?: string
          shared_to?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_shares_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_shares_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_tags: {
        Row: {
          created_at: string | null
          id: string
          post_id: string
          tag_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          post_id: string
          tag_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          post_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      post_views: {
        Row: {
          country: string | null
          device_type: string | null
          id: string
          post_id: string
          viewed_at: string
          viewer_id: string | null
        }
        Insert: {
          country?: string | null
          device_type?: string | null
          id?: string
          post_id: string
          viewed_at?: string
          viewer_id?: string | null
        }
        Update: {
          country?: string | null
          device_type?: string | null
          id?: string
          post_id?: string
          viewed_at?: string
          viewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          comments_count: number
          content: string
          created_at: string
          hashtags: string[]
          id: string
          is_draft: boolean
          likes_count: number
          media_urls: string[]
          privacy: string
          scheduled_at: string | null
          scheduled_for: string | null
          pinned_at: string | null
          comments_locked: boolean
          post_style: Json | null
          views_count: number
          engaged_views_count: number
          language_tag: string | null
          country_code: string | null
          view_velocity: number
          prev_view_velocity: number
          completion_rate: number
          momentum_score: number
          momentum_retained: boolean
          is_admin_pushed: boolean
          half_life_hours: number
          detected_language: string | null
          language_confidence: number | null
          is_universal_audio: boolean
          tag_match_status: string

          page_id: string | null
          language: string | null
          country: string | null

          author_type: string

          author_id: string | null
          shares_count: number
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          comments_count?: number
          content: string
          created_at?: string
          hashtags?: string[]
          id?: string
          is_draft?: boolean
          likes_count?: number
          media_urls?: string[]
          privacy?: string
          scheduled_at?: string | null
          scheduled_for?: string | null
          pinned_at?: string | null
          comments_locked?: boolean
          post_style?: Json | null
          views_count?: number
          engaged_views_count?: number
          language_tag?: string | null
          country_code?: string | null
          view_velocity?: number
          prev_view_velocity?: number
          completion_rate?: number
          momentum_score?: number
          momentum_retained?: boolean
          is_admin_pushed?: boolean
          half_life_hours?: number
          detected_language?: string | null
          language_confidence?: number | null
          is_universal_audio?: boolean
          tag_match_status?: string

          page_id?: string | null
          language?: string | null
          country?: string | null

          author_type?: string

          author_id?: string | null
          shares_count?: number
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          comments_count?: number
          content?: string
          created_at?: string
          hashtags?: string[]
          id?: string
          is_draft?: boolean
          likes_count?: number
          media_urls?: string[]
          privacy?: string
          scheduled_at?: string | null
          scheduled_for?: string | null
          pinned_at?: string | null
          comments_locked?: boolean
          post_style?: Json | null
          views_count?: number
          engaged_views_count?: number
          language_tag?: string | null
          country_code?: string | null
          view_velocity?: number
          prev_view_velocity?: number
          completion_rate?: number
          momentum_score?: number
          momentum_retained?: boolean
          is_admin_pushed?: boolean
          half_life_hours?: number
          detected_language?: string | null
          language_confidence?: number | null
          is_universal_audio?: boolean
          tag_match_status?: string

          page_id?: string | null
          language?: string | null
          country?: string | null

          author_type?: string

          author_id?: string | null
          shares_count?: number
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      rank_config: {
        Row: {
          points: number
          rank: string
        }
        Insert: {
          points: number
          rank: string
        }
        Update: {
          points?: number
          rank?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          referral_code: string
          referral_earnings: number
          referred_by: string | null
          total_referrals: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          referral_code: string
          referral_earnings?: number
          referred_by?: string | null
          total_referrals?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          referral_code?: string
          referral_earnings?: number
          referred_by?: string | null
          total_referrals?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          comment_id: string | null
          created_at: string | null
          description: string | null
          id: string
          post_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string
          status: string | null
          updated_at: string | null
        }
        Insert: {
          comment_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          post_id?: string | null
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          comment_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          post_id?: string | null
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "post_analytics"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          description: string | null
          id: string
          level: number
          name: string
        }
        Insert: {
          description?: string | null
          id?: string
          level?: number
          name: string
        }
        Update: {
          description?: string | null
          id?: string
          level?: number
          name?: string
        }
        Relationships: []
      }
      security_alerts: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: Json
          id: string
          kind: string
          severity: string
          subject_id: string | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          kind: string
          severity?: string
          subject_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          kind?: string
          severity?: string
          subject_id?: string | null
        }
        Relationships: []
      }
      seller_payment_methods: {
        Row: {
          account_name: string | null
          account_ref: string | null
          asset_code: string | null
          bank_name: string | null
          created_at: string
          id: string
          instructions: string | null
          kind: Database["public"]["Enums"]["seller_method_kind"]
          network: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          seller_id: string
          status: Database["public"]["Enums"]["seller_method_state"]
          updated_at: string
        }
        Insert: {
          account_name?: string | null
          account_ref?: string | null
          asset_code?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          kind: Database["public"]["Enums"]["seller_method_kind"]
          network?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id: string
          status?: Database["public"]["Enums"]["seller_method_state"]
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          account_ref?: string | null
          asset_code?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          kind?: Database["public"]["Enums"]["seller_method_kind"]
          network?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id?: string
          status?: Database["public"]["Enums"]["seller_method_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_payment_methods_asset_code_fkey"
            columns: ["asset_code"]
            isOneToOne: false
            referencedRelation: "supported_assets"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "seller_payment_methods_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "seller_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      seller_profiles: {
        Row: {
          granted_at: string
          granted_by: string
          is_active: boolean
          max_margin_pct: number
          notes: string | null
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          granted_at?: string
          granted_by: string
          is_active?: boolean
          max_margin_pct?: number
          notes?: string | null
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string
          is_active?: boolean
          max_margin_pct?: number
          notes?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          key: string
          scope: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          scope: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          scope?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      status_views: {
        Row: {
          id: string
          status_id: string
          viewed_at: string
          viewer_id: string
        }
        Insert: {
          id?: string
          status_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          id?: string
          status_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_views_status_id_fkey"
            columns: ["status_id"]
            isOneToOne: false
            referencedRelation: "user_statuses"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_chats: {
        Row: {
          created_at: string
          id: string
          is_pinned: boolean
          message_text: string
          stream_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_pinned?: boolean
          message_text: string
          stream_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_pinned?: boolean
          message_text?: string
          stream_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stream_chats_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_match_events: {
        Row: {
          actor_id: string
          created_at: string
          gift_id: string | null
          id: string
          kind: Database["public"]["Enums"]["stream_match_event_kind"]
          match_id: string
          points: number
          side: number
        }
        Insert: {
          actor_id: string
          created_at?: string
          gift_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["stream_match_event_kind"]
          match_id: string
          points: number
          side: number
        }
        Update: {
          actor_id?: string
          created_at?: string
          gift_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["stream_match_event_kind"]
          match_id?: string
          points?: number
          side?: number
        }
        Relationships: [
          {
            foreignKeyName: "stream_match_events_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "gift_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stream_match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "stream_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_match_participants: {
        Row: {
          id: string
          joined_at: string
          match_id: string
          score: number
          side: number
          stream_id: string
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          match_id: string
          score?: number
          side: number
          stream_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          match_id?: string
          score?: number
          side?: number
          stream_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stream_match_participants_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "stream_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stream_match_participants_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_matches: {
        Row: {
          created_at: string
          created_by: string
          duration_seconds: number
          ends_at: string | null
          id: string
          mode: Database["public"]["Enums"]["stream_match_mode"]
          started_at: string | null
          status: Database["public"]["Enums"]["stream_match_state"]
          updated_at: string
          winning_side: number | null
        }
        Insert: {
          created_at?: string
          created_by: string
          duration_seconds?: number
          ends_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["stream_match_mode"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["stream_match_state"]
          updated_at?: string
          winning_side?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          duration_seconds?: number
          ends_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["stream_match_mode"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["stream_match_state"]
          updated_at?: string
          winning_side?: number | null
        }
        Relationships: []
      }
      stream_settings: {
        Row: {
          created_at: string
          settings: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          settings?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          settings?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      stream_viewers: {
        Row: {
          id: string
          is_active: boolean
          joined_at: string
          left_at: string | null
          stream_id: string
          viewer_id: string
        }
        Insert: {
          id?: string
          is_active?: boolean
          joined_at?: string
          left_at?: string | null
          stream_id: string
          viewer_id: string
        }
        Update: {
          id?: string
          is_active?: boolean
          joined_at?: string
          left_at?: string | null
          stream_id?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stream_viewers_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      streams: {
        Row: {
          broadcast_status: Database["public"]["Enums"]["stream_broadcast_state"]
          created_at: string
          creator_id: string
          current_viewer_count: number
          description: string | null
          ended_at: string | null
          id: string
          ingest_url: string | null
          media_provider: string
          peak_viewer_count: number
          playback_url: string | null
          provider_input_id: string | null
          started_at: string | null
          stream_key: string
          title: string
          updated_at: string
        }
        Insert: {
          broadcast_status?: Database["public"]["Enums"]["stream_broadcast_state"]
          created_at?: string
          creator_id: string
          current_viewer_count?: number
          description?: string | null
          ended_at?: string | null
          id?: string
          ingest_url?: string | null
          media_provider?: string
          peak_viewer_count?: number
          playback_url?: string | null
          provider_input_id?: string | null
          started_at?: string | null
          stream_key: string
          title: string
          updated_at?: string
        }
        Update: {
          broadcast_status?: Database["public"]["Enums"]["stream_broadcast_state"]
          created_at?: string
          creator_id?: string
          current_viewer_count?: number
          description?: string | null
          ended_at?: string | null
          id?: string
          ingest_url?: string | null
          media_provider?: string
          peak_viewer_count?: number
          playback_url?: string | null
          provider_input_id?: string | null
          started_at?: string | null
          stream_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_agents: {
        Row: {
          active: boolean
          agent_id: string
          assigned_features: string[]
          created_at: string
          name: string
          seniority: string
        }
        Insert: {
          active?: boolean
          agent_id: string
          assigned_features?: string[]
          created_at?: string
          name: string
          seniority?: string
        }
        Update: {
          active?: boolean
          agent_id?: string
          assigned_features?: string[]
          created_at?: string
          name?: string
          seniority?: string
        }
        Relationships: []
      }
      support_contacts: {
        Row: {
          created_at: string | null
          email: string
          id: string
          message: string
          status: string | null
          subject: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          message: string
          status?: string | null
          subject: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          message?: string
          status?: string | null
          subject?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      supported_assets: {
        Row: {
          code: string
          decimals: number
          display_name: string
          is_enabled: boolean
          kind: Database["public"]["Enums"]["p2p_asset_kind"]
          max_deposit: number | null
          min_deposit: number
          network: string | null
          rate_updated_at: string
          reference_rate: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          decimals?: number
          display_name: string
          is_enabled?: boolean
          kind: Database["public"]["Enums"]["p2p_asset_kind"]
          max_deposit?: number | null
          min_deposit?: number
          network?: string | null
          rate_updated_at?: string
          reference_rate?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          decimals?: number
          display_name?: string
          is_enabled?: boolean
          kind?: Database["public"]["Enums"]["p2p_asset_kind"]
          max_deposit?: number | null
          min_deposit?: number
          network?: string | null
          rate_updated_at?: string
          reference_rate?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      terms_and_policies: {
        Row: {
          content: string
          feature: string
          title: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          content?: string
          feature: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          content?: string
          feature?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          description: string
          icon: string | null
          id: string
          metadata: Json | null
          type: Database["public"]["Enums"]["transaction_category"]
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          description: string
          icon?: string | null
          id?: string
          metadata?: Json | null
          type: Database["public"]["Enums"]["transaction_category"]
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          icon?: string | null
          id?: string
          metadata?: Json | null
          type?: Database["public"]["Enums"]["transaction_category"]
          user_id?: string
        }
        Relationships: []
      }
      translation_logs: {
        Row: {
          created_at: string
          id: string
          original_text: string
          source_language: string | null
          target_language: string
          translated_text: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          original_text: string
          source_language?: string | null
          target_language: string
          translated_text: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          original_text?: string
          source_language?: string | null
          target_language?: string
          translated_text?: string
          user_id?: string | null
        }
        Relationships: []
      }
      translations: {
        Row: {
          id: string
          key: string
          language: string
          updated_at: string
          value: string
        }
        Insert: {
          id?: string
          key: string
          language: string
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          key?: string
          language?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      trending_hashtags: {
        Row: {
          count: number | null
          hashtag: string
          id: string
          last_updated: string | null
        }
        Insert: {
          count?: number | null
          hashtag: string
          id?: string
          last_updated?: string | null
        }
        Update: {
          count?: number | null
          hashtag?: string
          id?: string
          last_updated?: string | null
        }
        Relationships: []
      }
      universe_messages: {
        Row: {
          content: string
          country: string | null
          created_at: string
          id: string
          interest: string | null
          language: string
          user_id: string
        }
        Insert: {
          content: string
          country?: string | null
          created_at?: string
          id?: string
          interest?: string | null
          language?: string
          user_id: string
        }
        Update: {
          content?: string
          country?: string | null
          created_at?: string
          id?: string
          interest?: string | null
          language?: string
          user_id?: string
        }
        Relationships: []
      }
      user: {
        Row: {
          avatar_url: string | null
          ban_reason: string | null
          banned_at: string | null
          bio: string | null
          birth_date: string | null
          can_toggle_rank: boolean
          cover_url: string | null
          created_at: string | null
          default_stream_title: string | null
          display_name: string | null
          email: string | null
          followers_count: number
          following_count: number
          full_name: string | null
          gender: string | null
          hide_rank: boolean
          interest_tags: string[] | null
          is_banned: boolean
          is_private: boolean
          is_verified: boolean | null
          verified_type: string | null
          last_seen: string | null
          location: string | null
          phone: string | null
          phone_country: string | null
          country_code: string | null
          device_locale: string | null
          sim_country_origin: string | null
          primary_language: string
          custom_languages: string[]
          phone_hash: string | null
          phone_verified: boolean
          phone_verified_at: string | null
          posts_count: number
          profile_completed: boolean
          push_token: string | null
          rank: string | null
          rank_level: number
          rank_points: number
          rank_toggle_expires: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          stream_quality: string | null
          updated_at: string | null
          user_id: string
          username: string
          username_changed_at: string | null
          hide_following: boolean
          full_name_changed_at: string | null
          marital_status: string | null
          university: string | null
          work: string | null
          religion: string | null
          profile_locked: boolean
          show_online: boolean
          field_visibility: Json
          verified_at: string | null
          website: string | null
        }
        Insert: {
          avatar_url?: string | null
          ban_reason?: string | null
          banned_at?: string | null
          bio?: string | null
          birth_date?: string | null
          can_toggle_rank?: boolean
          cover_url?: string | null
          created_at?: string | null
          default_stream_title?: string | null
          display_name?: string | null
          email?: string | null
          followers_count?: number
          following_count?: number
          full_name?: string | null
          gender?: string | null
          hide_rank?: boolean
          interest_tags?: string[] | null
          is_banned?: boolean
          is_private?: boolean
          is_verified?: boolean | null
          verified_type?: string | null
          last_seen?: string | null
          location?: string | null
          phone?: string | null
          phone_country?: string | null
          country_code?: string | null
          device_locale?: string | null
          sim_country_origin?: string | null
          primary_language?: string
          custom_languages?: string[]
          phone_hash?: string | null
          phone_verified?: boolean
          phone_verified_at?: string | null
          posts_count?: number
          profile_completed?: boolean
          push_token?: string | null
          rank?: string | null
          rank_level?: number
          rank_points?: number
          rank_toggle_expires?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          stream_quality?: string | null
          updated_at?: string | null
          user_id: string
          username: string
          username_changed_at?: string | null
          hide_following?: boolean
          full_name_changed_at?: string | null
          marital_status?: string | null
          university?: string | null
          work?: string | null
          religion?: string | null
          profile_locked?: boolean
          show_online?: boolean
          field_visibility?: Json
          verified_at?: string | null
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          ban_reason?: string | null
          banned_at?: string | null
          bio?: string | null
          birth_date?: string | null
          can_toggle_rank?: boolean
          cover_url?: string | null
          created_at?: string | null
          default_stream_title?: string | null
          display_name?: string | null
          email?: string | null
          followers_count?: number
          following_count?: number
          full_name?: string | null
          gender?: string | null
          hide_rank?: boolean
          interest_tags?: string[] | null
          is_banned?: boolean
          is_private?: boolean
          is_verified?: boolean | null
          verified_type?: string | null
          last_seen?: string | null
          location?: string | null
          phone?: string | null
          phone_country?: string | null
          country_code?: string | null
          device_locale?: string | null
          sim_country_origin?: string | null
          primary_language?: string
          custom_languages?: string[]
          phone_hash?: string | null
          phone_verified?: boolean
          phone_verified_at?: string | null
          posts_count?: number
          profile_completed?: boolean
          push_token?: string | null
          rank?: string | null
          rank_level?: number
          rank_points?: number
          rank_toggle_expires?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          stream_quality?: string | null
          updated_at?: string | null
          user_id?: string
          username?: string
          username_changed_at?: string | null
          hide_following?: boolean
          full_name_changed_at?: string | null
          marital_status?: string | null
          university?: string | null
          work?: string | null
          religion?: string | null
          profile_locked?: boolean
          show_online?: boolean
          field_visibility?: Json
          verified_at?: string | null
          website?: string | null
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string | null
          blocker_id: string | null
          created_at: string | null
          id: string
        }
        Insert: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: string
        }
        Update: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: string
        }
        Relationships: []
      }
      user_contacts: {
        Row: {
          contact_id: string | null
          created_at: string
          display_name: string | null
          id: string
          is_favourite: boolean
          is_registered: boolean
          phone_hash: string | null
          source: string
          synced_at: string
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_favourite?: boolean
          is_registered?: boolean
          phone_hash?: string | null
          source?: string
          synced_at?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_favourite?: boolean
          is_registered?: boolean
          phone_hash?: string | null
          source?: string
          synced_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: []
      }
      user_gamification_profiles: {
        Row: {
          current_level: number
          current_xp: number
          daily_streak_count: number
          last_active_date: string
          updated_at: string
          user_id: string
        }
        Insert: {
          current_level?: number
          current_xp?: number
          daily_streak_count?: number
          last_active_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          current_level?: number
          current_xp?: number
          daily_streak_count?: number
          last_active_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_interactions: {
        Row: {
          created_at: string | null
          id: string
          interaction_type: string
          item_id: string
          item_type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          interaction_type: string
          item_id: string
          item_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          interaction_type?: string
          item_id?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_interests: {
        Row: {
          created_at: string
          id: string
          interest_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          interest_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          interest_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_interests_interest_id_fkey"
            columns: ["interest_id"]
            isOneToOne: false
            referencedRelation: "interests"
            referencedColumns: ["id"]
          },
        ]
      }
      user_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          key: string
          override_type: string
          user_id: string
          value: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key: string
          override_type: string
          user_id: string
          value?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key?: string
          override_type?: string
          user_id?: string
          value?: Json
        }
        Relationships: []
      }
      user_presence: {
        Row: {
          last_seen: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          last_seen?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_seen?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      web_push_subscriptions: {
        Row: { auth: string, created_at: string, endpoint: string, p256dh: string, user_id: string }
        Insert: { auth: string, created_at?: string, endpoint: string, p256dh: string, user_id: string }
        Update: { auth?: string, created_at?: string, endpoint?: string, p256dh?: string, user_id?: string }
        Relationships: []
      }
      user_settings: {
        Row: {
          account: Json
          created_at: string
          general: Json
          notifications: Json
          privacy: Json
          storage_data: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          account?: Json
          created_at?: string
          general?: Json
          notifications?: Json
          privacy?: Json
          storage_data?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          account?: Json
          created_at?: string
          general?: Json
          notifications?: Json
          privacy?: Json
          storage_data?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      status_comments: {
        Row: {
          id: string
          status_id: string
          user_id: string
          content: string
          created_at: string
          reply_to: string | null
        }
        Insert: {
          id?: string
          status_id: string
          user_id: string
          content: string
          created_at?: string
          reply_to?: string | null
        }
        Update: {
          id?: string
          status_id?: string
          user_id?: string
          content?: string
          created_at?: string
          reply_to?: string | null
        }
        Relationships: []
      }
      status_gifts: {
        Row: {
          id: string
          status_id: string
          sender_id: string
          recipient_id: string
          amount: number
          created_at: string
        }
        Insert: {
          id?: string
          status_id: string
          sender_id: string
          recipient_id: string
          amount: number
          created_at?: string
        }
        Update: {
          id?: string
          status_id?: string
          sender_id?: string
          recipient_id?: string
          amount?: number
          created_at?: string
        }
        Relationships: []
      }
      status_likes: {
        Row: {
          status_id: string
          user_id: string
          created_at: string
        }
        Insert: {
          status_id: string
          user_id: string
          created_at?: string
        }
        Update: {
          status_id?: string
          user_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_statuses: {
        Row: {
          background_color: string | null
          caption: string | null
          content: string | null
          created_at: string
          deleted_at: string | null
          duration_seconds: number
          expires_at: string
          id: string
          media_url: string | null
          page_id: string | null
          text_color: string | null
          user_id: string
          view_count: number
        }
        Insert: {
          background_color?: string | null
          caption?: string | null
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number
          expires_at?: string
          id?: string
          media_url?: string | null
          page_id?: string | null
          text_color?: string | null
          user_id: string
          view_count?: number
        }
        Update: {
          background_color?: string | null
          caption?: string | null
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number
          expires_at?: string
          id?: string
          media_url?: string | null
          page_id?: string | null
          text_color?: string | null
          user_id?: string
          view_count?: number
        }
        Relationships: []
      }
      user_telegram_links: {
        Row: {
          chat_id: string
          linked_at: string
          telegram_user_id: string | null
          user_id: string
        }
        Insert: {
          chat_id: string
          linked_at?: string
          telegram_user_id?: string | null
          user_id: string
        }
        Update: {
          chat_id?: string
          linked_at?: string
          telegram_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_telegram_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_telegram_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_telegram_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      username_history: {
        Row: {
          changed_at: string
          id: number
          new_username: string
          old_username: string
          reserved_until: string
          user_id: string
        }
        Insert: {
          changed_at?: string
          id?: number
          new_username: string
          old_username: string
          reserved_until?: string
          user_id: string
        }
        Update: {
          changed_at?: string
          id?: number
          new_username?: string
          old_username?: string
          reserved_until?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "username_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "username_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "username_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      wallet_ledger: {
        Row: {
          amount: number
          counterpart_id: string | null
          created_at: string
          id: string
          metadata: Json
          reference_id: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          wallet_id: string
        }
        Insert: {
          amount: number
          counterpart_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          reference_id?: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          wallet_id: string
        }
        Update: {
          amount?: number
          counterpart_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          reference_id?: string | null
          transaction_type?: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["user_id"]
          },
        ]
      }
      page_wallet_ledger: {
        Row: {
          amount: number
          counterpart_id: string | null
          counterpart_type: string | null
          created_at: string
          id: string
          metadata: Json
          operator_id: string | null
          page_id: string
          reference_id: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
        }
        Insert: {
          amount: number
          counterpart_id?: string | null
          counterpart_type?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          operator_id?: string | null
          page_id: string
          reference_id?: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
        }
        Update: {
          amount?: number
          counterpart_id?: string | null
          counterpart_type?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          operator_id?: string | null
          page_id?: string
          reference_id?: string | null
          transaction_type?: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
        }
        Relationships: []
      }
      page_wallets: {
        Row: {
          balance: number
          is_locked: boolean
          page_id: string
          updated_at: string
          withdrawable_balance: number
        }
        Insert: {
          balance?: number
          is_locked?: boolean
          page_id: string
          updated_at?: string
          withdrawable_balance?: number
        }
        Update: {
          balance?: number
          is_locked?: boolean
          page_id?: string
          updated_at?: string
          withdrawable_balance?: number
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          currency: string
          is_locked: boolean
          locked_balance: number
          updated_at: string
          user_id: string
          withdrawable_balance: number
        }
        Insert: {
          balance?: number
          currency?: string
          is_locked?: boolean
          locked_balance?: number
          updated_at?: string
          user_id: string
          withdrawable_balance?: number
        }
        Update: {
          balance?: number
          currency?: string
          is_locked?: boolean
          locked_balance?: number
          updated_at?: string
          user_id?: string
          withdrawable_balance?: number
        }
        Relationships: []
      }
      withdrawals: {
        Row: {
          amount: number
          created_at: string
          currency: string
          destination: string | null
          id: string
          payment_method_id: string | null
          processed_at: string | null
          status: string
          updated_at: string
          user_id: string
          admin_note: string | null
          details: Json
          fee_pewgift: number
          method: string | null
          payout_usd: number | null
          reviewed_by: string | null
          tax_pewgift: number
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          destination?: string | null
          id?: string
          payment_method_id?: string | null
          processed_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          admin_note?: string | null
          details?: Json
          fee_pewgift?: number
          method?: string | null
          payout_usd?: number | null
          reviewed_by?: string | null
          tax_pewgift?: number
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          destination?: string | null
          id?: string
          payment_method_id?: string | null
          processed_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          admin_note?: string | null
          details?: Json
          fee_pewgift?: number
          method?: string | null
          payout_usd?: number | null
          reviewed_by?: string | null
          tax_pewgift?: number
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      group_chat_members: {
        Row: {
          group_id: string | null
          id: string | null
          joined_at: string | null
          user_id: string | null
        }
        Insert: {
          group_id?: string | null
          id?: string | null
          joined_at?: string | null
          user_id?: string | null
        }
        Update: {
          group_id?: string | null
          id?: string | null
          joined_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "group_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      group_chats: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          created_by: string | null
          id: string | null
          name: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      post_analytics: {
        Row: {
          comments: number | null
          created_at: string | null
          likes: number | null
          post_id: string | null
          shares: number | null
          user_id: string | null
          views: number | null
        }
        Insert: {
          comments?: never
          created_at?: string | null
          likes?: never
          post_id?: string | null
          shares?: never
          user_id?: string | null
          views?: never
        }
        Update: {
          comments?: never
          created_at?: string | null
          likes?: never
          post_id?: string | null
          shares?: never
          user_id?: string | null
          views?: never
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          full_name: string | null
          id: string | null
          interest_tags: string[] | null
          is_verified: boolean | null
          location: string | null
          phone_hash: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string | null
          user_id: string | null
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          interest_tags?: string[] | null
          is_verified?: boolean | null
          location?: string | null
          phone_hash?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
          user_id?: string | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          interest_tags?: string[] | null
          is_verified?: boolean | null
          location?: string | null
          phone_hash?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
          user_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      chat_unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          room_id: string
          unread: number
        }[]
      }
      create_group_chat: {
        Args: { p_avatar: string; p_members: string[]; p_name: string }
        Returns: string
      }
      admin_list_users: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_role?: string
          p_search?: string
        }
        Returns: {
          avatar_url: string
          created_at: string
          display_name: string
          email: string
          id: string
          is_banned: boolean
          is_master: boolean
          role: string
          total: number
          username: string
        }[]
      }
      atomic_transfer: {
        Args: {
          p_amount: number
          p_receiver_id: string
          p_sender_id: string
          p_type: string
        }
        Returns: boolean
      }
      bind_phone_verification_chat: {
        Args: { p_chat_id: string; p_token: string }
        Returns: string
      }
      calculate_author_reputation: {
        Args: { p_user_id: string }
        Returns: {
          reputation_score: number
        }[]
      }
      cancel_p2p_trade: {
        Args: { p_actor_id: string; p_reason?: string; p_trade_id: string }
        Returns: number
      }
      change_username: {
        Args: { p_new: string; p_user: string }
        Returns: string
      }
      check_email_available: {
        Args: { p_email: string }
        Returns: {
          available: boolean
        }[]
      }
      check_gift_limits: {
        Args: { gift_amount: number; recipient_id: string; sender_id: string }
        Returns: Json
      }
      check_username_available: {
        Args: { p_username: string } | { p_username: string }
        Returns: {
          available: boolean
        }[]
      }
      claim_verified_phone: {
        Args: { p_chat_id: string; p_phone: string; p_telegram_user_id: string }
        Returns: Json
      }
      cleanup_old_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      declare_p2p_paid: {
        Args: { p_actor_id: string; p_trade_id: string }
        Returns: string
      }
      dispute_p2p_trade: {
        Args: { p_actor_id: string; p_reason: string; p_trade_id: string }
        Returns: undefined
      }
      ensure_wallet: {
        Args: { p_currency?: string; p_user_id: string }
        Returns: undefined
      }
      finalize_stream_match: {
        Args: { p_match_id: string }
        Returns: number
      }
      get_suggested_friends: {
        Args: { p_user_id: string }
        Returns: {
          match_score: number
          target_user_id: string
        }[]
      }
      hash_phone: {
        Args: { p_e164: string }
        Returns: string
      }
      hash_phones: {
        Args: { p_e164: string[] }
        Returns: string[]
      }
      increment_status_views: {
        Args: { status_id: string }
        Returns: undefined
      }
      is_admin: {
        Args: { p_user?: string }
        Returns: boolean
      }
      is_chat_room_member: {
        Args: { p_room_id: string }
        Returns: boolean
      }
      match_p2p_sellers: {
        Args: { p_amount: number; p_asset_code: string; p_limit?: number }
        Returns: {
          available_pewgift: number
          effective_rate: number
          has_alt_method: boolean
          is_verified: boolean
          listing_id: string
          margin_pct: number
          price_per_pewgift: number
          quote_amount: number
          reference_rate: number
          role: Database["public"]["Enums"]["user_role"]
          seller_id: string
          username: string
        }[]
      }
      normalise_e164: {
        Args: { p_country?: string; p_raw: string }
        Returns: string
      }
      open_p2p_trade: {
        Args: { p_amount: number; p_buyer_id: string; p_listing_id: string }
        Returns: string
      }
      phone_calling_code: {
        Args: { p_country: string }
        Returns: string
      }
      process_live_pewgift: {
        Args: { gift_amount: number; target_streamer_id: string }
        Returns: boolean
      }
      process_pewgift: {
        Args:
          | {
              p_amount: number
              p_post_id: string
              p_receiver_id: string
              p_sender_id: string
            }
          | {
              p_amount: number
              p_post_id: string
              p_receiver_id: string
              p_sender_id: string
            }
        Returns: undefined
      }
      record_ad_interaction: {
        Args: {
          p_campaign_id: string
          p_interaction: Database["public"]["Enums"]["ad_action_type"]
          p_viewer_id: string
        }
        Returns: number
      }
      record_match_event: {
        Args: {
          p_actor_id: string
          p_gift_id?: string
          p_kind: Database["public"]["Enums"]["stream_match_event_kind"]
          p_match_id: string
          p_points: number
          p_side: number
        }
        Returns: number
      }
      refresh_trending_hashtags: {
        Args: { p_window?: unknown }
        Returns: number
      }
      release_p2p_trade: {
        Args: { p_actor_id: string; p_trade_id: string }
        Returns: number
      }
      revert_phone_change: {
        Args: { p_user: string }
        Returns: Json
      }
      revoke_other_sessions: {
        Args: { p_keep_session: string; p_user: string }
        Returns: undefined
      }
      seller_is_frozen: {
        Args: { p_seller_id: string; p_window?: unknown }
        Returns: boolean
      }
      set_post_like: {
        Args: { p_post_id: string, p_liked: boolean, p_page_id?: string | null }
        Returns: { liked: boolean, likes_count: number, changed: boolean }[]
      }
      send_pewgift: {
        Args: {
          p_context?: Json
          p_gift_id: string
          p_quantity?: number
          p_recipient_id: string
          p_sender_id: string
          p_stream_id?: string
        }
        Returns: Json
      }
      set_user_phone: {
        Args: {
          p_country: string
          p_keep_session?: string
          p_raw: string
          p_user: string
        }
        Returns: Json
      }
      settle_deposit: {
        Args: { p_deposit_id: string }
        Returns: number
      }
      fee_setting: {
        Args: { p_key: string, p_default: number }
        Returns: number
      }
      page_wallet_transfer: {
        Args: {
          p_from_type: string
          p_from_id: string
          p_to_type: string
          p_to_id: string
          p_amount: number
          p_debit_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          p_credit_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          p_operator: string
          p_reference_id?: string
          p_metadata?: Json
        }
        Returns: number
      }
      request_withdrawal: {
        Args: { p_amount: number, p_method: string, p_details: Json, p_user?: string }
        Returns: string
      }
      resolve_withdrawal: {
        Args: { p_id: string, p_status: string, p_note?: string | null, p_admin?: string }
        Returns: undefined
      }
      slugify_username: {
        Args: { p: string }
        Returns: string
      }
      start_phone_verification: {
        Args: { p_token: string; p_user: string }
        Returns: Json
      }
      start_stream_match: {
        Args: { p_actor_id: string; p_match_id: string }
        Returns: string
      }
      sync_stream_viewer_counts: {
        Args: { p_stream_id: string }
        Returns: number
      }
      transfer_pewgift: {
        Args: {
          p_amount: number
          p_credit_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          p_debit_type: Database["public"]["Enums"]["wallet_transaction_ledger_type"]
          p_metadata?: Json
          p_recipient_id: string
          p_reference_id?: string
          p_sender_id: string
        }
        Returns: number
      }
      unique_username: {
        Args: { p_base: string; p_user: string }
        Returns: string
      }
      update_user_role: {
        Args: { new_role: string; target_user_id: string }
        Returns: undefined
      }
      user_storage_used: {
        Args: { p_user_id: string }
        Returns: number
      }
      username_is_free: {
        Args: { p_user: string; p_username: string }
        Returns: boolean
      }
    }
    Enums: {
      page_role: "OWNER" | "MANAGER" | "MODERATOR"
      ad_action_type: "IMPRESSION" | "CLICK"
      ad_billing_type_mode: "CPC" | "CPM"
      ad_campaign_lifecycle_status:
        | "PENDING_REVIEW"
        | "ACTIVE"
        | "PAUSED"
        | "COMPLETED"
        | "BUDGET_EXHAUSTED"
      ad_campaign_status:
        | "DRAFT"
        | "PENDING_REVIEW"
        | "ACTIVE"
        | "PAUSED"
        | "COMPLETED"
      call_lifecycle_status:
        | "RINGING"
        | "CONNECTED"
        | "MISSED"
        | "REJECTED"
        | "DISCONNECTED"
      call_type_mode: "AUDIO" | "VIDEO"
      deposit_route:
        | "CARD"
        | "PSP"
        | "BANK_TRANSFER"
        | "CRYPTO"
        | "P2P"
        | "SUPPORT_AGENT"
      deposit_state:
        | "PENDING"
        | "AWAITING_PAYMENT"
        | "SETTLED"
        | "FAILED"
        | "REFUNDED"
      escrow_contract_state:
        | "PROPOSED"
        | "FUNDED"
        | "DISPUTED"
        | "COMPLETED"
        | "REFUNDED"
      escrow_lifecycle_status:
        | "HELD"
        | "MILESTONE_MET"
        | "RELEASED"
        | "DISPUTED"
        | "REFUNDED"
      escrow_milestone_state: "PENDING" | "RELEASE_REQUESTED" | "RELEASED"
      escrow_status:
        | "created"
        | "funded"
        | "confirmed_delivery"
        | "released"
        | "disputed"
        | "cancelled"
        | "refunded"
      gift_tier_level: "BRONZE" | "SILVER" | "GOLD" | "PLATINUM" | "DIAMOND"
      notification_event_type:
        | "FOLLOW_RECEIVED"
        | "POST_LIKE"
        | "COMMENT_ADDED"
        | "COMMENT_REPLY"
        | "GIFT_RECEIVED"
        | "ESCROW_UPDATE"
        | "STREAM_LIVE"
        | "SYSTEM_ALERT"
        | "PAL_REQUEST"
        | "PAL_ACCEPTED"
      p2p_asset_kind: "FIAT" | "CRYPTO"
      p2p_trade_status:
        | "created"
        | "funded"
        | "disputed"
        | "released"
        | "cancelled"
      seller_method_kind: "BANK" | "CRYPTO" | "CUSTOM"
      seller_method_state: "PENDING" | "APPROVED" | "REJECTED"
      stream_broadcast_state: "PREPARING" | "LIVE" | "ENDED"
      stream_match_event_kind: "GIFT" | "TAP"
      stream_match_mode: "SOLO" | "TEAM"
      stream_match_state: "PENDING" | "LIVE" | "FINISHED" | "CANCELLED"
      transaction_category: "credit" | "debit"
      user_role: "user" | "moderator" | "admin" | "manager"
      wallet_transaction_ledger_type:
        | "DEPOSIT"
        | "WITHDRAWAL"
        | "P2P_TIPPING_SENT"
        | "P2P_TIPPING_RECEIVED"
        | "GIFT_PURCHASE"
        | "GIFT_RECOVERY_REDEEM"
        | "ESCROW_COLLATERAL_LOCK"
        | "ESCROW_MILESTONE_RELEASE"
        | "ESCROW_DISPUTE_REFUND"
        | "AD_ENGAGEMENT_REVENUE"
        | "GIFT_FEE"
        | "WITHDRAWAL_REFUND"
        | "DEPOSIT_FEE"
        | "PAGE_TRANSFER_OUT"
        | "PAGE_TRANSFER_IN"
        | "PAGE_PAYOUT"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ad_action_type: ["IMPRESSION", "CLICK"],
      ad_billing_type_mode: ["CPC", "CPM"],
      ad_campaign_lifecycle_status: [
        "PENDING_REVIEW",
        "ACTIVE",
        "PAUSED",
        "COMPLETED",
        "BUDGET_EXHAUSTED",
      ],
      ad_campaign_status: [
        "DRAFT",
        "PENDING_REVIEW",
        "ACTIVE",
        "PAUSED",
        "COMPLETED",
      ],
      call_lifecycle_status: [
        "RINGING",
        "CONNECTED",
        "MISSED",
        "REJECTED",
        "DISCONNECTED",
      ],
      call_type_mode: ["AUDIO", "VIDEO"],
      deposit_route: [
        "CARD",
        "PSP",
        "BANK_TRANSFER",
        "CRYPTO",
        "P2P",
        "SUPPORT_AGENT",
      ],
      deposit_state: [
        "PENDING",
        "AWAITING_PAYMENT",
        "SETTLED",
        "FAILED",
        "REFUNDED",
      ],
      escrow_contract_state: [
        "PROPOSED",
        "FUNDED",
        "DISPUTED",
        "COMPLETED",
        "REFUNDED",
      ],
      escrow_lifecycle_status: [
        "HELD",
        "MILESTONE_MET",
        "RELEASED",
        "DISPUTED",
        "REFUNDED",
      ],
      escrow_milestone_state: ["PENDING", "RELEASE_REQUESTED", "RELEASED"],
      escrow_status: [
        "created",
        "funded",
        "confirmed_delivery",
        "released",
        "disputed",
        "cancelled",
        "refunded",
      ],
      gift_tier_level: ["BRONZE", "SILVER", "GOLD", "PLATINUM", "DIAMOND"],
      notification_event_type: [
        "FOLLOW_RECEIVED",
        "POST_LIKE",
        "COMMENT_ADDED",
        "COMMENT_REPLY",
        "GIFT_RECEIVED",
        "ESCROW_UPDATE",
        "STREAM_LIVE",
        "SYSTEM_ALERT",
        "PAL_REQUEST",
        "PAL_ACCEPTED",
      ],
      p2p_asset_kind: ["FIAT", "CRYPTO"],
      p2p_trade_status: [
        "created",
        "funded",
        "disputed",
        "released",
        "cancelled",
      ],
      seller_method_kind: ["BANK", "CRYPTO", "CUSTOM"],
      seller_method_state: ["PENDING", "APPROVED", "REJECTED"],
      stream_broadcast_state: ["PREPARING", "LIVE", "ENDED"],
      stream_match_event_kind: ["GIFT", "TAP"],
      stream_match_mode: ["SOLO", "TEAM"],
      stream_match_state: ["PENDING", "LIVE", "FINISHED", "CANCELLED"],
      transaction_category: ["credit", "debit"],
      user_role: ["user", "moderator", "admin", "manager"],
      wallet_transaction_ledger_type: [
        "DEPOSIT",
        "WITHDRAWAL",
        "P2P_TIPPING_SENT",
        "P2P_TIPPING_RECEIVED",
        "GIFT_PURCHASE",
        "GIFT_RECOVERY_REDEEM",
        "ESCROW_COLLATERAL_LOCK",
        "ESCROW_MILESTONE_RELEASE",
        "ESCROW_DISPUTE_REFUND",
        "AD_ENGAGEMENT_REVENUE",
        "GIFT_FEE",
        "WITHDRAWAL_REFUND",
        "DEPOSIT_FEE",
        "PAGE_TRANSFER_OUT",
        "PAGE_TRANSFER_IN",
        "PAGE_PAYOUT",
      ],
    },
  },
} as const

