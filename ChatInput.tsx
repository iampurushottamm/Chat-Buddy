import { useState, useRef, useEffect, useImperativeHandle, forwardRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Mic, MicOff, Smile } from "lucide-react";
import { VoiceRecognition } from "@/utils/voiceUtils";
import { useToast } from "@/hooks/use-toast";
import EmojiPicker, { EmojiClickData } from "emoji-picker-react";

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  onVoiceStart?: () => void;
  onVoiceEnd?: () => void;
}

export interface ChatInputRef {
  focus: () => void;
}

const ChatInput = forwardRef<ChatInputRef, ChatInputProps>(
  ({ onSend, disabled = false, onVoiceStart, onVoiceEnd }, ref) => {
    const [message, setMessage] = useState("");
    const [isListening, setIsListening] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const voiceRecognition = useRef<VoiceRecognition | null>(null);
    const { toast } = useToast();

    useImperativeHandle(ref, () => ({
      focus: () => {
        textareaRef.current?.focus();
      },
    }));

    useEffect(() => {
      voiceRecognition.current = new VoiceRecognition(
        (transcript) => {
          setMessage(prev => prev + (prev ? " " : "") + transcript);
          setIsListening(false);
          onVoiceEnd?.();
        },
        (error) => {
          toast({
            title: "Voice Recognition Error",
            description: error,
            variant: "destructive",
          });
          setIsListening(false);
          onVoiceEnd?.();
        }
      );
    }, [toast, onVoiceEnd]);

    const handleSend = () => {
      if (message.trim() && !disabled) {
        onSend(message.trim());
        setMessage("");
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    };

    const toggleVoiceRecognition = () => {
      if (isListening) {
        voiceRecognition.current?.stop();
        setIsListening(false);
        onVoiceEnd?.();
      } else {
        voiceRecognition.current?.start();
        setIsListening(true);
        onVoiceStart?.();
      }
    };

    const handleEmojiClick = (emojiData: EmojiClickData) => {
      setMessage(prev => prev + emojiData.emoji);
      setShowEmojiPicker(false);
      textareaRef.current?.focus();
    };

    return (
      <div className="relative">
        {showEmojiPicker && (
          <div className="absolute bottom-20 left-0 z-50">
            <EmojiPicker onEmojiClick={handleEmojiClick} />
          </div>
        )}
        <div className="flex gap-2 items-end glass-effect rounded-3xl p-3 shadow-xl">
          <Button
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            disabled={disabled}
            size="icon"
            variant="ghost"
            className="h-12 w-12 rounded-full hover:bg-primary/10"
          >
            <Smile className="h-5 w-5 text-muted-foreground" />
          </Button>
          <Textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            disabled={disabled}
            className="min-h-[48px] max-h-[120px] resize-none rounded-2xl bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 text-foreground placeholder:text-muted-foreground"
            rows={1}
          />
      <Button
        onClick={toggleVoiceRecognition}
        disabled={disabled}
        size="icon"
        variant="ghost"
        className={`h-12 w-12 rounded-full transition-all ${
          isListening ? 'animate-glow-pulse bg-primary/20' : 'hover:bg-primary/10'
        }`}
      >
        {isListening ? (
          <MicOff className="h-5 w-5 text-primary" />
        ) : (
          <Mic className="h-5 w-5 text-muted-foreground" />
        )}
      </Button>
          <Button
            onClick={handleSend}
            disabled={!message.trim() || disabled}
            size="icon"
            className="h-12 w-12 rounded-full bg-gradient-to-r from-gradient-start via-gradient-mid to-gradient-end hover:shadow-lg text-white shadow-md transition-all hover:scale-105"
          >
            <Send className="h-5 w-5" />
          </Button>
        </div>
      </div>
    );
  }
);

ChatInput.displayName = "ChatInput";

export default ChatInput;
