# Runbook — National ID key rotation and erasure retention

Covers plan §1.8 (retention/erasure matrix) and §1.9 (key rotation).

## 1. Encryption key rotation (background, no outage)

Ciphertext carries its key version (`v<n>.<iv>.<ciphertext>`) and every row tracks
it in `*_national_id_keyver`. Decryption uses the version named by the row, so
both keys are live during a rotation and no row becomes unreadable.

1. Add the new secret `NATIONAL_ID_ENC_KEY_V2` (64 random chars). Do not remove v1.
2. Set `NATIONAL_ID_KEY_VERSION=2`. From this moment new writes seal with v2.
3. Let the daily tick run. The `national_id_key_rotation` job re-encrypts up to
   500 rows per table per run and records progress in `job_runs`.
4. Check the backlog until it is zero for every table:
   ```sql
   select count(*) from public.students where national_id_enc is not null and national_id_keyver < 2;
   select count(*) from public.admissions where applicant_national_id_enc is not null and applicant_national_id_keyver < 2;
   select count(*) from public.instructor_applications where national_id_enc is not null and national_id_keyver < 2;
   ```
5. Only then delete `NATIONAL_ID_ENC_KEY`'s old value.

Re-encryption preserves the normalised value, so `*_national_id_hash`, its unique
index, and `*_national_id_last4` are untouched. A row that fails to re-encrypt is
logged (`national_id.rotation_row_failed`) and retried next run; it never aborts
the batch.

**Rollback:** set `NATIONAL_ID_KEY_VERSION` back to 1 and keep both secrets. Rows
already on v2 stay readable; new writes return to v1.

## 2. HMAC key rotation (planned outage — not a background job)

Rotating `NATIONAL_ID_HMAC_KEY` invalidates every stored fingerprint and the
unique indexes built on them. This is a maintenance window: pause admissions and
enrollment writes, recompute every hash from the decrypted value, rebuild the
indexes, then resume. There is deliberately no job for this.

## 3. Erasure vs retention

`executeErasure` always erases behavioural and credential data (sessions, MFA
recovery codes, notifications, AI history, user-owned storage). The national ID
is conditional, decided by `src/lib/gdpr-retention.ts`:

| Subject state       | Identifier kept for | Basis                                            |
| ------------------- | ------------------- | ------------------------------------------------ |
| No student record   | erase now           | nothing to retain                                |
| Applicant pending   | erase now           | decision not yet made                            |
| Applicant rejected  | 1 year              | appeal window on the admission decision          |
| Applicant withdrawn | 1 year              | appeal window on the admission decision          |
| Enrolled            | 10 years            | active academic record, degree verifiability     |
| Graduated           | 50 years            | lifetime degree and transcript verification      |
| Dismissed           | 10 years            | disciplinary record and re-admission checks      |

Reference date is the student record's last update, falling back to creation.

A refusal is **documented, not silent**: the request metadata and the
`gdpr.erasure.executed` audit row both record `retention` (state, basis, the date
erasure becomes lawful) and `refused: ["student_national_id"]`, and the subject's
notification states the retention date.

**Limitation, stated plainly:** there is one key per version, not per subject, so
crypto-shredding is unavailable. Erasure nulls the ciphertext column. Plaintext
may remain recoverable inside the database backup/PITR window until it rolls over.
