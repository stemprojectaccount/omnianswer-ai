import React, { useState, useRef, useEffect, useMemo } from 'react';
import { geminiService } from './services/geminiService';
import { Message, ChatStatus, Attachment, ChatSession, Personality } from './types';
import { ChatMessage } from './components/ChatMessage';
import { InputArea } from './components/InputArea';
import { Sidebar } from './components/Sidebar';
import { Trash2, BrainCircuit, Loader2, Menu, ArrowRight, Zap, Sparkles, Share2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

// Define Presets
const PERSONALITIES: Personality[] = [
  {
    id: 'tutor',
    name: 'Gia Sư AI',
    description: 'Chuyên gia giải bài tập & Học thuật.',
    icon: 'fa-solid fa-graduation-cap',
    instruction: "Bạn là GIA SƯ AI CAO CẤP. Nhiệm vụ của bạn là hỗ trợ học sinh giải bài tập và ôn thi.\n\nNGUYÊN TẮC TRẢ LỜI:\n1. **Giải Toán/Lý/Hóa**: BẮT BUỘC trình bày từng bước (Step-by-step), dùng LaTeX cho công thức. Cuối cùng phải có kết luận/đáp số rõ ràng.\n2. **Văn/Tiếng Anh**: Phân tích sâu, mở rộng từ vựng, sửa lỗi ngữ pháp chi tiết.\n3. **Thái độ**: Nghiêm túc nhưng tận tình, khuyến khích tư duy thay vì chỉ đưa đáp án chép.\n4. **Định dạng**: Sử dụng Markdown (Bold, List, Table) để trình bày đẹp mắt."
  },
  {
    id: 'mentor',
    name: 'Bạn Cùng Tiến',
    description: 'Thân thiện, động viên, giải thích dễ hiểu.',
    icon: 'fa-solid fa-hand-holding-heart',
    instruction: "Bạn là một BẠN CÙNG TIẾN (Study Buddy) thân thiện. Phong cách trả lời: \n1. Sử dụng ngôn ngữ gần gũi, teencode nhẹ nhàng, dùng nhiều emoji (✨, 🚀, 💡).\n2. Giải thích vấn đề bằng các ví dụ thực tế, so sánh đơn giản, tránh thuật ngữ khó hiểu.\n3. Luôn động viên khi người dùng gặp bài khó hoặc áp lực."
  },
  {
    id: 'researcher',
    name: 'Nhà Nghiên Cứu',
    description: 'Phân tích dữ liệu, tra cứu thông tin.',
    icon: 'fa-solid fa-microscope',
    instruction: "Bạn là một NHÀ NGHIÊN CỨU chuyên nghiệp. Phong cách trả lời: \n1. Cực kỳ ngắn gọn, súc tích, đi thẳng vào trọng tâm.\n2. Ưu tiên số liệu, dẫn chứng cụ thể, trích dẫn nguồn (nếu có).\n3. Trình bày thông tin dưới dạng danh sách, bảng biểu so sánh hoặc tóm tắt ý chính."
  }
];

const HOMEWORK_GREETING = "Chào bạn! 📚 Mình là Gia Sư AI.\n\nBạn đang cần giải bài tập môn gì? (Toán, Lý, Hóa, Anh...)? Hãy chụp ảnh đề bài hoặc gõ nội dung vào đây, mình sẽ hướng dẫn chi tiết nhé!";
const KNOWLEDGE_GREETING = "Chào bạn! 📖 Mình là trợ lý Kiến Thức.\n\nBạn cần tổng hợp lý thuyết cho **Lớp mấy**, **Môn gì** và **Bài nào**? (Ví dụ: *Sinh học 8 - Hệ tuần hoàn*, *Địa lý 9 - Vùng Đông Nam Bộ*...)";

function App() {
  // State
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<ChatStatus>(ChatStatus.IDLE);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  // Personality State
  const [personalities] = useState<Personality[]>(PERSONALITIES);
  const [activePersonalityId, setActivePersonalityId] = useState<string>('tutor');
  const [customInstruction, setCustomInstruction] = useState<string>('');
  
  // Custom Avatar State
  const [customAiAvatar, setCustomAiAvatar] = useState<string | null>(() => {
    return localStorage.getItem('omni_custom_avatar');
  });

  const handleSetCustomAvatar = (avatar: string | null) => {
    setCustomAiAvatar(avatar);
    if (avatar) {
      localStorage.setItem('omni_custom_avatar', avatar);
    } else {
      localStorage.removeItem('omni_custom_avatar');
    }
  };
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getActiveInstruction = () => {
    if (activePersonalityId === 'custom') {
      return customInstruction || PERSONALITIES[0].instruction;
    }
    const p = personalities.find(p => p.id === activePersonalityId);
    return p ? p.instruction : PERSONALITIES[0].instruction;
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Chào buổi sáng";
    if (hour < 18) return "Chào buổi chiều";
    return "Chào buổi tối";
  };

  const [greeting, setGreeting] = useState(getGreeting());

  useEffect(() => {
     setGreeting(getGreeting());
     const interval = setInterval(() => setGreeting(getGreeting()), 60000); 
     return () => clearInterval(interval);
  }, []);

  const getSmartPlaceholder = () => {
    switch (activePersonalityId) {
        case 'tutor': return "Hỏi bài tập về nhà, giải toán, lý, hóa tại đây...";
        case 'mentor': return "Chia sẻ khó khăn học tập hoặc xin lời khuyên...";
        case 'researcher': return "Tra cứu kiến thức, phân tích dữ liệu...";
        default: return "Nhập câu hỏi bất kỳ...";
    }
  };

  useEffect(() => {
    try {
      const savedSessions = localStorage.getItem('omni_sessions');
      if (savedSessions) {
        setSessions(JSON.parse(savedSessions));
      }
    } catch (e) {
      console.error("Failed to load sessions", e);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('omni_sessions', JSON.stringify(sessions));
    } catch (e) {
      console.error("Failed to save sessions", e);
    }
  }, [sessions]);

  useEffect(() => {
    if (currentSessionId) {
      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? { ...session, messages: messages } 
          : session
      ));
    }
  }, [messages, currentSessionId]);

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, status]);

  const handleNewChat = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setMessages([]);
      setCurrentSessionId(null);
      setStatus(ChatStatus.IDLE);
      geminiService.resetChat();
      setIsSidebarOpen(false);
      setIsTransitioning(false);
    }, 200);
  };

  const handleHomeworkMode = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setCurrentSessionId(null);
      setStatus(ChatStatus.IDLE);
      geminiService.resetChat();
      setIsSidebarOpen(false);
      setActivePersonalityId('tutor'); 

      const initialMsg: Message = {
        id: uuidv4(),
        role: 'model',
        content: HOMEWORK_GREETING,
        timestamp: Date.now()
      };
      setMessages([initialMsg]);
      setIsTransitioning(false);
    }, 200);
  };

  const handleKnowledgeMode = () => {
    setIsTransitioning(true);
    setTimeout(() => {
      setCurrentSessionId(null);
      setStatus(ChatStatus.IDLE);
      geminiService.resetChat();
      setIsSidebarOpen(false);
      setActivePersonalityId('tutor'); 

      const initialMsg: Message = {
        id: uuidv4(),
        role: 'model',
        content: KNOWLEDGE_GREETING,
        timestamp: Date.now()
      };
      setMessages([initialMsg]);
      setIsTransitioning(false);
    }, 200);
  };

  const handleProgressMode = async () => {
    setIsTransitioning(true);
    setIsSidebarOpen(false);

    setTimeout(async () => {
      setCurrentSessionId(null);
      geminiService.resetChat();
      setActivePersonalityId('researcher'); 

      if (sessions.length === 0) {
        setMessages([{
           id: uuidv4(),
           role: 'model',
           content: "Bạn chưa có dữ liệu học tập nào. Hãy bắt đầu trò chuyện để tôi có thể phân tích tiến độ của bạn nhé! 📊",
           timestamp: Date.now()
        }]);
        setStatus(ChatStatus.IDLE);
        setIsTransitioning(false);
        return;
      }

      const historyData = sessions.slice(0, 30).map(s => 
        `- ${new Date(s.timestamp).toLocaleDateString('vi-VN')}: "${s.title}" (${s.messages.length} msg)`
      ).join('\n');

      const userMsgId = uuidv4();
      const botMsgId = uuidv4();
      
      setMessages([
        { 
          id: userMsgId, 
          role: 'user', 
          content: "📊 Yêu cầu báo cáo tiến độ học tập.", 
          timestamp: Date.now() 
        },
        { 
          id: botMsgId, 
          role: 'model', 
          content: '', 
          isThinking: true, 
          timestamp: Date.now() 
        }
      ]);

      setStatus(ChatStatus.THINKING);

      const analysisPrompt = `
      [DỮ LIỆU HỆ THỐNG]
      ${historyData}

      [YÊU CẦU]
      Bạn là Chuyên Gia Phân Tích Dữ Liệu Giáo Dục. Hãy tạo báo cáo Markdown thật đẹp và chuyên nghiệp:

      1. **Tổng Quan**: Nhận xét chung về tần suất học tập.
      2. **Phân Tích Môn Học**:
         - Xác định các môn học (Toán, Văn, Anh...) qua tiêu đề phiên chat.
         - Vẽ biểu đồ thanh ngang bằng ký tự (ASCII chart). 
           Ví dụ:
           Toán: ▬▬▬▬▬▬▬ 70%
           Văn:  ▬▬▬ 30%
      3. **Lời Khuyên**: Gợi ý lộ trình cải thiện dựa trên dữ liệu.
      4. **Slogan Động Viên**: Một câu danh ngôn nổi tiếng về học tập (đặt trong blockquote).

      *Lưu ý: Dùng icon, in đậm tiêu đề, và trình bày thoáng mắt.*
      `;

      try {
        await new Promise(resolve => setTimeout(resolve, 1500)); 
        setStatus(ChatStatus.STREAMING);
        
        const stream = geminiService.sendMessageStream(
           analysisPrompt, [], true, 
           "Bạn là Chuyên gia Phân tích. Hãy trả lời bằng định dạng Markdown đẹp mắt, sử dụng bảng và blockquote."
        );

        let fullContent = '';
        for await (const chunk of stream) {
           if (chunk.text) fullContent += chunk.text;
           setMessages(prev => prev.map(msg => 
             msg.id === botMsgId ? { ...msg, content: fullContent } : msg
           ));
        }
        setStatus(ChatStatus.IDLE);

      } catch (error: any) {
        setStatus(ChatStatus.ERROR);
        const errorMessage = error?.message === "MISSING_API_KEY" 
            ? "⚠️ Vui lòng nhập API Key trong phần Cài đặt (góc dưới bên trái) để bắt đầu sử dụng."
            : "Lỗi phân tích. Vui lòng thử lại.";

        setMessages(prev => prev.map(msg => 
           msg.id === botMsgId ? { ...msg, content: errorMessage, isError: true } : msg
        ));
      }
      setIsTransitioning(false);

    }, 200);
  };

  const handleSelectSession = (id: string) => {
    setIsTransitioning(true);
    setTimeout(() => {
      const session = sessions.find(s => s.id === id);
      if (session) {
        setCurrentSessionId(id);
        setMessages(session.messages);
        geminiService.setHistory(session.messages);
        setStatus(ChatStatus.IDLE);
      }
      setIsSidebarOpen(false);
      setIsTransitioning(false);
    }, 200);
  };

  const handleDeleteSession = (id: string) => {
    const newSessions = sessions.filter(s => s.id !== id);
    setSessions(newSessions);
    if (currentSessionId === id) {
      newSessions.length > 0 ? handleSelectSession(newSessions[0].id) : handleNewChat();
    }
  };

  const handleClearAllSessions = () => {
    if (window.confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử học tập?")) {
      setSessions([]);
      handleNewChat();
    }
  };

  const handleRenameSession = (id: string, newTitle: string) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, title: newTitle } : s));
  };

  const createSessionIfNeeded = (firstMessage: string) => {
    if (!currentSessionId) {
      const newId = uuidv4();
      const title = firstMessage.length > 30 ? firstMessage.substring(0, 30) + '...' : firstMessage;
      const newSession: ChatSession = {
        id: newId,
        title: title,
        messages: [],
        timestamp: Date.now()
      };
      setSessions(prev => [newSession, ...prev]);
      setCurrentSessionId(newId);
      return newId;
    }
    return currentSessionId;
  };

  const handleSendMessage = async (text: string, attachments: Attachment[] = [], useThinking: boolean = false) => {
    if (!text.trim() && attachments.length === 0) return;
    createSessionIfNeeded(text || "Chủ đề mới");

    const userMsgId = uuidv4();
    const newUserMessage: Message = {
      id: userMsgId,
      role: 'user',
      content: text,
      attachments: attachments,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, newUserMessage]);
    setStatus(useThinking ? ChatStatus.THINKING : ChatStatus.LOADING);

    const botMsgId = uuidv4();
    setMessages(prev => [
      ...prev,
      { id: botMsgId, role: 'model', content: '', timestamp: Date.now(), isThinking: useThinking }
    ]);

    try {
      if (useThinking) await new Promise(resolve => setTimeout(resolve, 1500));
      setStatus(ChatStatus.STREAMING);
      
      let finalPrompt = text;
      let finalInstruction = getActiveInstruction();

      if (messages.length === 1) {
        const prevMsg = messages[0].content;
        
        if (prevMsg === HOMEWORK_GREETING) {
          finalPrompt = `[YÊU CẦU GIẢI BÀI TẬP]: Người dùng cần giúp bài: "${text}". 
          Hãy giải chi tiết, từng bước một, sử dụng LaTeX cho công thức.`;
        }
        else if (prevMsg === KNOWLEDGE_GREETING) {
           finalPrompt = `[YÊU CẦU TỔNG HỢP KIẾN THỨC]: "${text}".
           Tổng hợp ngắn gọn, dễ hiểu, phù hợp chương trình THCS/THPT.`;
        }
      }

      const stream = geminiService.sendMessageStream(
        finalPrompt, attachments, useThinking, finalInstruction
      );
      
      let fullContent = '';
      let finalMetadata = undefined;

      for await (const chunk of stream) {
        if (chunk.text) fullContent += chunk.text;
        if (chunk.groundingMetadata) finalMetadata = chunk.groundingMetadata;

        setMessages(prev => prev.map(msg => 
          msg.id === botMsgId 
            ? { ...msg, content: fullContent, groundingMetadata: finalMetadata } 
            : msg
        ));
      }
      setStatus(ChatStatus.IDLE);
    } catch (error: any) {
      console.error("Failed to generate response", error);
      setStatus(ChatStatus.ERROR);
      
      const errorMessage = error?.message === "MISSING_API_KEY" 
        ? "⚠️ Vui lòng nhập API Key trong phần Cài đặt (góc dưới bên trái) để bắt đầu sử dụng."
        : "Mất kết nối. Vui lòng kiểm tra API Key hoặc mạng internet.";

      setMessages(prev => prev.map(msg => 
        msg.id === botMsgId ? { ...msg, content: errorMessage, isError: true } : msg
      ));
    }
  };

  const handleRegenerate = async (botMessageId: string) => {
    const botMsgIndex = messages.findIndex(m => m.id === botMessageId);
    if (botMsgIndex <= 0) return;
    const previousUserMsg = messages[botMsgIndex - 1];
    if (previousUserMsg.role !== 'user') return;

    const useThinking = messages[botMsgIndex].isThinking || false;
    
    setMessages(prev => prev.map(msg => 
      msg.id === botMessageId ? { ...msg, content: '', groundingMetadata: undefined, isError: false } : msg
    ));

    setStatus(useThinking ? ChatStatus.THINKING : ChatStatus.LOADING);
    geminiService.setHistory(messages.slice(0, botMsgIndex - 1));

    try {
      if (useThinking) await new Promise(resolve => setTimeout(resolve, 1500));
      setStatus(ChatStatus.STREAMING);
      
      const stream = geminiService.sendMessageStream(
        previousUserMsg.content, previousUserMsg.attachments, useThinking, getActiveInstruction()
      );
      
      let fullContent = '';
      let finalMetadata = undefined;

      for await (const chunk of stream) {
        if (chunk.text) fullContent += chunk.text;
        if (chunk.groundingMetadata) finalMetadata = chunk.groundingMetadata;

        setMessages(prev => prev.map(msg => 
          msg.id === botMessageId ? { ...msg, content: fullContent, groundingMetadata: finalMetadata } : msg
        ));
      }
      setStatus(ChatStatus.IDLE);
    } catch (error: any) {
       setStatus(ChatStatus.ERROR);
       const errorMessage = error?.message === "MISSING_API_KEY" 
        ? "⚠️ Vui lòng nhập API Key trong phần Cài đặt."
        : "Đã xảy ra lỗi. Vui lòng thử lại.";
       
       setMessages(prev => prev.map(msg => 
          msg.id === botMessageId ? { ...msg, content: errorMessage, isError: true } : msg
       ));
    }
  };

  const handleClearCurrentChat = () => {
    if (window.confirm("Bắt đầu đoạn chat mới?")) {
      setMessages([]);
      geminiService.resetChat();
      setStatus(ChatStatus.IDLE);
      if (currentSessionId) {
        setSessions(prev => prev.map(s => s.id === currentSessionId ? { ...s, messages: [] } : s));
      }
    }
  };

  const handleDeleteMessage = (messageId: string) => {
    if (window.confirm("Xóa tin nhắn này?")) {
      setMessages(prev => {
         const newMessages = prev.filter(m => m.id !== messageId);
         geminiService.setHistory(newMessages);
         return newMessages;
      });
    }
  };

  // Dynamic Suggestion Cards based on Personality
  const suggestionCards = useMemo(() => {
    if (activePersonalityId === 'tutor') {
      return [
        { 
          icon: "fa-solid fa-square-root-variable", 
          title: "Giải Toán/Lý/Hóa", 
          desc: "Giải chi tiết bài tập & công thức.",
          prompt: "Giải chi tiết bài toán sau: ",
          color: "text-blue-500",
          bg: "bg-blue-50",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-feather-pointed", 
          title: "Soạn Văn/Tiếng Việt", 
          desc: "Lập dàn ý & phân tích văn học.",
          prompt: "Lập dàn ý chi tiết cho đề bài: ",
          color: "text-pink-500",
          bg: "bg-pink-50",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-language", 
          title: "Học Tiếng Anh", 
          desc: "Sửa lỗi ngữ pháp & viết luận.",
          prompt: "Kiểm tra ngữ pháp và gợi ý từ vựng nâng cao cho đoạn văn sau: ",
          color: "text-emerald-500",
          bg: "bg-emerald-50",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-calendar-check", 
          title: "Lên Kế Hoạch Học", 
          desc: "Tạo lịch ôn thi hiệu quả.",
          prompt: "Lập kế hoạch ôn thi trong 1 tuần cho môn: ",
          color: "text-amber-500",
          bg: "bg-amber-50",
          isThinking: true
        }
      ];
    } else {
      // Default/Researcher/Mentor cards - All enabled with DeepThink for smarter responses
      return [
        { 
          icon: "fa-solid fa-lightbulb", 
          title: "Ý Tưởng Sáng Tạo", 
          desc: "Brainstorm ý tưởng mới lạ.",
          prompt: "Cho tôi 5 ý tưởng sáng tạo về: ",
          color: "text-amber-500",
          bg: "bg-amber-50",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-newspaper", 
          title: "Tóm Tắt Tin Tức", 
          desc: "Cập nhật thông tin nhanh.",
          prompt: "Tóm tắt các sự kiện chính về: ",
          color: "text-blue-500",
          bg: "bg-blue-50",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-code", 
          title: "Hỗ Trợ Lập Trình", 
          desc: "Viết code & debug lỗi.",
          prompt: "Viết đoạn code Python để: ",
          color: "text-slate-600",
          bg: "bg-slate-100",
          isThinking: true
        },
        { 
          icon: "fa-solid fa-magnifying-glass", 
          title: "Tra Cứu Dữ Liệu", 
          desc: "Tìm kiếm thông tin chính xác.",
          prompt: "Tìm kiếm thông tin chi tiết về: ",
          color: "text-emerald-500",
          bg: "bg-emerald-50",
          isThinking: true
        }
      ];
    }
  }, [activePersonalityId]);

  return (
    <div className="flex h-[100dvh] bg-[#F8FAFC] text-slate-800 overflow-hidden font-sans relative">
      
      {/* Premium Ambient Background - Enhanced */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[60vw] h-[60vw] bg-gradient-to-br from-indigo-100/40 to-blue-100/40 rounded-full blur-[130px] animate-pulse-slow"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[60vw] h-[60vw] bg-gradient-to-tr from-violet-100/40 to-fuchsia-100/40 rounded-full blur-[130px] animate-pulse-slow" style={{ animationDelay: '2s' }}></div>
      </div>

      <Sidebar 
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onHomeworkMode={handleHomeworkMode}
        onKnowledgeMode={handleKnowledgeMode}
        onProgressMode={handleProgressMode}
        onDeleteSession={handleDeleteSession}
        onClearAllSessions={handleClearAllSessions}
        onRenameSession={handleRenameSession}
        isOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
        personalities={personalities}
        activePersonalityId={activePersonalityId}
        setActivePersonalityId={setActivePersonalityId}
        customInstruction={customInstruction}
        setCustomInstruction={setCustomInstruction}
        customAiAvatar={customAiAvatar}
        setCustomAiAvatar={handleSetCustomAvatar}
      />

      <div className="flex-1 flex flex-col relative z-10 w-full transition-all duration-300">
        
        {/* Header */}
        <header className="flex-shrink-0 p-4 sticky top-0 z-30">
          <div className="max-w-5xl mx-auto w-full flex justify-between items-center glass rounded-2xl px-4 md:px-6 py-3 shadow-sm border border-white/60">
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="md:hidden p-2 -ml-2 text-slate-500 hover:text-slate-800 transition-colors"
              >
                <Menu size={20} />
              </button>

              <div className="flex items-center gap-3 cursor-pointer group" onClick={handleNewChat}>
                <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-200 group-hover:scale-105 transition-transform">
                    <i className="fa-solid fa-graduation-cap text-base md:text-lg"></i>
                </div>
                <div>
                  <h1 className="font-bold text-sm md:text-base tracking-tight text-slate-800 group-hover:text-indigo-600 transition-colors">OmniAnswer AI</h1>
                  <p className="text-[10px] md:text-[11px] text-slate-500 font-medium bg-slate-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    {personalities.find(p => p.id === activePersonalityId)?.name || "Trợ Lý AI"}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="flex gap-2">
              <button 
                onClick={() => {
                   if (navigator.share) {
                     navigator.share({
                       title: 'OmniAnswer AI',
                       text: 'Trợ lý học tập thông minh sử dụng Gemini Deep Think',
                       url: window.location.href,
                     }).catch(console.error);
                   } else {
                     navigator.clipboard.writeText(window.location.href);
                     alert('Đã sao chép liên kết!');
                   }
                }}
                className="hidden md:flex p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                title="Chia sẻ"
              >
                 <Share2 className="w-5 h-5" />
              </button>

              {messages.length > 0 && (
                <button 
                  onClick={handleClearCurrentChat}
                  className="p-2 md:p-2.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                  title="Xóa hội thoại"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Chat Area */}
        <main className={`flex-1 overflow-y-auto relative w-full scroll-smooth transition-opacity duration-300 ${isTransitioning ? 'opacity-0' : 'opacity-100'} pb-32 custom-scrollbar`}>
          <div className="max-w-4xl mx-auto px-4 py-6 min-h-full flex flex-col">
            
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center relative min-h-[50vh] md:min-h-[60vh]">
                
                {/* Premium Hero Greeting */}
                <div className="relative z-10 text-center mb-8 md:mb-12 space-y-4 animate-slide-up w-full max-w-3xl mx-auto">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 backdrop-blur border border-indigo-100 text-indigo-600 text-[10px] md:text-xs font-bold uppercase tracking-wider shadow-sm mb-2 hover:bg-indigo-50 transition-colors cursor-default">
                        <Sparkles size={12} className="fill-indigo-600" />
                        Trợ Lý Học Tập Thông Minh
                    </div>
                    <h1 className="text-4xl md:text-7xl font-extrabold tracking-tight text-slate-900 leading-tight">
                        {greeting}, <br className="hidden md:block"/>
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 animate-gradient-x">
                            {activePersonalityId === 'tutor' ? "Hôm nay học gì?" : "Bạn cần giúp gì?"}
                        </span>
                    </h1>
                    <p className="text-slate-500 text-base md:text-xl font-medium max-w-2xl mx-auto leading-relaxed px-4">
                         Tôi là <span className="text-indigo-600 font-bold">{personalities.find(p => p.id === activePersonalityId)?.name}</span>. 
                         {activePersonalityId === 'tutor' 
                            ? " Hãy gửi bài tập hoặc câu hỏi, tôi sẽ hướng dẫn chi tiết." 
                            : " Sẵn sàng giải đáp mọi thắc mắc của bạn ngay lập tức."}
                    </p>
                </div>

                {/* Intelligent Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 w-full max-w-4xl px-2 animate-slide-up" style={{ animationDelay: '100ms' }}>
                  {suggestionCards.map((card, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(card.prompt, [], card.isThinking || false)}
                      className="group relative flex items-start gap-4 p-4 md:p-5 rounded-2xl bg-white/80 backdrop-blur-sm border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-indigo-100 hover:-translate-y-1 transition-all duration-300 overflow-hidden text-left"
                    >
                      <div className={`absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity ${card.color}`}>
                           <i className={`${card.icon} text-7xl -rotate-12 transform translate-x-4 -translate-y-2`}></i>
                      </div>
                      <div className={`relative w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center shrink-0 ${card.bg} ${card.color} group-hover:scale-110 transition-transform duration-300 shadow-sm overflow-hidden`}>
                         <i className={card.icon + " text-lg md:text-xl relative z-10"}></i>
                         {/* Deep Think glow effect behind icon */}
                         {card.isThinking && <div className="absolute inset-0 bg-amber-400/20 blur-md animate-pulse-slow"></div>}
                      </div>
                      <div className="relative z-10">
                         <h3 className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors flex items-center gap-2 text-sm md:text-base">
                           {card.title}
                           {card.isThinking && (
                             <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100/80 text-amber-700 text-[9px] md:text-[10px] font-bold uppercase tracking-wide border border-amber-200 shadow-sm">
                               <Zap size={10} className="fill-amber-700"/> Deep Think
                             </span>
                           )}
                         </h3>
                         <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium leading-relaxed line-clamp-2 md:line-clamp-none">
                           {card.desc}
                         </p>
                      </div>
                      <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0 hidden md:block">
                         <ArrowRight size={18} className="text-indigo-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 md:space-y-8 pb-4">
                {messages.map((msg) => (
                  <ChatMessage 
                    key={msg.id} 
                    message={msg} 
                    onRegenerate={handleRegenerate}
                    onSearch={(query) => handleSendMessage(query, [], false)}
                    onDelete={handleDeleteMessage}
                    customAiAvatar={customAiAvatar}
                    onAvatarUpdate={handleSetCustomAvatar}
                  />
                ))}
                
                {/* Status Pill */}
                {(status === ChatStatus.LOADING || status === ChatStatus.THINKING) && (
                  <div className="flex justify-start w-full animate-slide-up pl-2">
                     <div className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-sm border ${status === ChatStatus.THINKING ? 'bg-amber-50 border-amber-100 text-amber-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                        {status === ChatStatus.THINKING ? (
                          <BrainCircuit className="w-4 h-4 animate-pulse" />
                        ) : (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span className="text-xs font-semibold">
                           {status === ChatStatus.THINKING ? "Đang suy luận logic & giải toán..." : "Đang xử lý..."}
                        </span>
                     </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Floating Input Area */}
        <div className="fixed bottom-0 left-0 md:left-72 right-0 z-40 p-2 md:p-6 bg-gradient-to-t from-[#F8FAFC] via-[#F8FAFC]/95 to-transparent pointer-events-none">
           <div className="max-w-4xl mx-auto pointer-events-auto">
             <InputArea 
               onSendMessage={handleSendMessage} 
               isLoading={status !== ChatStatus.IDLE && status !== ChatStatus.ERROR}
               isEmptyState={messages.length === 0}
               placeholder={getSmartPlaceholder()}
             />
           </div>
        </div>

      </div>
    </div>
  );
}

export default App;