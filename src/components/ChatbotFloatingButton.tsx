import React from 'react';
import { MessageSquareText } from 'lucide-react';

interface ChatbotFloatingButtonProps {
  onClick: () => void;
  isOpen: boolean;
}

export const ChatbotFloatingButton: React.FC<ChatbotFloatingButtonProps> = ({ onClick, isOpen }) => {
  if (isOpen) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="플래닛 교무실 챗봇 상담 열기"
      className="fixed bottom-16 sm:bottom-[4.25rem] right-3.5 sm:right-4 z-40 flex items-center gap-2 px-4 py-2.5 bg-[#9e242b] hover:bg-[#831c22] text-white rounded-full shadow-[0_10px_28px_rgba(158,36,43,0.32)] transition-all duration-200 hover:-translate-y-0.5 active:scale-95 border border-white/20 print:hidden"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-200 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-200"></span>
      </span>
      <MessageSquareText className="w-4 h-4 text-[#f7f5ed]" />
      <span className="text-xs font-semibold font-sans tracking-tight whitespace-nowrap">교무실 챗봇</span>
    </button>
  );
};
