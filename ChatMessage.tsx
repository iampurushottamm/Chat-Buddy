import { cn } from "@/lib/utils";
import { useState } from "react";

interface ChatMessageProps {
  message: string;
  isUser: boolean;
  isTyping?: boolean;
  onReaction?: (reaction: string) => void;
}

const reactions = ["❤️", "😂", "😮", "👍"];

const ChatMessage = ({ message, isUser, isTyping = false, onReaction }: ChatMessageProps) => {
  const [selectedReaction, setSelectedReaction] = useState<string | null>(null);

  const handleReaction = (reaction: string) => {
    setSelectedReaction(reaction);
    onReaction?.(reaction);
  };

  return (
    <div
      className={cn(
        "flex w-full animate-fade-in",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      <div className="flex flex-col gap-1">
        <div
          className={cn(
            "max-w-[80%] rounded-[1.25rem] px-5 py-3 transition-all glass-effect shadow-lg",
            isUser
              ? "bg-gradient-to-r from-gradient-start to-gradient-mid text-white rounded-br-md"
              : "bg-chat-ai-bg text-chat-ai-fg rounded-bl-md"
          )}
        >
          {isTyping ? (
            <div className="flex gap-1.5 py-1">
              <span className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message}</p>
          )}
        </div>
        {!isUser && !isTyping && (
          <div className="flex gap-1 ml-2">
            {reactions.map((reaction) => (
              <button
                key={reaction}
                onClick={() => handleReaction(reaction)}
                className={cn(
                  "text-lg hover:scale-125 transition-transform",
                  selectedReaction === reaction && "scale-125"
                )}
              >
                {reaction}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
