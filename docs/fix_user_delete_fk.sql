-- ============================================
-- Fix: delete user gagal 23503 (steps_log_auditor_id_fkey)
-- รันใน Supabase SQL Editor ครั้งเดียว
-- เปลี่ยน FK ของผู้อนุมัติ/ผู้บันทึกเป็น ON DELETE SET NULL
-- ============================================

alter table public.steps_log
  drop constraint if exists steps_log_auditor_id_fkey;

alter table public.steps_log
  add constraint steps_log_auditor_id_fkey
  foreign key (auditor_id) references public.users(user_id)
  on delete set null;

alter table public.sweet_free
  drop constraint if exists sweet_free_logged_by_fkey;

alter table public.sweet_free
  add constraint sweet_free_logged_by_fkey
  foreign key (logged_by) references public.users(user_id)
  on delete set null;
