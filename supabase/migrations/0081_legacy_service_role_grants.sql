-- Earlier migrations relied on Supabase's former default table grants. New projects may
-- create these tables without service_role privileges; BYPASSRLS does not bypass table ACLs.
-- Restore repository CRUD access only for the legacy tables that omitted explicit grants.
-- Do not change browser-role access, default privileges, or newer restricted Gmail tables.
begin;

grant select, insert, update, delete on table
  public.activity_timeline,
  public.add_ons,
  public.application_carrier_forms,
  public.application_dependents,
  public.application_requirements,
  public.applications,
  public.audit_logs,
  public.claim_requirements,
  public.claims,
  public.clients,
  public.commission_rates,
  public.commissions,
  public.communication_library_documents,
  public.communications,
  public.dependents,
  public.discount_rules,
  public.document_library,
  public.documents,
  public.email_templates,
  public.external_contacts,
  public.external_coverage,
  public.group_accounts,
  public.group_members,
  public.integration_settings,
  public.message_templates,
  public.payment_channels,
  public.payments,
  public.plan_options,
  public.policies,
  public.premium_tables,
  public.product_versions,
  public.products,
  public.reference_counters,
  public.referrals,
  public.relationship_activities,
  public.relationship_event_types,
  public.renewals,
  public.required_document_items,
  public.required_document_templates,
  public.tasks,
  public.travel_request_requirements,
  public.travel_requests,
  public.travelers,
  public.users,
  public.workflow_instances,
  public.workflow_steps,
  public.workflow_templates
to service_role;

commit;
