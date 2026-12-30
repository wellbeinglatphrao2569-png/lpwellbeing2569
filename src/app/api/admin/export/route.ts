import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import * as XLSX from 'xlsx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** แปลง Date/ISO เป็น YYYY-MM-DD (ไทย) */
function toDay(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (!s) return '';
  // ถ้าเป็น ISO datetime → เอาแค่วัน
  return s.slice(0, 10);
}

/** คำนวณอายุ (ปี) จากวันเกิด */
function ageYears(birth: unknown): number | null {
  if (!birth) return null;
  const d = new Date(String(birth).slice(0, 10) + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let y = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) y--;
  return y < 0 ? null : y;
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }
  const sb = getSupabase()!;

  // ตรวจสิทธิ์ Admin
  const userId = (req.headers.get('x-user-id') || req.nextUrl.searchParams.get('uid') || '').trim();
  if (!userId) {
    return NextResponse.json({ error: 'ต้องระบุผู้ใช้งาน (x-user-id)' }, { status: 401 });
  }
  const { data: actor, error: actorErr } = await sb
    .from('users')
    .select('user_id, role, full_name')
    .eq('user_id', userId)
    .maybeSingle();
  if (actorErr || !actor || String((actor as { role: string }).role) !== 'Admin') {
    return NextResponse.json({ error: 'เฉพาะ Admin เท่านั้นที่ส่งออกข้อมูลได้' }, { status: 403 });
  }

  // ดึงข้อมูลทุกตาราง (paginated สำหรับตารางใหญ่)
  async function dump(table: string, orderBy?: string | null): Promise<Record<string, unknown>[]> {
    const all: Record<string, unknown>[] = [];
    let from = 0;
    const size = 1000;
    while (true) {
      let q = sb.from(table).select('*');
      if (orderBy) q = q.order(orderBy, { ascending: true });
      const { data, error } = await q.range(from, from + size - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      if (!data || data.length === 0) break;
      all.push(...(data as Record<string, unknown>[]));
      if (data.length < size) break;
      from += size;
    }
    return all;
  }

  let users: Record<string, unknown>[] = [];
  let steps: Record<string, unknown>[] = [];
  let sweet: Record<string, unknown>[] = [];
  let baseline: Record<string, unknown>[] = [];
  let weightAfter: Record<string, unknown>[] = [];
  let health: Record<string, unknown>[] = [];
  let project: Record<string, unknown>[] = [];
  let googleFit: Record<string, unknown>[] = [];

  try {
    [users, steps, sweet, baseline, weightAfter, health, project, googleFit] = await Promise.all([
      dump('users', 'created_at'),
      dump('steps_log', 'date_thai'),
      dump('sweet_free', 'wednesday_date'),
      dump('baseline_records', 'recorded_at'),
      dump('weight_after_records', 'recorded_at'),
      dump('health_records', 'created_at').catch(() => [] as Record<string, unknown>[]),
      dump('project_settings', null).catch(() => [] as Record<string, unknown>[]),
      dump('google_fit_links', null).catch(() => [] as Record<string, unknown>[]),
    ]);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }

  // สร้าง workbook
  const wb = XLSX.utils.book_new();

  // 1) Users (ข้อมูลบุคลากร — ลบ password/token ออก)
  const userRows = users.map((u) => ({
    User_ID: u.user_id,
    Prefix: u.prefix,
    Full_Name: u.full_name,
    First_Name: u.first_name,
    Last_Name: u.last_name,
    Nickname: u.nickname,
    Position: u.position,
    Department: u.department,
    Birth_Date: toDay(u.birth_date),
    Age_Years: ageYears(u.birth_date),
    Gender: u.gender,
    LGBTQ_Identity: u.lgbtq_identity,
    Weight_kg: u.weight_kg,
    Height_cm: u.height_cm,
    BMI_Value: u.bmi_value,
    Waist_Inch: u.waist_inch,
    Role: u.role,
    Total_Points: u.total_points,
    Level: u.level,
    Personnel_ID: u.personnel_id,
    Registration_Status: u.registration_status,
    Activities: u.activities,
    Step_Record_Mode: u.step_record_mode,
    Created_By: u.created_by,
    Created_Date: toDay(u.created_date),
    Created_At: u.created_at,
  }));
  const wsUsers = XLSX.utils.json_to_sheet(userRows);
  XLSX.utils.book_append_sheet(wb, wsUsers, 'Users');

  // 2) Steps_Log (จำนวนก้าว)
  const stepRows = steps.map((s) => ({
    Record_ID: s.record_id,
    User_ID: s.user_id,
    Date_Thai: toDay(s.date_thai),
    Steps_Count: s.steps_count,
    Submitted_Steps: s.submitted_steps,
    Record_Method: s.record_method,
    Status: s.status,
    Week_Number: s.week_number,
    AI_Steps: s.ai_steps,
    AI_Confidence: s.ai_confidence,
    Date_Match: s.date_match,
    Alert_Flag: s.alert_flag,
    Alert_Reason: s.alert_reason,
    Auditor_ID: s.auditor_id,
    Reviewed_At: s.reviewed_at,
    Recorded_At: s.recorded_at,
    Reject_Reason: s.reject_reason,
    Notes: s.notes,
  }));
  const wsSteps = XLSX.utils.json_to_sheet(stepRows);
  XLSX.utils.book_append_sheet(wb, wsSteps, 'Steps_Log');

  // 3) Sweet_Free (งดน้ำหวาน)
  const sweetRows = sweet.map((s) => ({
    Entry_ID: s.entry_id,
    User_ID: s.user_id,
    Wednesday_Date: toDay(s.wednesday_date),
    Status: s.status,
    Logged_By: s.logged_by,
    Reason: s.reason,
    Recorded_At: s.recorded_at,
  }));
  const wsSweet = XLSX.utils.json_to_sheet(sweetRows);
  XLSX.utils.book_append_sheet(wb, wsSweet, 'Sweet_Free');

  // 4) Baseline (น้ำหนักตั้งต้น)
  const baselineRows = baseline.map((b) => ({
    Record_ID: b.record_id,
    User_ID: b.user_id,
    Weight_kg: b.weight_kg,
    Height_cm: b.height_cm,
    BMI_Value: b.bmi_value,
    Source: b.source,
    Recorded_At: b.recorded_at,
  }));
  const wsBaseline = XLSX.utils.json_to_sheet(baselineRows);
  XLSX.utils.book_append_sheet(wb, wsBaseline, 'Baseline');

  // 5) Weight_After (ชั่งหลังโครงการ)
  const waRows = weightAfter.map((w) => ({
    Record_ID: w.record_id,
    User_ID: w.user_id,
    Weight_kg: w.weight_kg,
    Height_cm: w.height_cm,
    BMI_Value: w.bmi_value,
    Recorded_At: w.recorded_at,
  }));
  const wsWA = XLSX.utils.json_to_sheet(waRows);
  XLSX.utils.book_append_sheet(wb, wsWA, 'Weight_After');

  // 6) Health_Records (ถ้ามี)
  if (health.length > 0) {
    const healthRows = health.map((h) => ({
      ID: h.id,
      ID_Card: h.id_card,
      Fullname: h.fullname,
      Weight: h.weight,
      BMI: h.bmi,
      Step_Count: h.step_count,
      Image_Drive_ID: h.image_drive_id,
      Created_At: h.created_at,
    }));
    const wsHealth = XLSX.utils.json_to_sheet(healthRows);
    XLSX.utils.book_append_sheet(wb, wsHealth, 'Health_Records');
  }

  // 7) Google_Fit_Links (ไม่รวม token เพื่อความปลอดภัย)
  if (googleFit.length > 0) {
    const gfRows = googleFit.map((g) => ({
      User_ID: g.user_id,
      Google_Email: g.google_email,
      Linked_At: g.linked_at,
      Updated_At: g.updated_at,
    }));
    const wsGF = XLSX.utils.json_to_sheet(gfRows);
    XLSX.utils.book_append_sheet(wb, wsGF, 'Google_Fit_Links');
  }

  // 8) Project_Settings
  if (project.length > 0) {
    const wsProj = XLSX.utils.json_to_sheet(project);
    XLSX.utils.book_append_sheet(wb, wsProj, 'Project_Settings');
  }

  // 9) Summary รายบุคคล (สำหรับคำนวณสถิติ)
  const userById = new Map(users.map((u) => [String(u.user_id), u]));
  const stepsByUser = new Map<string, { count: number; total: number; dates: Set<string> }>();
  for (const s of steps) {
    const uid = String(s.user_id || '');
    if (!uid) continue;
    if (!stepsByUser.has(uid)) stepsByUser.set(uid, { count: 0, total: 0, dates: new Set() });
    const agg = stepsByUser.get(uid)!;
    agg.count += 1;
    agg.total += Number(s.steps_count) || 0;
    if (s.date_thai) agg.dates.add(toDay(s.date_thai));
  }
  const sweetByUser = new Map<string, { total: number; kept: number; failed: number }>();
  for (const s of sweet) {
    const uid = String(s.user_id || '');
    if (!uid) continue;
    if (!sweetByUser.has(uid)) sweetByUser.set(uid, { total: 0, kept: 0, failed: 0 });
    const agg = sweetByUser.get(uid)!;
    agg.total += 1;
    const st = s.status;
    const isKept = st === true || String(st).toLowerCase() === 'true' || st === 1 || String(st) === '1';
    if (isKept) agg.kept += 1;
    else agg.failed += 1;
  }
  const baselineByUser = new Map<string, Record<string, unknown>>();
  for (const b of baseline) {
    const uid = String(b.user_id || '');
    if (uid && !baselineByUser.has(uid)) baselineByUser.set(uid, b);
  }
  const waByUser = new Map<string, Record<string, unknown>>();
  // เก็บค่าล่าสุด (recorded_at ล่าสุด)
  for (const w of weightAfter) {
    const uid = String(w.user_id || '');
    if (!uid) continue;
    const prev = waByUser.get(uid);
    if (!prev || String(w.recorded_at || '') > String(prev.recorded_at || '')) {
      waByUser.set(uid, w);
    }
  }

  const summaryRows = users.map((u) => {
    const uid = String(u.user_id || '');
    const st = stepsByUser.get(uid);
    const sw = sweetByUser.get(uid);
    const bl = baselineByUser.get(uid);
    const wa = waByUser.get(uid);
    const acts = String(u.activities || '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    return {
      User_ID: uid,
      Full_Name: u.full_name,
      Department: u.department,
      Gender: u.gender,
      Age_Years: ageYears(u.birth_date),
      Birth_Date: toDay(u.birth_date),
      Activities: u.activities,
      Activity_Sweet_Free: acts.includes('sweet_free') ? 'Y' : '',
      Activity_Steps: acts.includes('steps') ? 'Y' : '',
      Activity_Training: acts.includes('training') ? 'Y' : '',
      Height_cm: u.height_cm,
      Weight_Profile_kg: u.weight_kg,
      BMI_Profile: u.bmi_value,
      Baseline_Weight_kg: bl?.weight_kg ?? '',
      Baseline_Height_cm: bl?.height_cm ?? '',
      Baseline_BMI: bl?.bmi_value ?? '',
      Latest_WeightAfter_kg: wa?.weight_kg ?? '',
      Latest_WeightAfter_Height_cm: wa?.height_cm ?? '',
      Latest_WeightAfter_BMI: wa?.bmi_value ?? '',
      Latest_WeightAfter_Date: toDay(wa?.recorded_at),
      Steps_Record_Count: st?.count ?? 0,
      Steps_Total: st?.total ?? 0,
      Steps_Distinct_Days: st?.dates.size ?? 0,
      SweetFree_Record_Count: sw?.total ?? 0,
      SweetFree_Kept_Count: sw?.kept ?? 0,
      SweetFree_Failed_Count: sw?.failed ?? 0,
      Registration_Status: u.registration_status,
      Role: u.role,
    };
  });
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary_PerUser');

  // เขียนไฟล์เป็น buffer
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `lpwellbeing_raw_export_${stamp}.xlsx`;

  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
