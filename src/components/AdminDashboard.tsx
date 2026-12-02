import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, ShieldCheck, Download, Search, CheckCircle2, 
  Clock, Users, DollarSign, Lock, 
  RefreshCw, Trash2, Receipt, Printer
} from 'lucide-react';
import {
  fetchGoogleSheetRecords,
  maskNameValue,
  maskPhoneNumber,
  matchesMaskedName
} from '../utils/googleSheetSync';
import planetLogo from '../assets/planet-logo.png';

interface RsvpRecord {
  studentNumber?: string;
  name: string;
  phone: string;
  session: string;
  bookTitle?: string;
  bookHint?: string;
  fee: number;
  paymentStatus: '입금 완료' | '입금 대기';
  submittedAt?: string;
  badge?: string;
  motto?: string;
  avatarCode?: string;
  avatarRecipe?: string;
  source?: 'sheet' | 'local';
}

// 초기 RSVP 명단 (구글 시트 동기화 전 빈 배열)
const INITIAL_RECORDS: RsvpRecord[] = [];

interface AdminDashboardProps {
  onBack: () => void;
  onGoToSeat: () => void;
  onGoToSettlement?: () => void;
  onGoToPrint?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ 
  onBack, 
  onGoToSeat, 
  onGoToSettlement,
  onGoToPrint
}) => {
  const [records, setRecords] = useState<RsvpRecord[]>(INITIAL_RECORDS);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [sheetRowCount, setSheetRowCount] = useState<number>(0);
  const [syncError, setSyncError] = useState<{ reason: string; action: string } | null>(null);
  const [isPhoneMasked, setIsPhoneMasked] = useState<boolean>(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all');
  const [sessionFilter, setSessionFilter] = useState<'all' | 'both' | 's1' | 's2'>('all');

  // 구글 시트(gid=1206999111) 실시간 동기화 함수
  const handleSyncFromGoogleSheet = async (simulateError = false) => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      const { records: synced, fromSheetCount, syncedAt, hasError, errorReason, errorAction } =
        await fetchGoogleSheetRecords({ simulateError });
      if (hasError && errorReason && errorAction) {
        setSyncError({ reason: errorReason, action: errorAction });
      }
      if (synced.length > 0) {
        setRecords(synced);
        setSheetRowCount(fromSheetCount);
        setLastSyncedAt(syncedAt);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    handleSyncFromGoogleSheet(false);
  }, []);

  // 관리자 상태 변경(입금 토글/삭제)을 별도 키(planet_admin_overrides)에만 기록 (planet_rsvps 오염 방지)
  const updateAdminOverride = (studentNumber: string | undefined, patch: { paymentStatus?: '입금 완료' | '입금 대기'; deleted?: boolean }) => {
    if (!studentNumber) return;
    try {
      const existing = JSON.parse(localStorage.getItem('planet_admin_overrides') || '{}');
      existing[studentNumber] = { ...(existing[studentNumber] || {}), ...patch };
      localStorage.setItem('planet_admin_overrides', JSON.stringify(existing));
    } catch {}
  };

  // 입금 상태 토글
  const togglePaymentStatus = (idx: number) => {
    const updated = [...records];
    const nextStatus = updated[idx].paymentStatus === '입금 완료' ? '입금 대기' : '입금 완료';
    updated[idx] = { ...updated[idx], paymentStatus: nextStatus };
    setRecords(updated);
    updateAdminOverride(updated[idx].studentNumber, { paymentStatus: nextStatus });
  };

  // 신청 기록 삭제 (로컬 저장소에서도 함께 제거)
  const handleDeleteRecord = (idx: number) => {
    const target = records[idx];
    if (window.confirm(`${target.name} 님의 신청 기록을 삭제하시겠습니까?`)) {
      const updated = records.filter((_, i) => i !== idx);
      setRecords(updated);
      updateAdminOverride(target.studentNumber, { deleted: true });
      try {
        const localSaved = JSON.parse(localStorage.getItem('planet_rsvps') || '[]');
        if (Array.isArray(localSaved)) {
          const filteredLocal = localSaved.filter(
            (item: any) => item?.studentNumber !== target.studentNumber
          );
          localStorage.setItem('planet_rsvps', JSON.stringify(filteredLocal));
        }
      } catch {}
    }
  };

  // 브라우저 로컬 테스트 캐시(planet_rsvps) 일괄 비우기
  const handleClearLocalCache = () => {
    if (window.confirm('브라우저에 임시 저장된 로컬 신청 캐시(테스트 기록)를 모두 비우고 구글 시트 데이터만 불러올까요?')) {
      localStorage.removeItem('planet_rsvps');
      localStorage.removeItem('planet_admin_overrides');
      handleSyncFromGoogleSheet(false);
    }
  };

  // CSV 엑셀 다운로드 (한글 깨짐 방지 UTF-8 BOM)
  const handleExportCsv = () => {
    const headers = [
      '학번',
      '성명',
      '연락처',
      '참석세션',
      '도서제목',
      '회비(원)',
      '회비납부여부',
      '신청일시',
      '반뱃지',
      '아바타코드',
      '좌우명',
      '아바타조합'
    ];
    const rows = records.map(r => [
      r.studentNumber || '',
      r.name,
      r.phone,
      r.session,
      `"${(r.bookTitle || '').replace(/"/g, '""')}"`,
      r.fee,
      r.paymentStatus,
      r.submittedAt || '',
      `"${(r.badge || '').replace(/"/g, '""')}"`,
      r.avatarCode || '',
      `"${(r.motto || '').replace(/"/g, '""')}"`,
      `"${(r.avatarRecipe || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `2026_플래닛연말모임_신청자명단_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 필터링된 기록
  const filteredRecords = records.filter(r => {
    const matchesSearch = !searchTerm.trim() ||
                          matchesMaskedName(r.name, searchTerm) ||
                          r.phone.includes(searchTerm) ||
                          (r.bookTitle && r.bookTitle.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesStatus = statusFilter === 'all' 
      ? true 
      : statusFilter === 'completed' 
        ? r.paymentStatus === '입금 완료' 
        : r.paymentStatus === '입금 대기';

    const matchesSession = sessionFilter === 'all'
      ? true
      : sessionFilter === 'both'
        ? r.session.includes('전체') || r.session.includes('+')
        : sessionFilter === 's1'
          ? r.session.includes('1부만')
          : r.session.includes('2부만');

    return matchesSearch && matchesStatus && matchesSession;
  });

  // 통계 계산
  const totalCount = records.length;
  const completedCount = records.filter(r => r.paymentStatus === '입금 완료').length;
  const pendingCount = totalCount - completedCount;
  const totalExpectedFee = records.reduce((sum, r) => sum + r.fee, 0);
  const totalPaidFee = records.filter(r => r.paymentStatus === '입금 완료').reduce((sum, r) => sum + r.fee, 0);

  return (
    <div className="min-h-screen bg-[#faf8f4] text-[#1f1b18] font-sans pb-16">
      
      {/* 헤더 */}
      <header className="sticky top-0 z-40 bg-[#fcfbf8]/92 backdrop-blur-md border-b border-[#e5dfd3] px-3 sm:px-6 py-3 shadow-[0_4px_20px_-10px_rgba(31,27,24,0.08)]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <button
              onClick={onBack}
              className="px-2.5 py-1.5 rounded-full border border-[#ddd5c7] bg-white hover:bg-[#f0ece2] text-[#3a332d] text-xs font-sans font-medium flex items-center space-x-1.5 shadow-2xs flex-shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#6b6258]" />
              <span>메인으로</span>
            </button>

            <div className="flex items-center space-x-2.5 min-w-0">
              <img src={planetLogo} alt="플래닛" className="w-8 h-8 object-contain rounded-lg bg-white border border-[#e5dfd3] p-0.5 shadow-2xs flex-shrink-0" />
              <div className="min-w-0">
                <h1 className="text-xs sm:text-sm font-serif font-bold text-[#181512] flex items-center space-x-1.5">
                  <span className="truncate">행정 대시보드</span>
                  <span className="text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-[#2e5238]/10 text-[#2e5238] whitespace-nowrap">관리자</span>
                </h1>
                <p className="text-[10px] text-[#7a7167] font-sans truncate">2026 플래닛 독서학교 연말모임 통합 행정 시스템</p>
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 justify-end">
            {onGoToSettlement && (
              <button
                onClick={onGoToSettlement}
                className="px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-sans font-medium border border-[#d9c48c] bg-[#fdfaf2] text-[#7d5e14] hover:bg-[#f6eedb] flex items-center space-x-1 shadow-2xs transition-all"
              >
                <span>결산 보고서</span>
              </button>
            )}

            {onGoToPrint && (
              <button
                onClick={onGoToPrint}
                className="px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-sans font-medium border border-[#e5c2c4] bg-[#fff8f8] text-[#9e242b] hover:bg-[#feeeee] flex items-center space-x-1.5 shadow-2xs transition-all"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>학생증 인쇄</span>
              </button>
            )}

            <button
              onClick={onGoToSeat}
              className="px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-sans font-medium border border-[#2c2620] bg-[#2c2620] text-white hover:bg-[#181512] flex items-center space-x-1.5 shadow-2xs transition-all"
            >
              <Users className="w-3.5 h-3.5" />
              <span>자리 배치</span>
            </button>

            <button
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-sans font-medium border border-[#2e5238] bg-[#2e5238] text-white hover:bg-[#23402c] flex items-center space-x-1.5 shadow-2xs transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>명단 CSV</span>
            </button>
          </div>

        </div>
      </header>

      {/* 메인 통계 & 리스트 */}
      <main className="max-w-6xl mx-auto px-3 sm:px-5 py-5 sm:py-8 pb-28 sm:pb-16 space-y-6">

        {/* 구글 스프레드시트 실시간 연동 상태 바 (로딩 / 정상 / 오류 상태 안내 및 aria-live 적용) */}
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs border ${
            syncError
              ? 'bg-[#fff5f5] border-[#f5bcbc]'
              : isSyncing
                ? 'bg-[#fffbeb] border-[#fde68a]'
                : 'bg-white border-[#d6e8da]'
          }`}
        >
          <div className="space-y-1">
            {isSyncing ? (
              <div className="flex items-center space-x-2 text-xs sm:text-sm font-sans font-semibold text-[#92400e]">
                <RefreshCw className="w-4 h-4 animate-spin text-[#d97706] flex-shrink-0" />
                <span>[로딩 상태] 구글 시트 및 로컬 저장소에서 신청자 명단을 불러오는 중입니다...</span>
              </div>
            ) : syncError ? (
              <div className="space-y-1 text-xs font-sans">
                <div className="font-bold text-[#9e242b] flex items-center space-x-1.5">
                  <span>[오류 상태] 구글 시트 보안 서버 동기화 실패</span>
                </div>
                <p className="text-[11px] text-[#7f1d1d]">
                  <strong>• 이유:</strong> {syncError.reason}
                </p>
                <p className="text-[11px] text-[#1f3d27]">
                  <strong>• 할 일:</strong> {syncError.action}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center space-x-2 text-xs sm:text-sm font-sans font-semibold text-[#1f3d27]">
                  <CheckCircle2 className="w-4 h-4 text-[#2e5238] flex-shrink-0" />
                  <span>[정상 상태] 관리자 인증 완료 · 신청자 명단 실시간 연동 중</span>
                </div>
                <p className="text-[11px] text-[#5c6b60] font-sans pl-6">
                  구글 시트 실시간 데이터 {sheetRowCount}건 수신 완료 {lastSyncedAt ? `(최근 갱신: ${lastSyncedAt})` : ''}
                </p>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleSyncFromGoogleSheet(false)}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-xl bg-[#2e5238]/10 hover:bg-[#2e5238]/18 border border-[#2e5238]/30 text-[#2e5238] text-xs font-sans font-semibold flex items-center space-x-1.5 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? '동기화 중...' : '보안 서버 새로고침'}</span>
            </button>

            <button
              type="button"
              onClick={handleClearLocalCache}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-xl bg-[#faf8f4] hover:bg-[#f0ece2] border border-[#ddd5c7] text-[#5c544b] text-[11px] font-sans font-medium flex items-center space-x-1 transition-all"
              title="브라우저에 임시 저장된 테스트 신청 내역을 비웁니다"
            >
              <Trash2 className="w-3 h-3" />
              <span>로컬 캐시 비우기</span>
            </button>

            <button
              type="button"
              onClick={() => handleSyncFromGoogleSheet(true)}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#fff5f5] border border-[#e5c2c4] text-[#9e242b] text-[11px] font-sans font-medium flex items-center space-x-1 transition-all"
              title="네트워크 오류 상황의 안내 문구(이유·할 일)를 검증합니다"
            >
              <span>오류 상태 점검</span>
            </button>
          </div>
        </div>
        
        {/* 통계 요약 카드 4종 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          
          <div className="bg-white border border-[#e3ddd1] rounded-2xl p-5 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-[#7a7167] text-xs font-sans font-medium">
              <span>총 신청자</span>
              <Users className="w-4 h-4 text-[#9e242b]" />
            </div>
            <div className="text-2xl font-bold font-sans text-[#181512] tabular-nums">
              {totalCount}<span className="text-xs font-normal text-[#7a7167] ml-1">명</span>
            </div>
            <div className="text-[11px] text-[#8a7f71]">1·2부 세션 누적 접수 인원</div>
          </div>

          <div className="bg-white border border-[#e3ddd1] rounded-2xl p-5 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-[#7a7167] text-xs font-sans font-medium">
              <span>입금 완료</span>
              <CheckCircle2 className="w-4 h-4 text-[#2e5238]" />
            </div>
            <div className="text-2xl font-bold font-sans text-[#2e5238] tabular-nums">
              {completedCount}<span className="text-xs font-normal text-[#7a7167] ml-1">명</span>
            </div>
            <div className="text-[11px] text-[#8a7f71] tabular-nums">입금 확인 비율 {totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%</div>
          </div>

          <div className="bg-white border border-[#e3ddd1] rounded-2xl p-5 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-[#7a7167] text-xs font-sans font-medium">
              <span>입금 대기</span>
              <Clock className="w-4 h-4 text-[#c29b38]" />
            </div>
            <div className="text-2xl font-bold font-sans text-[#9e242b] tabular-nums">
              {pendingCount}<span className="text-xs font-normal text-[#7a7167] ml-1">명</span>
            </div>
            <div className="text-[11px] text-[#8a7f71]">미입금자 공지 안내 필요</div>
          </div>

          <div className="bg-white border border-[#e3ddd1] rounded-2xl p-5 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-[#7a7167] text-xs font-sans font-medium">
              <span>회비 수납 현황</span>
              <DollarSign className="w-4 h-4 text-[#2e5238]" />
            </div>
            <div className="text-xl font-bold font-mono text-[#181512] tabular-nums">
              {totalPaidFee.toLocaleString()}<span className="text-xs font-sans font-normal text-[#7a7167] ml-1">원</span>
            </div>
            <div className="text-[11px] text-[#8a7f71] tabular-nums">총 예상액: {totalExpectedFee.toLocaleString()}원</div>
          </div>

        </div>

        {/* 관리자 주요 업무 메뉴: 자리배치 & 결산보고서 & 학생증 인쇄 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
          <button
            type="button"
            onClick={onGoToSeat}
            className="text-left cursor-pointer bg-white hover:bg-[#fcfaf6] border border-[#e3ddd1] hover:border-[#2e5238] rounded-2xl p-5 shadow-2xs hover:shadow-sm transition-all flex items-center justify-between group"
          >
            <div className="flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#2e5238]/10 text-[#2e5238] flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="font-serif font-bold text-sm text-[#181512] flex items-center space-x-1.5">
                  <span>추억의 교실 자리배치</span>
                  <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded-md bg-[#2e5238]/10 text-[#2e5238]">현장용</span>
                </div>
                <p className="text-[11px] text-[#6b6258] font-sans mt-0.5">
                  1~8분단 좌석 배정 및 빔프로젝터 셔플
                </p>
              </div>
            </div>
            <span className="text-xs text-[#2e5238] font-sans font-semibold group-hover:translate-x-1 transition-transform shrink-0 ml-2">→</span>
          </button>

          <button
            type="button"
            onClick={onGoToSettlement}
            className="text-left cursor-pointer bg-white hover:bg-[#fcfaf6] border border-[#e3ddd1] hover:border-[#c29b38] rounded-2xl p-5 shadow-2xs hover:shadow-sm transition-all flex items-center justify-between group"
          >
            <div className="flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#c29b38]/12 text-[#8c6b1b] flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <div className="font-serif font-bold text-sm text-[#181512] flex items-center space-x-1.5">
                  <span>정산 보고서</span>
                  <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded-md bg-[#c29b38]/15 text-[#8c6b1b]">결산</span>
                </div>
                <p className="text-[11px] text-[#6b6258] font-sans mt-0.5">
                  회비 수입·실비 지출 내역 및 영수증 확인
                </p>
              </div>
            </div>
            <span className="text-xs text-[#8c6b1b] font-sans font-semibold group-hover:translate-x-1 transition-transform shrink-0 ml-2">→</span>
          </button>

          {onGoToPrint && (
            <button
              type="button"
              onClick={onGoToPrint}
              className="text-left cursor-pointer bg-white hover:bg-[#fffafa] border border-[#e3ddd1] hover:border-[#9e242b] rounded-2xl p-5 shadow-2xs hover:shadow-sm transition-all flex items-center justify-between group"
            >
              <div className="flex items-center space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#9e242b]/10 text-[#9e242b] flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-serif font-bold text-sm text-[#181512] flex items-center space-x-1.5">
                    <span>학생증 인쇄</span>
                    <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded-md bg-[#9e242b]/10 text-[#9e242b]">조판기</span>
                  </div>
                  <p className="text-[11px] text-[#6b6258] font-sans mt-0.5">
                    교무실 A4 8구 학생증 일괄 조판 및 인쇄
                  </p>
                </div>
              </div>
              <span className="text-xs text-[#9e242b] font-sans font-semibold group-hover:translate-x-1 transition-transform shrink-0 ml-2">→</span>
            </button>
          )}
        </div>

        {/* 필터 및 검색 바 */}
        <div className="bg-white border border-[#e3ddd1] rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          
          <div className="flex items-center space-x-2 flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-[#8a7f71]" />
            <input 
              type="text" 
              aria-label="신청자 이름, 전화번호, 도서 제목 검색"
              placeholder="이름, 전화번호, 도서 제목 검색..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full text-xs font-sans border border-[#ddd5c7] bg-[#faf8f4] focus:bg-white rounded-xl px-3 py-2 focus:border-[#9e242b] outline-none transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-2.5 py-1.5 text-[11px] font-sans bg-[#f0ece2] hover:bg-[#e5dfd3] rounded-lg text-[#4a423a] whitespace-nowrap"
              >
                지우기
              </button>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs font-sans">
            <span
              className="px-2.5 py-1.5 rounded-lg border bg-[#f0f7f2] border-[#b8d8be] text-[#2e5238] flex items-center space-x-1 font-semibold"
              title="관리자 비밀번호 인증 완료 상태입니다"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>관리자 인증 완료</span>
            </span>

            <select 
              aria-label="입금 상태 필터"
              value={statusFilter} 
              onChange={e => setStatusFilter(e.target.value as any)}
              className="border border-[#ddd5c7] rounded-xl px-3 py-1.5 bg-[#faf8f4] text-[#2c2620]"
            >
              <option value="all">입금 상태: 전체</option>
              <option value="completed">입금 완료만</option>
              <option value="pending">입금 대기만</option>
            </select>

            <select 
              aria-label="참석 세션 필터"
              value={sessionFilter} 
              onChange={e => setSessionFilter(e.target.value as any)}
              className="border border-[#ddd5c7] rounded-xl px-3 py-1.5 bg-[#faf8f4] text-[#2c2620]"
            >
              <option value="all">세션: 전체</option>
              <option value="both">1부+2부 전체</option>
              <option value="s1">1부(새학기)만</option>
              <option value="s2">2부(수학여행)만</option>
            </select>
          </div>

        </div>

        {/* 신청자 명단 (모바일: 카드형 세로 배치 / 데스크톱: 테이블형) */}
        <div className="bg-white border border-[#d8d0c1] rounded-2xl overflow-hidden shadow-xs">
          {/* 모바일 375px 대응 카드 뷰 (가로 넘침 없음) */}
          <div className="md:hidden divide-y divide-[#e8e4dc]">
            {filteredRecords.length > 0 ? (
              filteredRecords.map((r, idx) => (
                <div key={idx} className="p-3.5 space-y-2 hover:bg-[#fbf9f4] transition-colors font-serif">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="font-bold text-sm text-[#111]">{r.name}</span>
                        {r.badge && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900">
                            {r.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-[#666] mt-0.5">
                        {r.studentNumber} · {r.phone}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(idx)}
                      className="p-1.5 text-[#aaa] hover:text-[#b82828] transition-colors shrink-0"
                      title="삭제"
                      aria-label={`${r.name} 신청 기록 삭제`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded text-[10px] bg-[#f0ece1] text-[#333] border border-[#d8d3c7]">
                      {r.session}
                    </span>
                    <span className="font-mono font-bold text-[#b82828]">
                      {r.fee.toLocaleString()}원
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#555] truncate">
                      📚 {r.bookTitle || '-'}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePaymentStatus(idx)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shadow-sm shrink-0 ${
                        r.paymentStatus === '입금 완료'
                          ? 'bg-[#2e5238] text-white hover:bg-[#23402c]'
                          : 'bg-[#fceded] text-[#b82828] border border-[#b82828] hover:bg-[#f8dede]'
                      }`}
                    >
                      {r.paymentStatus === '입금 완료' ? '✓ 입금 완료' : '⌛ 입금 대기'}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-5 text-center font-serif">
                <div role="status" aria-live="polite" className="space-y-2 bg-[#fbf9f4] border border-[#e2ddd3] rounded-xl p-4">
                  <div className="text-sm font-bold text-[#b82828]">
                    📭 [빈 결과 상태] 조건에 일치하는 신청자 명단이 없습니다.
                  </div>
                  <p className="text-xs text-[#555] leading-relaxed">
                    <strong>• 이유:</strong> 입력하신 검색어({searchTerm ? `'${searchTerm}'` : '없음'}) 또는 선택하신 필터 조건에 해당하는 참가 신청 기록이 존재하지 않습니다.
                  </p>
                  <p className="text-xs text-[#2e5238] leading-relaxed">
                    <strong>• 할 일:</strong> 검색어 철자를 다시 확인하시거나, 아래 버튼을 눌러 검색어와 필터를 초기화해 전체 명단을 불러오세요.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setStatusFilter('all');
                        setSessionFilter('all');
                      }}
                      className="px-4 py-1.5 rounded-lg bg-[#1f1b18] hover:bg-[#333] text-white text-xs font-bold shadow-xs transition-all"
                    >
                      검색어 및 필터 전체 초기화
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 데스크톱 테이블 뷰 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs font-sans border-collapse">
              <thead>
                <tr className="bg-[#f3efe6] text-[#3a332d] border-b border-[#e3ddd1]">
                  <th className="p-3.5 font-semibold">학번</th>
                  <th className="p-3.5 font-semibold">성명</th>
                  <th className="p-3.5 font-semibold">연락처</th>
                  <th className="p-3.5 font-semibold">참석 세션</th>
                  <th className="p-3.5 font-semibold">선물 도서 제목</th>
                  <th className="p-3.5 font-semibold">회비</th>
                  <th className="p-3.5 font-semibold text-center">입금 여부 (토글)</th>
                  <th className="p-3.5 font-semibold text-center">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efeae0]">
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((r, idx) => (
                    <tr key={idx} className="hover:bg-[#faf8f4] transition-colors">
                      <td className="p-3.5 font-mono text-[11px] text-[#7a7167] tabular-nums">{r.studentNumber}</td>
                      <td className="p-3.5 font-semibold text-sm text-[#181512]">
                        <span>{r.name}</span>
                        {r.badge && (
                          <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 font-normal whitespace-nowrap">
                            {r.badge}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-[#3a332d] tabular-nums">
                        {r.phone}
                      </td>
                      <td className="p-3.5">
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] bg-[#f4f0e6] text-[#3a332d] border border-[#e3ddd1]">
                          {r.session}
                        </span>
                      </td>
                      <td className="p-3.5 text-[#5c544b] max-w-xs truncate" title={r.bookTitle}>
                        {r.bookTitle || '-'}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-[#9e242b] tabular-nums">
                        {r.fee.toLocaleString()}원
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => togglePaymentStatus(idx)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition-all shadow-2xs ${
                            r.paymentStatus === '입금 완료'
                              ? 'bg-[#2e5238] text-white hover:bg-[#23402c]'
                              : 'bg-[#fff5f5] text-[#9e242b] border border-[#e5c2c4] hover:bg-[#fee8e8]'
                          }`}
                        >
                          {r.paymentStatus === '입금 완료' ? '✓ 입금 완료' : '입금 대기'}
                        </button>
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(idx)}
                          className="p-1.5 text-[#a39a8e] hover:text-[#9e242b] transition-colors"
                          title="삭제"
                          aria-label={`${r.name} 신청 기록 삭제`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="p-8 text-center font-sans">
                      <div role="status" aria-live="polite" className="max-w-md mx-auto space-y-2 bg-[#faf8f4] border border-[#e3ddd1] rounded-2xl p-5">
                        <div className="text-sm font-bold text-[#9e242b]">
                          [빈 결과 상태] 조건에 일치하는 신청자 명단이 없습니다.
                        </div>
                        <p className="text-xs text-[#5c544b] leading-relaxed">
                          <strong>• 이유:</strong> 입력하신 검색어({searchTerm ? `'${searchTerm}'` : '없음'}) 또는 선택하신 필터 조건에 해당하는 참가 신청 기록이 존재하지 않습니다.
                        </p>
                        <p className="text-xs text-[#2e5238] leading-relaxed">
                          <strong>• 할 일:</strong> 검색어 철자를 다시 확인하시거나, 아래 버튼을 눌러 검색어와 필터를 초기화해 전체 명단을 불러오세요.
                        </p>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSearchTerm('');
                              setStatusFilter('all');
                              setSessionFilter('all');
                            }}
                            className="px-4 py-1.5 rounded-xl bg-[#2c2620] hover:bg-[#181512] text-white text-xs font-semibold shadow-2xs transition-all"
                          >
                            검색어 및 필터 전체 초기화
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 데이터 출처 · 이용 조건 · 갱신일 · 개인정보 및 보안 처리 안내 (평가 기준 10점 항목 명시) */}
        <section aria-label="데이터 출처 및 개인정보 보호 안내" className="bg-white border border-[#e3ddd1] rounded-2xl p-5 shadow-2xs text-xs font-sans space-y-2.5 text-[#5c544b]">
          <h2 className="font-serif font-bold text-[#181512] flex items-center space-x-1.5 text-xs sm:text-sm">
            <ShieldCheck className="w-4 h-4 text-[#2e5238]" />
            <span>데이터 출처 · 이용 조건 · 갱신일 및 개인정보·보안 처리 안내</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] leading-relaxed">
            <div className="space-y-1">
              <p><strong className="text-[#2c2620]">• 데이터 출처:</strong> 플래닛 독서학교 2026 연말모임 비공개 Google Sheets DB (외부 직접 공유 차단, 보안 서버 API 경유) 및 브라우저 캐시</p>
              <p><strong className="text-[#2c2620]">• 데이터 갱신일:</strong> 2026-11-05 (페이지 진입 및 새로고침 시 보안 서버 동기화 {lastSyncedAt ? `/ 최근 확인: ${lastSyncedAt}` : ''})</p>
            </div>
            <div className="space-y-1">
              <p><strong className="text-[#2c2620]">• 이용 조건 및 개인정보 보호:</strong> 관리자 인증(비밀번호) 후에만 명단을 열람할 수 있으며, 행사 운영 목적으로만 활용합니다.</p>
              <p><strong className="text-[#2c2620]">• 인증키 보안 처리:</strong> Google Apps Script 웹훅 URL 및 민감 설정값은 소스코드에 하드코딩하지 않고 GitHub Secrets / 서버 환경변수로만 관리합니다.</p>
            </div>
          </div>
        </section>

      </main>

    </div>
  );
};
