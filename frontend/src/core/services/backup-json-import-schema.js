/**
 * Shared backup import table order + SQLite column contracts.
 * Used by structural gate (pre-wipe) and import.service (INSERT prep)
 * so unknown / incomplete / CHECK-invalid rows cannot pass summary+ledger-id gates then fail after wipe.
 */

/** Same order as import.service TABLE_IMPORT_ORDER — keep in sync. */
export const BACKUP_IMPORT_TABLE_ORDER = Object.freeze([
  'account_groups',
  'accounts',
  'category_groups',
  'categories',
  'transactions',
  'wear_applied',
  'transaction_attachments',
  'counterparties',
  'loans',
  'loan_payments',
  'reimbursement_advances',
  'reimbursement_advance_usages',
  'reimbursements',
  'reimbursement_items',
  'reimbursement_payments',
  'reimbursement_payment_allocations',
  'budget_save_settlements',
  'budgets',
  'budget_containers',
  'budget_items',
  'savings_jars',
  'securities',
  'security_transactions',
  'credit_statements',
  'credit_repayments',
  'credit_repayment_allocations',
  'transaction_postings',
  'bank_connections',
  'bank_accounts',
  'bank_transactions',
  'bank_sync_rules',
  'app_settings',
  'deleted_log',
])

function cols(...names) {
  return Object.freeze(new Set(names))
}

function enums(map) {
  const frozen = {}
  for (const [key, values] of Object.entries(map)) {
    frozen[key] = Object.freeze([...values])
  }
  return Object.freeze(frozen)
}

/**
 * columns: every legal SQLite column for INSERT (incl. ledger_id; importer may inject it).
 * required: NOT NULL columns without DEFAULT that must be present on the row for INSERT
 *           of only listed keys to succeed. ledger_id is injected by importer — not required here.
 * enums: SQLite CHECK (... IN (...)) / discrete allowed values when the column is present
 *        (prevents gate-pass then INSERT CHECK failure, e.g. transactions.type=not_a_valid_type).
 */
export const BACKUP_IMPORT_TABLE_SCHEMA = Object.freeze({
  account_groups: {
    columns: cols(
      'ledger_id', 'id', 'name', 'type', 'sort_order', 'is_archived',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'name', 'type', 'created_at', 'updated_at']),
    enums: enums({
      type: ['cash', 'bank', 'ewallet', 'credit_card', 'other'],
    }),
  },
  accounts: {
    columns: cols(
      'ledger_id', 'id', 'group_id', 'name', 'account_type', 'account_kind',
      'allow_negative', 'opening_balance_minor', 'currency_code', 'icon',
      'credit_limit_minor', 'repayment_reminder_day',
      'statement_close_day', 'payment_due_day', 'card_last4', 'issuer',
      'sort_order', 'is_archived',
      'created_at', 'updated_at', 'deleted_at', 'include_in_assets',
      'include_in_group_statistics', 'is_settlement',
    ),
    required: Object.freeze(['id', 'group_id', 'name', 'created_at', 'updated_at']),
    enums: enums({
      account_type: ['asset', 'liability'],
      account_kind: ['cash', 'credit'],
    }),
  },
  category_groups: {
    columns: cols(
      'ledger_id', 'id', 'name', 'kind', 'sort_order', 'is_archived',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'name', 'kind', 'created_at', 'updated_at']),
    enums: enums({
      kind: ['expense', 'income', 'both'],
    }),
  },
  categories: {
    columns: cols(
      'ledger_id', 'id', 'group_id', 'name', 'kind', 'icon', 'is_budgetable',
      'sort_order', 'is_archived', 'created_at', 'updated_at', 'deleted_at',
      'default_include_in_analysis', 'default_include_in_budget', 'default_is_reimbursable',
      'system_key',
    ),
    required: Object.freeze(['id', 'group_id', 'name', 'kind', 'created_at', 'updated_at']),
    enums: enums({
      kind: ['expense', 'income', 'both'],
    }),
  },
  transactions: {
    columns: cols(
      'ledger_id', 'id', 'type', 'transfer_group_id', 'account_id', 'peer_account_id',
      'category_id', 'amount_minor', 'occurred_at', 'posted_at', 'note', 'location', 'tags_json',
      'origin_type', 'external_ref_id', 'idempotency_key', 'include_in_budget',
      'include_in_analysis', 'created_at', 'updated_at', 'deleted_at',
      'is_reimbursable', 'reimbursement_state', 'reimbursed_at', 'reimburse_target_minor',
      'created_by_user_id', 'created_by_display_name', 'updated_by_user_id',
      'updated_by_display_name',
    ),
    required: Object.freeze([
      'id', 'type', 'account_id', 'amount_minor', 'occurred_at', 'created_at', 'updated_at',
    ]),
    enums: enums({
      type: ['expense', 'income', 'adjustment', 'transfer'],
      origin_type: ['manual', 'loan_payment', 'reimbursement', 'import', 'recurring', 'refund', 'wear'],
      reimbursement_state: ['none', 'pending', 'reimbursed'],
    }),
  },
  wear_applied: {
    columns: cols(
      'idempotency_key', 'ledger_id', 'tx_id', 'applied_at',
    ),
    required: Object.freeze(['idempotency_key', 'ledger_id', 'tx_id', 'applied_at']),
  },
  transaction_attachments: {
    columns: cols(
      'ledger_id', 'id', 'transaction_id', 'file_uri', 'mime_type', 'file_size',
      'checksum', 'created_at',
    ),
    required: Object.freeze(['id', 'transaction_id', 'file_uri', 'mime_type', 'file_size', 'created_at']),
  },
  counterparties: {
    columns: cols(
      'ledger_id', 'id', 'name', 'contact_json', 'note', 'is_archived',
      'created_at', 'updated_at',
    ),
    required: Object.freeze(['id', 'name', 'created_at', 'updated_at']),
  },
  loans: {
    columns: cols(
      'ledger_id', 'id', 'counterparty_id', 'direction', 'principal_minor',
      'interest_rule_json', 'start_date', 'due_date', 'status', 'settled_at', 'note',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'counterparty_id', 'direction', 'principal_minor', 'start_date', 'status',
      'created_at', 'updated_at',
    ]),
    enums: enums({
      direction: ['lend', 'borrow'],
      status: ['active', 'partial', 'settled', 'void'],
    }),
  },
  loan_payments: {
    columns: cols(
      'ledger_id', 'id', 'loan_id', 'account_id', 'paid_at', 'amount_minor',
      'principal_component_minor', 'interest_component_minor', 'generated_tx_id',
      'generated_interest_tx_id', 'note', 'created_at', 'updated_at',
    ),
    required: Object.freeze(['id', 'loan_id', 'account_id', 'paid_at', 'amount_minor', 'created_at', 'updated_at']),
  },
  reimbursement_advances: {
    columns: cols(
      'ledger_id', 'id', 'account_id', 'source_tx_id', 'amount_minor', 'used_minor',
      'note', 'received_at', 'created_at', 'updated_at', 'deleted_at', 'category_id',
      'return_amount_minor',
    ),
    required: Object.freeze(['id', 'account_id', 'received_at', 'created_at', 'updated_at']),
  },
  reimbursement_advance_usages: {
    columns: cols(
      'ledger_id', 'id', 'advance_id', 'expense_tx_id', 'amount_minor',
      'created_at', 'updated_at',
    ),
    required: Object.freeze(['id', 'advance_id', 'expense_tx_id', 'created_at', 'updated_at']),
  },
  reimbursements: {
    columns: cols(
      'ledger_id', 'id', 'title', 'counterparty_id', 'status', 'submitted_at',
      'approved_at', 'paid_at', 'paid_tx_id', 'total_minor', 'paid_minor', 'note', 'idempotency_key',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'title', 'status', 'created_at', 'updated_at']),
    enums: enums({
      status: ['draft', 'submitted', 'in_review', 'approved', 'paid', 'rejected'],
    }),
  },
  reimbursement_items: {
    columns: cols(
      'ledger_id', 'id', 'reimbursement_id', 'source_type', 'transaction_id',
      'category_id', 'account_id', 'description', 'amount_minor', 'settled_minor', 'occurred_at',
      'attachment_uri', 'created_at', 'updated_at', 'entry_type', 'amount_manual_override',
    ),
    required: Object.freeze([
      'id', 'reimbursement_id', 'source_type', 'amount_minor', 'occurred_at',
      'created_at', 'updated_at',
    ]),
    enums: enums({
      source_type: ['transaction', 'manual', 'advance'],
      entry_type: ['expense', 'income'],
      amount_manual_override: [0, 1],
    }),
  },
  reimbursement_payments: {
    columns: cols(
      'ledger_id', 'id', 'reimbursement_id', 'account_id', 'paid_at',
      'amount_minor', 'generated_tx_id', 'note', 'created_at', 'updated_at',
    ),
    required: Object.freeze([
      'id', 'reimbursement_id', 'paid_at', 'amount_minor', 'created_at', 'updated_at',
    ]),
  },
  reimbursement_payment_allocations: {
    columns: cols(
      'ledger_id', 'id', 'payment_id', 'item_id', 'amount_minor', 'created_at', 'updated_at',
    ),
    required: Object.freeze([
      'id', 'payment_id', 'item_id', 'amount_minor', 'created_at', 'updated_at',
    ]),
  },
  budget_save_settlements: {
    columns: cols(
      'ledger_id', 'id', 'scope_type', 'scope_ref_id', 'period_key', 'source_account_id',
      'target_account_id', 'settled_amount_minor', 'status', 'transfer_group_id',
      'last_error', 'created_at', 'updated_at',
    ),
    required: Object.freeze(['id', 'scope_type', 'scope_ref_id', 'period_key', 'status', 'created_at', 'updated_at']),
    enums: enums({
      scope_type: ['budget_item_day', 'budget_item_month', 'budget_total_month'],
      status: ['settled', 'skipped_no_surplus', 'invalid_config', 'conflict', 'failed'],
    }),
  },
  budgets: {
    columns: cols(
      'ledger_id', 'id', 'month_key', 'name', 'include_transfers', 'include_loan_repayments',
      'include_reimbursed_expenses', 'created_at', 'updated_at', 'deleted_at',
      'budget_save_total_enabled', 'budget_save_total_target_account_id',
      'budget_save_total_source_account_id', 'period_key', 'period_start_date',
      'period_end_date', 'period_mode',
    ),
    required: Object.freeze(['id', 'month_key', 'created_at', 'updated_at']),
  },
  budget_containers: {
    columns: cols(
      'ledger_id', 'id', 'budget_id', 'name', 'amount_minor', 'budget_save_enabled',
      'budget_save_target_account_id', 'budget_save_source_account_id', 'sort_order',
      'created_at', 'updated_at', 'period_mode', 'surplus_mode',
    ),
    required: Object.freeze(['id', 'budget_id', 'name', 'created_at', 'updated_at']),
    enums: enums({
      surplus_mode: ['roll', 'save'],
    }),
  },
  budget_items: {
    columns: cols(
      'ledger_id', 'id', 'budget_id', 'scope_type', 'category_id', 'category_group_id',
      'amount_minor', 'sort_order', 'created_at', 'updated_at', 'amount_mode',
      'day_rule_unit', 'day_rule_values_json', 'budget_save_enabled',
      'budget_save_target_account_id', 'budget_save_source_account_id', 'budget_container_id',
    ),
    required: Object.freeze(['id', 'budget_id', 'scope_type', 'amount_minor', 'created_at', 'updated_at']),
    enums: enums({
      scope_type: ['category', 'group'],
      amount_mode: ['fixed', 'daily_average'],
      day_rule_unit: ['none', 'weekday', 'monthday'],
    }),
  },
  savings_jars: {
    columns: cols(
      'ledger_id', 'account_id', 'goal_type', 'target_amount_minor', 'created_at', 'updated_at',
      'auto_save_source_account_id', 'auto_save_amount_minor', 'auto_save_interval_value',
      'auto_save_interval_unit', 'auto_save_start_date', 'auto_save_charge_day', 'auto_save_paused',
    ),
    required: Object.freeze(['account_id', 'created_at', 'updated_at']),
    enums: enums({
      goal_type: ['open', 'target'],
    }),
  },
  securities: {
    columns: cols(
      'ledger_id', 'id', 'symbol', 'name', 'market', 'asset_class', 'currency_code',
      'include_in_assets', 'manual_price_minor', 'manual_price_at', 'price_source',
      'sort_order', 'is_archived', 'settlement_account_id', 'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'symbol', 'name', 'created_at', 'updated_at']),
    enums: enums({
      asset_class: ['stock', 'etf'],
    }),
  },
  security_transactions: {
    columns: cols(
      'ledger_id', 'id', 'security_id', 'type', 'occurred_at', 'quantity', 'price_minor',
      'fee_minor', 'fee_mode', 'record_mode', 'principal_minor', 'proceeds_minor',
      'settle_at', 'settlement_status', 'confirmed_at',
      'cash_account_id', 'cash_principal_tx_id', 'cash_pnl_tx_id',
      'source_buy_tx_id',
      'note', 'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'security_id', 'type', 'occurred_at', 'quantity', 'price_minor',
      'created_at', 'updated_at',
    ]),
    enums: enums({
      type: ['buy', 'sell'],
      fee_mode: ['into_cost', 'from_proceeds'],
      record_mode: ['position', 'funds'],
      settlement_status: ['scheduled', 'confirmed', 'cancelled'],
    }),
  },
  credit_statements: {
    columns: cols(
      'ledger_id', 'id', 'account_id', 'period_start_inclusive', 'period_end_exclusive',
      'status', 'closing_balance_minor', 'due_on', 'closed_at', 'closing_hash', 'close_token',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'account_id', 'period_start_inclusive', 'period_end_exclusive', 'status',
      'created_at', 'updated_at',
    ]),
    enums: enums({
      status: ['open', 'closed'],
    }),
  },
  credit_repayments: {
    columns: cols(
      'ledger_id', 'id', 'account_id', 'source_account_id', 'amount_minor', 'paid_at',
      'transfer_group_id', 'idempotency_key', 'note', 'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'account_id', 'source_account_id', 'amount_minor', 'paid_at', 'idempotency_key',
      'created_at', 'updated_at',
    ]),
  },
  credit_repayment_allocations: {
    columns: cols(
      'ledger_id', 'id', 'repayment_id', 'statement_id', 'amount_minor',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'repayment_id', 'statement_id', 'amount_minor', 'created_at', 'updated_at',
    ]),
  },
  transaction_postings: {
    columns: cols(
      'ledger_id', 'id', 'transaction_id', 'role', 'account_id', 'category_id', 'amount_minor',
      'statement_id', 'include_in_budget', 'include_in_analysis',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze([
      'id', 'transaction_id', 'role', 'amount_minor', 'created_at', 'updated_at',
    ]),
    enums: enums({
      role: ['expense_accrual', 'card_liability', 'cash_transfer', 'fee', 'adjustment', 'reversal'],
    }),
  },
  bank_connections: {
    columns: cols(
      'ledger_id', 'id', 'provider', 'provider_connection_id', 'status', 'user_label',
      'last_sync_at', 'sync_cursor', 'last_sync_status', 'last_error',
      'last_attempt_at', 'last_full_success_at', 'auto_import_enabled',
      'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'provider', 'provider_connection_id', 'created_at', 'updated_at']),
    enums: enums({
      status: ['active', 'revoked', 'error'],
      last_sync_status: ['idle', 'ok', 'error'],
    }),
  },
  bank_accounts: {
    columns: cols(
      'ledger_id', 'id', 'connection_id', 'provider_account_id', 'account_mask',
      'account_name', 'account_type', 'currency', 'enabled', 'user_label',
      'mapped_account_id', 'last_success_sync_at', 'sync_cursor', 'last_sync_status',
      'last_error', 'created_at', 'updated_at', 'deleted_at',
    ),
    required: Object.freeze(['id', 'connection_id', 'provider_account_id', 'account_name', 'created_at', 'updated_at']),
    enums: enums({
      last_sync_status: ['idle', 'ok', 'error'],
    }),
  },
  bank_transactions: {
    columns: cols(
      'ledger_id', 'id', 'connection_id', 'bank_account_id', 'provider_transaction_id',
      'posted_at', 'amount_minor', 'currency', 'description', 'merchant', 'status',
      'seen_in_app', 'imported', 'imported_txn_id', 'raw_json', 'first_seen_at',
      'last_seen_at', 'created_at', 'updated_at', 'transaction_type', 'note', 'summary',
      'balance_minor', 'identity_scheme',
    ),
    required: Object.freeze([
      'id', 'connection_id', 'bank_account_id', 'provider_transaction_id', 'posted_at',
      'amount_minor', 'first_seen_at', 'last_seen_at', 'created_at', 'updated_at',
    ]),
    enums: enums({
      status: ['pending', 'posted', 'reversed'],
    }),
  },
  bank_sync_rules: {
    columns: cols(
      'ledger_id', 'connection_id', 'direction', 'exclude_keywords_json', 'min_amount_minor',
      'include_pending', 'lookback_days', 'updated_at',
    ),
    required: Object.freeze(['connection_id', 'updated_at']),
    enums: enums({
      direction: ['all', 'income', 'expense'],
    }),
  },
  app_settings: {
    columns: cols('ledger_id', 'key', 'value_json', 'updated_at'),
    required: Object.freeze(['key', 'value_json', 'updated_at']),
  },
  deleted_log: {
    columns: cols('id', 'ledger_id', 'table_name', 'row_pk', 'payload_json', 'deleted_at'),
    required: Object.freeze(['table_name', 'row_pk', 'payload_json', 'deleted_at']),
  },
})

export function toSafeSqlIdentifier(identifier, tableName) {
  const value = String(identifier ?? '').trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error(`表 ${tableName} 欄位名稱不合法：${value}`)
  }
  return value
}

export function objectToInsertSql(tableName, row) {
  const keys = Object.keys(row).map((key) => toSafeSqlIdentifier(key, tableName))
  if (!keys.length) {
    throw new Error(`表 ${tableName} 缺少欄位資料`)
  }
  const placeholders = keys.map(() => '?').join(', ')
  const sql = `INSERT INTO ${tableName} (${keys.join(', ')}) VALUES (${placeholders});`
  const values = keys.map((key) => row[key])
  return { sql, values }
}

function isMissingRequiredValue(value) {
  return value === undefined || value === null || value === ''
}

function assertRowEnumConstraints(tableName, schema, row) {
  const enumMap = schema?.enums
  if (!enumMap || typeof enumMap !== 'object') return

  for (const [column, allowed] of Object.entries(enumMap)) {
    if (!(column in row) || isMissingRequiredValue(row[column])) {
      // Absent values rely on SQLite DEFAULT or required-field checks; only present values are gated.
      continue
    }
    const value = row[column]
    if (!allowed.includes(value)) {
      throw new Error(`表 ${tableName} 欄位 ${column} 值不符合約束：${value}`)
    }
  }
}

/**
 * Prove sanitized ledger payload rows can be turned into SQLite INSERTs
 * without unknown columns, missing NOT-NULL-without-default fields, or CHECK enum violations.
 * Does not touch the database.
 */
export function assertImportTableRowsInsertable(sanitizedPayload) {
  const tables = sanitizedPayload?.tables && typeof sanitizedPayload.tables === 'object'
    ? sanitizedPayload.tables
    : {}

  for (const tableName of BACKUP_IMPORT_TABLE_ORDER) {
    const rows = Array.isArray(tables[tableName]) ? tables[tableName] : []
    const schema = BACKUP_IMPORT_TABLE_SCHEMA[tableName]
    if (!schema) {
      throw new Error(`表 ${tableName} 缺少匯入 schema 合約`)
    }

    for (let index = 0; index < rows.length; index += 1) {
      const sourceRow = rows[index]
      if (!sourceRow || typeof sourceRow !== 'object' || Array.isArray(sourceRow)) {
        throw new Error(`表 ${tableName} 第 ${index + 1} 筆資料格式無效`)
      }

      // Mirror importer: inject ledger_id for INSERT prep (may already exist).
      const row = { ...sourceRow, ledger_id: sourceRow.ledger_id || 'gate_ledger_probe' }
      if (tableName === 'deleted_log') {
        delete row.id
      }

      const keys = Object.keys(row)
      if (!keys.length) {
        throw new Error(`表 ${tableName} 缺少欄位資料`)
      }

      for (const key of keys) {
        toSafeSqlIdentifier(key, tableName)
        if (!schema.columns.has(key)) {
          throw new Error(`表 ${tableName} 含不存在的欄位：${key}`)
        }
      }

      for (const required of schema.required) {
        if (isMissingRequiredValue(row[required])) {
          throw new Error(`表 ${tableName} 缺少必要欄位：${required}`)
        }
      }

      assertRowEnumConstraints(tableName, schema, row)

      // Same SQL shape the formal importer would build.
      objectToInsertSql(tableName, row)
    }
  }
}
