-- Preparation template only. No roles, grants, connection or database operation has been executed.
-- Run only in the approved setup with separately provisioned non-owner roles; retain public revocations from Database design.
-- Runtime and recovery operators must not share a login. Recovery receives no acquire/freeze, direct writes or schema CREATE.
GRANT USAGE ON SCHEMA erp_coord TO erp_coord_recovery;
GRANT SELECT ON erp_coord.operation_journal, erp_coord.transaction_locks TO erp_coord_recovery;
GRANT EXECUTE ON FUNCTION erp_coord.recover(uuid,uuid,uuid,text),
 erp_coord.progress(uuid,uuid,text,text,text,text,text),
 erp_coord.finish(uuid,uuid,text,text,text) TO erp_coord_recovery;

-- Read-only independent operator observation. Bind $1 to the original operation UUID.
SELECT j.operation_id, j.operation_kind, j.principal_scope, j.request_fingerprint,
 j.status, j.expected_plan, j.steps, j.result_ref, j.error_code, j.recovery_history,
 l.execution_token, l.acquired_at
FROM erp_coord.operation_journal AS j
LEFT JOIN erp_coord.transaction_locks AS l ON l.operation_id=j.operation_id AND l.lock_key='ERP_GLOBAL'
WHERE j.operation_id=$1::uuid;

-- These are individual bound statements, not a script to run automatically.
-- Only after the manual procedure proves original/children/provider quiescence, original binding and evidence retention:
-- SELECT erp_coord.recover($1::uuid,$2::uuid,$3::uuid,$4::text);
-- For an independently confirmed original effect, or definitive non-effect (never absence alone):
-- SELECT erp_coord.progress($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::text);
-- Finish only after every frozen step and all business invariants are positively reconciled:
-- SELECT erp_coord.finish($1::uuid,$2::uuid,$3::text,$4::text,$5::text);
