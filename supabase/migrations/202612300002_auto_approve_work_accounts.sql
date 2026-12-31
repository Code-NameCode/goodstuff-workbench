-- Email ownership is still required by work_private.allowed().
-- Preserve suspension and administrator settings for existing accounts.
alter table work_private.accounts alter column approved set default true;
update work_private.accounts set approved=true, updated_at=now() where not approved;
