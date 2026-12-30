'use client';
import { useState } from 'react';
import GlassCard from '@/components/ui/GlassCard';
import ResultPopup from '@/components/ui/ResultPopup';
import { useAuth } from '@/hooks/useAuth';

export default function AdminExportPage() {
  const { isLoggedIn, isAdmin, user } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [resultPopup, setResultPopup] = useState<{type:'success'|'error', title:string, message:string}|null>(null);

  async function handleExport() {
    if (!user) return;
    setExporting(true);
    try {
      const res = await fetch('/api/admin/export', { headers: { 'x-user-id': String(user.User_ID) } });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setResultPopup({ type: 'error', title: 'ส่งออกไม่สำเร็จ', message: (data as { error?: string })?.error || `HTTP ${res.status}` });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cd = res.headers.get('content-disposition') || '';
      const m = /filename="?([^";]+)"?/.exec(cd);
      a.download = m ? m[1] : 'lpwellbeing_raw_export.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setResultPopup({ type: 'success', title: 'ส่งออกสำเร็จ', message: 'ดาวน์โหลดไฟล์ Excel แล้ว' });
    } catch (e) {
      setResultPopup({ type: 'error', title: 'ส่งออกไม่สำเร็จ', message: String(e) });
    } finally {
      setExporting(false);
    }
  }

  if (!isLoggedIn) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="p-8 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-center">
          <span className="material-symbols-outlined text-4xl text-amber-500">lock</span>
          <p className="font-bold text-gray-900 dark:text-white mt-2">ต้องเข้าสู่ระบบก่อน</p>
          <p className="text-sm text-gray-500 mt-1">หน้านี้สำหรับเจ้าหน้าที่ นสส. เท่านั้น — กรุณาเข้าสู่ระบบก่อน</p>
          <a href="/login" className="inline-flex mt-4 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold">ไปหน้าเข้าสู่ระบบ</a>
        </div>
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="p-8 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-center">
          <span className="material-symbols-outlined text-4xl text-red-500">block</span>
          <p className="font-bold text-gray-900 dark:text-white mt-2">ไม่มีสิทธิ์เข้าถึง</p>
          <p className="text-sm text-gray-500 mt-1">หน้านี้สำหรับเจ้าหน้าที่ นสส. (Admin) เท่านั้น</p>
          <a href="/dashboard" className="inline-flex mt-4 px-5 py-2.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-semibold">กลับไปแดชบอร์ด</a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">ส่งออกข้อมูลดิบทั้งหมด</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">สร้างไฟล์ Excel (.xlsx) รวมข้อมูลดิบทั้งหมดในฐานข้อมูล ณ ขณะนี้</p>
      </div>

      <GlassCard className="p-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="material-symbols-outlined text-emerald-600 text-2xl">table_view</span>
          <h3 className="font-bold text-gray-900 dark:text-white text-lg">ส่งออกข้อมูลดิบทั้งหมด (Excel)</h3>
        </div>
        <p className="text-xs text-gray-500 mt-1">สร้างไฟล์ .xlsx ณ ขณะนี้ รวมข้อมูลผู้ใช้, ก้าวเดิน, งดน้ำหวาน, น้ำหนักตั้งต้น/หลังโครงการ, กิจกรรม และสรุปรายบุคคล — เฉพาะ Admin</p>
        <div className="mt-4">
          <button onClick={handleExport} disabled={exporting} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm disabled:opacity-50 flex items-center gap-2">
            {exporting ? <><span className="loading loading-spinner loading-xs"></span> กำลังสร้างไฟล์...</> : <><span className="material-symbols-outlined text-lg">download</span> ดาวน์โหลดไฟล์ Excel</>}
          </button>
        </div>
      </GlassCard>

      {resultPopup && <ResultPopup open={!!resultPopup} type={resultPopup.type} title={resultPopup.title} message={resultPopup.message} onClose={()=> setResultPopup(null)} />}
    </div>
  );
}
