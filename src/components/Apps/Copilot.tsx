import React, { useState, useEffect, useRef } from "react";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { getAppDefinition } from "../../appCatalog";
import { WALLPAPERS } from "../../wallpapers";
import { Send, Sparkles } from "../Common/FluentIcons";
import { AppWindowIcon } from "../Common/Win11Icons";
import { parseCommand, pickOther } from "./copilotCommands";
import "./copilot.css";

interface Message {
  sender: "user" | "copilot";
  text: string;
}

const Avatar = () => (
  <span className="chat-avatar" aria-hidden="true">
    <AppWindowIcon appId="copilot" size={24} />
  </span>
);

export const CopilotApp: React.FC = () => {
  const { theme, setTheme, wallpaper, setWallpaper, installedAppIds, isOnline } = useSystem();
  const { openApp, minimizeAllWindows } = useWindow();
  const replyTimersRef = useRef<Set<number>>(new Set());

  // Closing Copilot cancels pending replies (and the actions they would run).
  useEffect(() => {
    const timers = replyTimersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const launch = (appId: string) => {
    const { title } = getAppDefinition(appId);
    if (appId !== "store" && !installedAppIds.includes(appId)) {
      return `${title} yüklü değil. Microsoft Store'dan yükleyebilirsiniz.`;
    }
    openApp(appId);
    return `${title} uygulamasını açıyorum.`;
  };

  /** Runs what was asked and returns the answer. */
  const answer = (text: string): string => {
    if (!isOnline) {
      return "Şu anda çevrimdışısınız. Yanıt verebilmem için internet bağlantısı gerekiyor. Hızlı ayarlardan Wi-Fi'yi açıp yeniden deneyin.";
    }
    const command = parseCommand(text);
    switch (command.type) {
      case "open":
        return launch(command.appId);
      case "theme": {
        const next =
          command.theme === "toggle" ? (theme === "dark" ? "light" : "dark") : command.theme;
        const name = next === "dark" ? "koyu" : "açık";
        if (next === theme) return `Windows zaten ${name} temada.`;
        setTheme(next);
        return `Windows'u ${name} temaya geçiriyorum.`;
      }
      case "wallpaper": {
        setWallpaper(pickOther(WALLPAPERS, wallpaper));
        return "Masaüstü arka planınızı değiştirdim.";
      }
      case "minimize":
        minimizeAllWindows();
        return "Tüm pencereleri küçültüp masaüstünü gösteriyorum.";
      default:
        return "Size uygulamaları açmada, temayı veya duvar kağıdını değiştirmede ve pencereleri küçültmede yardımcı olabilirim. Örneğin \"Hesap Makinesini aç\" ya da \"Koyu temaya geç\" yazabilirsiniz.";
    }
  };

  const [messages, setMessages] = useState<Message[]>([
    {
      sender: "copilot",
      text: "Merhaba! Ben Windows Copilot. Size nasıl yardımcı olabilirim? Aşağıdaki önerilerden birine tıklayabilir veya bana yapmak istediğiniz işlemi yazabilirsiniz.",
    },
  ]);
  const [inputVal, setInputVal] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    const chat = chatRef.current;
    chat?.scrollTo({ top: chat.scrollHeight, behavior: "smooth" });
  }, [messages, isTyping]);

  const handleSend = (text: string) => {
    if (!text.trim() || isTyping) return;
    setMessages((prev) => [...prev, { sender: "user", text }]);
    setInputVal("");
    setIsTyping(true);

    const timer = window.setTimeout(() => {
      replyTimersRef.current.delete(timer);
      const reply = answer(text);
      setMessages((prev) => [...prev, { sender: "copilot", text: reply }]);
      setIsTyping(false);
    }, 1000);
    replyTimersRef.current.add(timer);
  };

  const suggestions = [
    "Hesap Makinesini aç",
    theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç",
    installedAppIds.includes("weather") ? "Hava Durumunu aç" : "Microsoft Store'u aç",
    "Duvar kağıdını değiştir",
    "Tüm pencereleri küçült",
  ];

  return (
    <div className="copilot-app-container">
      {/* Header Accent */}
      <div className="copilot-header">
        <Sparkles className="copilot-header-icon animate-pulse" size={18} />
        <div className="copilot-header-info">
          <h3>Windows Copilot</h3>
          <span>{isOnline ? "Yapay zeka yardımcınız" : "Çevrimdışı"}</span>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="copilot-chat-area" ref={chatRef} role="log" aria-label="Sohbet">
        {messages.map((msg, idx) => (
          <div key={idx} className={`chat-bubble-row ${msg.sender}`}>
            {msg.sender === "copilot" && <Avatar />}
            <div
              className={`chat-bubble ${msg.sender === "user" ? "glass-accent" : "glass"}`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="chat-bubble-row copilot">
            <Avatar />
            <div className="chat-bubble typing glass" role="status" aria-label="Copilot yazıyor">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        )}
      </div>

      {/* Suggestion Chips */}
      <div className="copilot-suggestions">
        {suggestions.map((text) => (
          <button
            type="button"
            key={text}
            className="suggestion-chip"
            onClick={() => handleSend(text)}
            disabled={isTyping}
          >
            {text}
          </button>
        ))}
      </div>

      {/* Input Form Footer */}
      <form
        className="copilot-input-area"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend(inputVal);
        }}
      >
        <input
          type="text"
          placeholder="Copilot'a sorun veya bir eylem yazın"
          aria-label="Copilot'a mesaj"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
        />
        <button
          type="submit"
          className="copilot-send-btn"
          disabled={!inputVal.trim() || isTyping}
          aria-label="Gönder"
          title="Gönder"
        >
          <Send size={14} />
        </button>
      </form>
    </div>
  );
};

export default CopilotApp;
