import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { MessageCircle } from "lucide-react";
import ChatHeader from "@/components/ChatHeader";
import ChatMessage from "@/components/ChatMessage";
import ChatInput, { ChatInputRef } from "@/components/ChatInput";
import { VoiceSynthesis, playSound } from "@/utils/voiceUtils";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const Index = () => {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [hasGreeted, setHasGreeted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<ChatInputRef>(null);
  const voiceSynthesis = useRef<VoiceSynthesis>(new VoiceSynthesis());
  const { toast } = useToast();

  // Check auth and redirect
  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
    }
  }, [user, loading, navigate]);

  // Load chat history and greet user
  useEffect(() => {
    if (user && !hasGreeted) {
      loadChatHistory();
    }
  }, [user, hasGreeted]);

  useEffect(() => {
    // Apply theme on mount and when changed
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDark]);

  useEffect(() => {
    // Scroll to bottom when messages change
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadChatHistory = async () => {
    try {
      // Get or create conversation
      const { data: conversations, error: convError } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_id", user?.id)
        .order("updated_at", { ascending: false })
        .limit(1);

      if (convError) throw convError;

      let currentConvId: string;
      let shouldGreet = false;

      if (conversations && conversations.length > 0) {
        currentConvId = conversations[0].id;
        setConversationId(currentConvId);

        // Load messages
        const { data: messagesData, error: msgError } = await supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", currentConvId)
          .order("created_at", { ascending: true });

        if (msgError) throw msgError;

        if (messagesData && messagesData.length > 0) {
          setMessages(
            messagesData.map((msg) => ({
              role: msg.role as "user" | "assistant",
              content: msg.content,
            }))
          );
        } else {
          shouldGreet = true;
        }
      } else {
        // Create new conversation
        const { data: newConv, error: createError } = await supabase
          .from("conversations")
          .insert({ user_id: user?.id, title: "New Chat" })
          .select()
          .single();

        if (createError) throw createError;
        setConversationId(newConv.id);
        shouldGreet = true;
      }

      // Greet user if this is a new conversation
      if (shouldGreet && !hasGreeted) {
        const userName = user?.email?.split('@')[0] || "there";
        const greeting = `Hey 👋 ${userName}, welcome back! Ready for another chat?`;
        const greetingMessage: Message = { role: "assistant", content: greeting };
        setMessages([greetingMessage]);
        await saveMessage("assistant", greeting);
        voiceSynthesis.current.speak(greeting);
        playSound('receive');
        setHasGreeted(true);
      }
    } catch (error) {
      console.error("Error loading chat history:", error);
      toast({
        title: "Error",
        description: "Failed to load chat history",
        variant: "destructive",
      });
    }
  };

  const saveMessage = async (role: "user" | "assistant", content: string) => {
    if (!conversationId) return;

    try {
      await supabase.from("messages").insert({
        conversation_id: conversationId,
        role,
        content,
      });
    } catch (error) {
      console.error("Error saving message:", error);
    }
  };

  const streamChat = async (userMessage: string, currentMessages: Message[]) => {
    const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
    
    try {
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: currentMessages }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to get response");
      }

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";
      let streamDone = false;
      let assistantMessage = "";

      // Add empty assistant message to start streaming into
      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);

          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") {
            streamDone = true;
            break;
          }

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) {
            assistantMessage += content;
              // Update the last message with accumulated content
              setMessages((prev) => {
                const newMessages = [...prev];
                newMessages[newMessages.length - 1] = {
                  role: "assistant",
                  content: assistantMessage,
                };
                return newMessages;
              });
            }
          } catch {
            textBuffer = line + "\n" + textBuffer;
            break;
          }
        }
      }

      // Save complete assistant message
      await saveMessage("assistant", assistantMessage);
      
      // Speak the response and play sound
      voiceSynthesis.current.speak(assistantMessage);
      playSound('receive');
      
      // Auto-focus input after receiving message
      setTimeout(() => chatInputRef.current?.focus(), 100);

      // Process any remaining buffer
      if (textBuffer.trim()) {
        for (let raw of textBuffer.split("\n")) {
          if (!raw || raw.startsWith(":") || raw.trim() === "") continue;
          if (!raw.startsWith("data: ")) continue;
          const jsonStr = raw.slice(6).trim();
          if (jsonStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) {
              assistantMessage += content;
              setMessages((prev) => {
                const newMessages = [...prev];
                newMessages[newMessages.length - 1] = {
                  role: "assistant",
                  content: assistantMessage,
                };
                return newMessages;
              });
            }
          } catch {
            /* ignore */
          }
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      // Remove the empty assistant message if there was an error
      setMessages((prev) => prev.slice(0, -1));
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to send message",
        variant: "destructive",
      });
    }
  };

  const handleSend = async (message: string) => {
    // Add user message
    const userMsg: Message = { role: "user", content: message };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsLoading(true);

    // Play send sound
    playSound('send');

    // Save user message
    await saveMessage("user", message);

    try {
      await streamChat(message, updatedMessages);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/auth");
  };

  const handleClearChat = async () => {
    try {
      if (conversationId) {
        // Delete all messages in current conversation
        await supabase.from("messages").delete().eq("conversation_id", conversationId);
        
        // Reset with new greeting
        const userName = user?.email?.split('@')[0] || "there";
        const greeting = `Hey 👋 ${userName}, welcome back! Ready for another chat?`;
        setMessages([
          {
            role: "assistant",
            content: greeting,
          },
        ]);
        await saveMessage("assistant", greeting);

        toast({
          title: "Chat cleared",
          description: "Your chat history has been cleared.",
        });
      }
    } catch (error) {
      console.error("Error clearing chat:", error);
      toast({
        title: "Error",
        description: "Failed to clear chat",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-gradient-start via-gradient-mid to-gradient-end flex items-center justify-center mx-auto mb-4 shadow-2xl animate-pulse">
            <MessageCircle className="w-10 h-10 text-white" />
          </div>
          <p className="text-muted-foreground text-lg">Loading Chat-Buddy...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="flex flex-col h-screen">
      <ChatHeader 
        isDark={isDark} 
        onToggleTheme={() => setIsDark(!isDark)}
        onLogout={handleLogout}
        onClearChat={handleClearChat}
        userName={user?.user_metadata?.full_name}
      />
      
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6 max-w-4xl mx-auto w-full">
        {messages.map((msg, idx) => (
          <ChatMessage
            key={idx}
            message={msg.content}
            isUser={msg.role === "user"}
          />
        ))}
        {isLoading && <ChatMessage message="" isUser={false} isTyping />}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-6 max-w-4xl mx-auto w-full">
        <ChatInput ref={chatInputRef} onSend={handleSend} disabled={isLoading} />
      </div>
    </div>
  );
};

export default Index;
