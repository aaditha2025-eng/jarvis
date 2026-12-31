import React, { useEffect, useState } from 'react';

interface ConversationLogProps {
  userText: string;
  assistantText: string;
  isStreaming?: boolean;
}

export const ConversationLog: React.FC<ConversationLogProps> = ({
  userText,
  assistantText,
  isStreaming = false,
}) => {
  const [displayedAssistantText, setDisplayedAssistantText] = useState<string>('');

  useEffect(() => {
    // Smooth typewriter animation if assistantText updates
    if (!assistantText) {
      setDisplayedAssistantText('');
      return;
    }

    if (isStreaming) {
      // During active token streaming, display directly with blinking cursor
      setDisplayedAssistantText(assistantText);
    } else {
      // Smooth typing effect
      let currentIndex = 0;
      setDisplayedAssistantText('');
      const interval = setInterval(() => {
        if (currentIndex <= assistantText.length) {
          setDisplayedAssistantText(assistantText.slice(0, currentIndex));
          currentIndex++;
        } else {
          clearInterval(interval);
        }
      }, 18);
      return () => clearInterval(interval);
    }
  }, [assistantText, isStreaming]);

  if (!userText && !assistantText) {
    return (
      <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none opacity-40 text-[10px] tracking-widest text-[#FFB000] text-center">
        SYSTEM IDLE // AWAITING VOICE INPUT
      </div>
    );
  }

  return (
    <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 max-w-xl w-[90%] md:w-[600px] pointer-events-auto bg-black/60 backdrop-blur-md border border-[#FFB000]/30 rounded-lg p-4 flex flex-col gap-2.5 shadow-[0_0_20px_rgba(255,176,0,0.15)]">
      {/* Top micro header */}
      <div className="flex justify-between items-center text-[9px] text-[#FF7A00] tracking-widest border-b border-[#FFB000]/20 pb-1">
        <span className="font-semibold">COMMUNICATION LINK</span>
        <span className="text-[#FFB000]/60">LOCAL ENCRYPTION [ACTIVE]</span>
      </div>

      {/* User Input */}
      {userText && (
        <div className="flex items-start gap-2 text-xs">
          <span className="text-[#FF7A00] font-bold shrink-0 text-[11px] tracking-wider">USER:</span>
          <span className="text-[#FFB000]/90 italic">{userText}</span>
        </div>
      )}

      {/* JARVIS Output */}
      {assistantText && (
        <div className="flex items-start gap-2 text-xs mt-1">
          <span className="text-[#FFB000] font-bold shrink-0 text-[11px] tracking-wider">JARVIS:</span>
          <span className="text-white/90 font-mono tracking-wide leading-relaxed">
            {displayedAssistantText}
            {isStreaming && (
              <span className="inline-block w-1.5 h-3.5 ml-1 bg-[#FFB000] animate-pulse align-middle" />
            )}
          </span>
        </div>
      )}
    </div>
  );
};
