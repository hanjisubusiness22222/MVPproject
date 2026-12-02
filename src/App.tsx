import React, { useState, useEffect } from 'react';
import { TeaserPage } from './components/TeaserPage';
import { OfficialInvitation } from './components/OfficialInvitation';
import { ClassroomSeatShuffle } from './components/ClassroomSeatShuffle';
import { AdminDashboard } from './components/AdminDashboard';
import { SettlementReport } from './components/SettlementReport';
import { StudentCardStudio } from './components/StudentCardStudio';
import { StudentPrintStudio } from './components/StudentPrintStudio';
import { AdminLoginGate } from './components/AdminLoginGate';
import { isAdminAuthenticated } from './utils/security';
import { EVENT_CONFIG } from './constants/eventConfig';
import { SchoolChatbotModal } from './components/SchoolChatbotModal';
import { ChatbotFloatingButton } from './components/ChatbotFloatingButton';
import { Compass, ShieldCheck, BookOpen } from 'lucide-react';

type ViewMode = 'teaser' | 'main' | 'seat' | 'admin' | 'settlement' | 'avatarStudio' | 'print';

export const App: React.FC = () => {
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);
  const [isAdminAuthed, setIsAdminAuthed] = useState<boolean>(() => isAdminAuthenticated());
  const [initialTab, setInitialTab] = useState<'letter' | 'timeline' | 'lookbook' | 'rsvp' | 'guestbook'>('letter');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#seat') return 'seat';
    if (hash === '#print') return 'print';
    if (hash === '#settlement') return 'settlement';
    if (hash === '#avatar-studio' || hash === '#idcard') return 'avatarStudio';
    if (hash === '#admin') return 'admin';
    if (hash === '#teaser') return 'teaser';
    return EVENT_CONFIG.isTeaserMode ? 'teaser' : 'main';
  });

  // URL Hash 감지
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#guestbook') {
        setViewMode('main');
        setInitialTab('guestbook');
        return;
      }
      if (hash === '#seat') setViewMode('seat');
      else if (hash === '#print') setViewMode('print');
      else if (hash === '#settlement') setViewMode('settlement');
      else if (hash === '#avatar-studio' || hash === '#idcard') setViewMode('avatarStudio');
      else if (hash === '#admin') setViewMode('admin');
      else if (hash === '#teaser') setViewMode('teaser');
      else if (hash === '#main') setViewMode('main');
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const changeView = (mode: ViewMode) => {
    setViewMode(mode);
    window.location.hash = mode;
  };

  const isAdminSection = viewMode === 'admin' || viewMode === 'seat' || viewMode === 'settlement' || viewMode === 'avatarStudio' || viewMode === 'print';

  return (
    <div className="relative min-h-screen">
      {/* 화면 빠른 전환 플로팅 스위처 (모바일 중앙 하단 / 데스크톱 우측 하단) */}
      <aside 
        aria-label="화면 모드 전환"
        className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-50 bg-[#1c2820]/90 border border-white/15 rounded-full p-1 text-xs text-[#f7f5ed] font-sans font-medium flex items-center gap-0.5 shadow-[0_10px_30px_rgba(15,23,18,0.28)] backdrop-blur-md max-w-[calc(100vw-16px)] overflow-x-auto scrollbar-none print:hidden"
      >
        <button
          onClick={() => changeView('teaser')}
          className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all ${viewMode === 'teaser' ? 'bg-[#f7f5ed] text-[#1c2820] font-bold shadow-xs' : 'hover:bg-white/10 text-[#d6d3cb]'}`}
          title="교실 칠판 티저"
        >
          칠판
        </button>
        <button
          onClick={() => changeView('main')}
          className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all ${viewMode === 'main' ? 'bg-[#f7f5ed] text-[#1c2820] font-bold shadow-xs' : 'hover:bg-white/10 text-[#d6d3cb]'}`}
          title="가정통신문 정식 안내"
        >
          가정통신문
        </button>
        <button
          onClick={() => changeView('admin')}
          className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all flex items-center gap-1 ${isAdminSection ? 'bg-[#2e5238] text-white font-bold shadow-xs' : 'hover:bg-white/10 text-[#d6d3cb]'}`}
          title="운영진 관리자 (자리배치 & 정산)"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>관리자</span>
        </button>
      </aside>

      {/* 뷰 렌더링 */}
      {viewMode === 'teaser' && (
        <TeaserPage onExploreFullPage={() => changeView('main')} />
      )}
      {viewMode === 'main' && (
        <OfficialInvitation 
          initialTab={initialTab}
          onBackToTeaser={() => changeView('teaser')} 
          onOpenChatbot={() => setIsChatbotOpen(true)}
        />
      )}
      {isAdminSection && !isAdminAuthed ? (
        <AdminLoginGate
          onSuccess={() => setIsAdminAuthed(true)}
          onBack={() => changeView('main')}
        />
      ) : (
        <>
          {viewMode === 'seat' && (
            <ClassroomSeatShuffle onBack={() => changeView('admin')} />
          )}
          {viewMode === 'settlement' && (
            <SettlementReport 
              onBack={() => changeView('admin')} 
              onGoToSeat={() => changeView('seat')} 
              onGoToTeaser={() => changeView('teaser')} 
            />
          )}
          {viewMode === 'admin' && (
            <AdminDashboard 
              onBack={() => changeView('main')} 
              onGoToSeat={() => changeView('seat')} 
              onGoToSettlement={() => changeView('settlement')}
              onGoToPrint={() => changeView('print')}
            />
          )}
          {viewMode === 'print' && (
            <StudentPrintStudio
              onBack={() => changeView('admin')}
              onGoToSeat={() => changeView('seat')}
            />
          )}
          {viewMode === 'avatarStudio' && (
            <StudentCardStudio onBack={() => changeView('admin')} />
          )}
        </>
      )}

      {/* 플로팅 챗봇 상담 버튼 및 상담 모달 */}
      <ChatbotFloatingButton 
        isOpen={isChatbotOpen} 
        onClick={() => setIsChatbotOpen(true)} 
      />
      <SchoolChatbotModal 
        isOpen={isChatbotOpen} 
        onClose={() => setIsChatbotOpen(false)} 
      />
    </div>
  );
};

export default App;
